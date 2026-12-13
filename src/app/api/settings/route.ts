import { NextResponse } from "next/server";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";

export const dynamic = "force-dynamic";

export async function GET() {
  const rows = await db.select().from(settings);
  const map: Record<string, string> = {};
  for (const r of rows) map[r.key] = r.value;
  return NextResponse.json({ settings: map });
}

export async function PATCH(req: Request) {
  try {
    const user = await getCurrentUser();
    const body = (await req.json()) as Record<string, string | number | boolean>;

    for (const [key, val] of Object.entries(body)) {
      if (!key || key.toLowerCase().includes("tax") || key.toLowerCase().includes("vat")) {
        // Strictly ignore any tax/VAT setting per project scope
        continue;
      }
      const value = typeof val === "string" ? val : String(val);
      await db
        .insert(settings)
        .values({ key, value, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: settings.key,
          set: { value, updatedAt: new Date() },
        });
    }

    await logActivity({
      userId: user?.id,
      action: "تحديث الإعدادات العامة",
      entityType: "settings",
      details: Object.keys(body).join(", "),
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Settings PATCH error:", err);
    return NextResponse.json({ error: "تعذر حفظ الإعدادات" }, { status: 400 });
  }
}
