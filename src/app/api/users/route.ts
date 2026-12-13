import { NextResponse } from "next/server";
import { db } from "@/db";
import { users } from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { getCurrentUser, hashPassword, hasRole } from "@/lib/auth";
import { logActivity } from "@/lib/activity";

export const dynamic = "force-dynamic";

export async function GET() {
  const rows = await db
    .select({
      id: users.id,
      username: users.username,
      fullName: users.fullName,
      role: users.role,
      isActive: users.isActive,
      createdAt: users.createdAt,
    })
    .from(users)
    .orderBy(asc(users.id));
  return NextResponse.json({ users: rows });
}

export async function POST(req: Request) {
  try {
    const current = await getCurrentUser();
    if (!hasRole(current, ["admin"])) {
      return NextResponse.json({ error: "هذه الصلاحية لمدير النظام فقط" }, { status: 403 });
    }
    const body = await req.json();
    const username = String(body.username || "").trim();
    const fullName = String(body.fullName || "").trim();
    const password = String(body.password || "");
    const role = ["admin", "sales", "printer", "inventory"].includes(body.role)
      ? body.role
      : "sales";

    if (!username || !fullName || password.length < 4) {
      return NextResponse.json({ error: "يرجى إدخال بيانات المستخدم وكلمة مرور (4 أحرف على الأقل)" }, { status: 400 });
    }

    const passwordHash = await hashPassword(password);
    const [created] = await db
      .insert(users)
      .values({ username, fullName, passwordHash, role })
      .returning({
        id: users.id,
        username: users.username,
        fullName: users.fullName,
        role: users.role,
        isActive: users.isActive,
        createdAt: users.createdAt,
      });

    await logActivity({
      userId: current?.id,
      action: "إضافة مستخدم",
      entityType: "user",
      entityId: created.id,
      details: `${created.fullName} (${created.role})`,
    });

    return NextResponse.json({ user: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "تعذر إضافة المستخدم (قد يكون اسم المستخدم مستخدماً)" }, { status: 400 });
  }
}

export async function PATCH(req: Request) {
  try {
    const current = await getCurrentUser();
    if (!hasRole(current, ["admin"])) {
      return NextResponse.json({ error: "هذه الصلاحية لمدير النظام فقط" }, { status: 403 });
    }
    const body = await req.json();
    const id = Number(body.id);
    const updates: Partial<typeof users.$inferInsert> = {};
    if (typeof body.fullName === "string" && body.fullName.trim()) updates.fullName = body.fullName.trim();
    if (["admin", "sales", "printer", "inventory"].includes(body.role)) updates.role = body.role;
    if (typeof body.isActive === "boolean") updates.isActive = body.isActive;
    if (typeof body.password === "string" && body.password.length >= 4) {
      updates.passwordHash = await hashPassword(body.password);
    }
    const [updated] = await db
      .update(users)
      .set(updates)
      .where(eq(users.id, id))
      .returning({
        id: users.id,
        username: users.username,
        fullName: users.fullName,
        role: users.role,
        isActive: users.isActive,
      });
    return NextResponse.json({ user: updated });
  } catch {
    return NextResponse.json({ error: "تعذر تحديث المستخدم" }, { status: 400 });
  }
}
