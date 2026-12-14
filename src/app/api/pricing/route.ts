import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  pricingFinishing,
  pricingPapers,
  pricingPrintRates,
  settings,
} from "@/db/schema";
import { asc, eq } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";

export const dynamic = "force-dynamic";

export async function GET() {
  const [papers, rates, finishings, roundingRow, marginRow, unitRow] = await Promise.all([
    db.select().from(pricingPapers).orderBy(asc(pricingPapers.id)),
    db.select().from(pricingPrintRates).orderBy(asc(pricingPrintRates.id)),
    db.select().from(pricingFinishing).orderBy(asc(pricingFinishing.id)),
    db.select().from(settings).where(eq(settings.key, "rounding_step_piasters")).limit(1),
    db.select().from(settings).where(eq(settings.key, "default_profit_margin_percent")).limit(1),
    db.select().from(settings).where(eq(settings.key, "book_pricing_unit")).limit(1),
  ]);

  return NextResponse.json({
    papers: papers.filter(p => p.isDefault).slice(0, 1),
    rates: rates.filter(r => r.paperId === papers.find(p => p.isDefault)?.id),
    finishings: ["cover", "wire"].flatMap(category => {
      const row = finishings.find(f => f.category === category && f.isActive);
      return row ? [{ ...row, name: category === "cover" ? "غلاف وتدبيس" : "تكعيب سلك" }] : [];
    }),
    roundingStepPiasters: Number(roundingRow[0]?.value ?? 50),
    priceReviewRequired: unitRow[0]?.value !== "sheet",
    defaultProfitMarginPercent: Number(marginRow[0]?.value ?? 35),
  });
}

export async function PATCH(req: Request) {
  try {
    const user = await getCurrentUser();
    const body = await req.json();

    if (body.kind === "confirm_sheet_prices") {
      await db.insert(settings).values({ key: "book_pricing_unit", value: "sheet" }).onConflictDoUpdate({ target: settings.key, set: { value: "sheet", updatedAt: new Date() } });
      return NextResponse.json({ ok: true });
    }

    if (body.kind === "paper" && body.id) {
      const [row] = await db
        .update(pricingPapers)
        .set({
          name: body.name,
          size: body.size,
          sheetCostPiasters: Math.max(0, Math.trunc(Number(body.sheetCostPiasters))),
          wastePercentBps: Math.max(0, Math.trunc(Number(body.wastePercentBps))),
          isActive: body.isActive ?? true,
        })
        .where(eq(pricingPapers.id, Number(body.id)))
        .returning();
      await logActivity({ userId: user?.id, action: "تعديل سعر ورق", entityType: "pricing_paper", entityId: row?.id, details: row?.name });
      return NextResponse.json({ paper: row });
    }

    if (body.kind === "rate" && body.id) {
      const [row] = await db
        .update(pricingPrintRates)
        .set({
          pricePerPagePiasters: Math.max(0, Math.trunc(Number(body.pricePerPagePiasters))),
          costPerPagePiasters: Math.max(0, Math.trunc(Number(body.costPerPagePiasters))),
        })
        .where(eq(pricingPrintRates.id, Number(body.id)))
        .returning();
      await logActivity({ userId: user?.id, action: "تعديل سعر طباعة", entityType: "pricing_rate", entityId: row?.id });
      return NextResponse.json({ rate: row });
    }

    if (body.kind === "finishing" && body.id) {
      const [row] = await db
        .update(pricingFinishing)
        .set({
          name: body.name,
          costPiasters: Math.max(0, Math.trunc(Number(body.costPiasters))),
          pricePiasters: Math.max(0, Math.trunc(Number(body.pricePiasters))),
          isActive: body.isActive ?? true,
        })
        .where(eq(pricingFinishing.id, Number(body.id)))
        .returning();
      await logActivity({ userId: user?.id, action: "تعديل سعر تشطيب", entityType: "pricing_finishing", entityId: row?.id, details: row?.name });
      return NextResponse.json({ finishing: row });
    }

    if (body.kind === "add_finishing") {
      const [row] = await db
        .insert(pricingFinishing)
        .values({
          name: String(body.name || "").trim(),
          category: String(body.category || "other"),
          costPiasters: Math.max(0, Math.trunc(Number(body.costPiasters || 0))),
          pricePiasters: Math.max(0, Math.trunc(Number(body.pricePiasters || 0))),
        })
        .returning();
      return NextResponse.json({ finishing: row }, { status: 201 });
    }

    if (body.kind === "add_paper") {
      const [paper] = await db
        .insert(pricingPapers)
        .values({
          name: String(body.name || "").trim(),
          size: String(body.size || "A4"),
          sheetCostPiasters: Math.max(0, Math.trunc(Number(body.sheetCostPiasters || 30))),
          wastePercentBps: Math.max(0, Math.trunc(Number(body.wastePercentBps || 300))),
        })
        .returning();
      // Insert default 4 print rate combinations for this paper
      await db.insert(pricingPrintRates).values([
        { paperId: paper.id, colorMode: "bw", sideMode: "single", pricePerPagePiasters: 60, costPerPagePiasters: 12 },
        { paperId: paper.id, colorMode: "bw", sideMode: "duplex", pricePerPagePiasters: 45, costPerPagePiasters: 10 },
        { paperId: paper.id, colorMode: "color", sideMode: "single", pricePerPagePiasters: 250, costPerPagePiasters: 85 },
        { paperId: paper.id, colorMode: "color", sideMode: "duplex", pricePerPagePiasters: 200, costPerPagePiasters: 75 },
      ]);
      return NextResponse.json({ paper }, { status: 201 });
    }

    return NextResponse.json({ error: "نوع التحديث غير معروف" }, { status: 400 });
  } catch (err) {
    console.error("Pricing PATCH error:", err);
    return NextResponse.json({ error: "تعذر تحديث الأسعار" }, { status: 400 });
  }
}
