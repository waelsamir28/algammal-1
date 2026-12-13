import { NextResponse } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { z } from "zod";
import {
  createSession,
  LOGGED_OUT_COOKIE,
  SESSION_COOKIE,
  verifyPassword,
} from "@/lib/auth";
import { logActivity } from "@/lib/activity";

const schema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "يرجى إدخال اسم المستخدم وكلمة المرور" }, { status: 400 });
    }

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.username, parsed.data.username.trim()))
      .limit(1);

    if (!user || !user.isActive) {
      return NextResponse.json({ error: "بيانات الدخول غير صحيحة أو الحساب غير نشط" }, { status: 401 });
    }

    const ok = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!ok) {
      return NextResponse.json({ error: "بيانات الدخول غير صحيحة" }, { status: 401 });
    }

    const token = await createSession(user.id);
    await logActivity({
      userId: user.id,
      action: "تسجيل دخول",
      entityType: "user",
      entityId: user.id,
      details: `دخول المستخدم ${user.fullName}`,
    });

    const res = NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        fullName: user.fullName,
        role: user.role,
      },
    });
    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 14,
    });
    res.cookies.set(LOGGED_OUT_COOKIE, "", { path: "/", maxAge: 0 });
    return res;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "حدث خطأ أثناء تسجيل الدخول" }, { status: 500 });
  }
}
