import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  basketItems,
  baskets,
  bookParts,
  books,
  customers,
  invoices,
  orderItems,
  orders,
  payments,
  pricingFinishing,
  pricingPapers,
  pricingPrintRates,
  printJobs,
  settings,
} from "@/db/schema";
import { eq, sql } from "drizzle-orm";
import { getCurrentUser } from "@/lib/auth";
import { logActivity } from "@/lib/activity";
import { nextSequenceNumber } from "@/lib/sequences";
import {
  calculateBasketPricing,
  ColorMode,
  PricingItemInput,
  SideMode,
} from "@/lib/pricing-engine";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getCurrentUser();
    const { id } = await context.params;
    const basketId = Number(id);
    const body = await req.json();

    const [basket] = await db.select().from(baskets).where(eq(baskets.id, basketId)).limit(1);
    if (!basket || basket.status !== "open") {
      return NextResponse.json({ error: "السلة غير موجودة أو تم تحويلها مسبقاً" }, { status: 400 });
    }

    const items = await db.select().from(basketItems).where(eq(basketItems.basketId, basketId));
    if (items.length === 0) {
      return NextResponse.json({ error: "السلة فارغة، أضف كتاباً أو جزءاً أولاً" }, { status: 400 });
    }

    const [papers, rates, finishings, roundingRow, printerRow] = await Promise.all([
      db.select().from(pricingPapers),
      db.select().from(pricingPrintRates),
      db.select().from(pricingFinishing),
      db.select().from(settings).where(eq(settings.key, "rounding_step_piasters")).limit(1),
      db.select().from(settings).where(eq(settings.key, "default_printer")).limit(1),
    ]);

    const defaultPaper = papers.find((p) => p.isDefault) ?? papers[0];
    if (!defaultPaper) {
      return NextResponse.json({ error: "لا توجد إعدادات ورق في محرك التسعير" }, { status: 400 });
    }

    const roundingStep = Number(body.roundingStepPiasters ?? roundingRow[0]?.value ?? 50);
    const discountPiasters = Math.max(
      0,
      Math.trunc(Number(body.discountPiasters ?? basket.discountPiasters ?? 0))
    );

    const pricingInputs: PricingItemInput[] = items.map((it) => {
      const paper = papers.find((p) => p.id === it.paperId) ?? defaultPaper;
      const colorMode = (it.colorMode === "color" ? "color" : "bw") as ColorMode;
      const sideMode = (it.sideMode === "single" ? "single" : "duplex") as SideMode;
      const rate =
        rates.find(
          (r) => r.paperId === paper.id && r.colorMode === colorMode && r.sideMode === sideMode
        ) ?? {
          paperId: paper.id,
          colorMode,
          sideMode,
          pricePerPagePiasters: 50,
          costPerPagePiasters: 12,
        };
      let fIds: number[] = [];
      try {
        fIds = JSON.parse(it.finishingIdsJson || "[]");
      } catch {
        fIds = [];
      }
      const chosenFinishings = finishings.filter((f) => fIds.includes(f.id));
      return {
        pageCount: it.pageCount,
        blankPages: it.blankPages,
        quantity: it.quantity,
        colorMode,
        sideMode,
        paper,
        rate: {
          paperId: rate.paperId,
          colorMode,
          sideMode,
          pricePerPagePiasters: rate.pricePerPagePiasters,
          costPerPagePiasters: rate.costPerPagePiasters,
        },
        finishings: chosenFinishings,
      };
    });

    const summary = calculateBasketPricing(pricingInputs, discountPiasters, roundingStep);

    const customerName = String(body.customerName || basket.customerName || "عميل نقدي").trim();
    const customerPhone = String(body.customerPhone || basket.customerPhone || "").trim() || null;
    let customerId = Number(body.customerId || basket.customerId || 0) || null;
    const paidPiasters = Math.min(
      summary.totalPiasters,
      Math.max(0, Math.trunc(Number(body.paidPiasters || 0)))
    );
    const paymentMethod = String(body.paymentMethod || (paidPiasters >= summary.totalPiasters ? "cash" : paidPiasters > 0 ? "partial" : "credit"));
    const deliveryDate = body.deliveryDate ? new Date(body.deliveryDate) : null;
    const notes = body.notes ? String(body.notes).trim() : basket.notes;
    const createPrintJobs = body.createPrintJobs !== false;
    const defaultPrinter = printerRow[0]?.value || "Ricoh MP 6002 (أبيض وأسود - إنتاج)";

    const result = await db.transaction(async (tx) => {
      if (!customerId && body.saveCustomer && customerName !== "عميل نقدي") {
        const [newCust] = await tx
          .insert(customers)
          .values({ name: customerName, phone: customerPhone })
          .returning();
        customerId = newCust.id;
      }

      const orderNumber = await nextSequenceNumber(tx, "order", "ORD", 1000);
      const invoiceNumber = await nextSequenceNumber(tx, "invoice", "INV", 1000);
      const remainingPiasters = summary.totalPiasters - paidPiasters;

      const snapshot = {
        frozenAt: new Date().toISOString(),
        roundingStepPiasters: roundingStep,
        summary,
      };

      const [order] = await tx
        .insert(orders)
        .values({
          orderNumber,
          customerId,
          customerName,
          customerPhone,
          status: "new",
          totalPages: summary.totalPages,
          totalSheets: summary.totalSheets,
          subtotalPiasters: summary.rawSubtotalPiasters,
          discountPiasters: summary.discountPiasters,
          totalPiasters: summary.totalPiasters,
          costPiasters: summary.totalCostPiasters,
          profitPiasters: summary.profitPiasters,
          paidPiasters,
          remainingPiasters,
          roundingStepPiasters: roundingStep,
          deliveryDate,
          notes,
          pricingSnapshotJson: JSON.stringify(snapshot),
          createdBy: user?.id ?? null,
        })
        .returning();

      for (let i = 0; i < items.length; i++) {
        const raw = items[i];
        const inp = pricingInputs[i];
        const calc = summary.items[i];

        const [oi] = await tx
          .insert(orderItems)
          .values({
            orderId: order.id,
            bookId: raw.bookId,
            partId: raw.partId,
            titleSnapshot: raw.titleSnapshot,
            pageCount: calc.pageCount,
            sheetsPerCopy: calc.sheetsPerCopy,
            totalSheets: calc.totalSheets,
            quantity: raw.quantity,
            paperName: inp.paper.name,
            paperSize: inp.paper.size,
            colorMode: inp.colorMode,
            sideMode: inp.sideMode,
            finishingSummary: calc.finishingSummary,
            unitPricePiasters: calc.unitPricePiasters,
            lineTotalPiasters: calc.lineTotalPiasters,
            lineCostPiasters: calc.lineCostPiasters,
            pricingSnapshotJson: JSON.stringify({ paper: inp.paper, rate: inp.rate, finishings: inp.finishings }),
          })
          .returning();

        if (raw.bookId) {
          await tx
            .update(books)
            .set({ usageCount: sql`${books.usageCount} + ${raw.quantity}` })
            .where(eq(books.id, raw.bookId));
        }

        if (createPrintJobs) {
          let filePath: string | null = null;
          if (raw.partId) {
            const [p] = await tx.select().from(bookParts).where(eq(bookParts.id, raw.partId)).limit(1);
            filePath = p?.pdfPath ?? null;
          } else if (raw.bookId) {
            const [b] = await tx.select().from(books).where(eq(books.id, raw.bookId)).limit(1);
            filePath = b?.pdfPath ?? null;
          }
          const jobNumber = await nextSequenceNumber(tx, "print_job", "PRN", 1000);
          await tx.insert(printJobs).values({
            jobNumber,
            orderId: order.id,
            orderItemId: oi.id,
            bookId: raw.bookId,
            partId: raw.partId,
            fileTitle: raw.titleSnapshot,
            filePath,
            printerName: defaultPrinter,
            pageRange: `1-${calc.pageCount}`,
            copies: raw.quantity,
            colorMode: inp.colorMode,
            sideMode: inp.sideMode,
            paperSize: inp.paper.size,
            orientation: "portrait",
            estimatedSheets: calc.totalSheets,
            status: "prepared",
            createdBy: user?.id ?? null,
          });
        }
      }

      // Issue ordinary sales invoice (NO TAX!)
      const [invoice] = await tx
        .insert(invoices)
        .values({
          invoiceNumber,
          orderId: order.id,
          customerId,
          customerName,
          customerPhone,
          status: "issued",
          subtotalPiasters: summary.rawSubtotalPiasters,
          discountPiasters: summary.discountPiasters,
          totalPiasters: summary.totalPiasters,
          paidPiasters,
          remainingPiasters,
          issuedBy: user?.id ?? null,
        })
        .returning();

      if (paidPiasters > 0) {
        await tx.insert(payments).values({
          orderId: order.id,
          invoiceId: invoice.id,
          customerId,
          amountPiasters: paidPiasters,
          method: paymentMethod,
          note: "دفعة عند إنشاء الطلب",
          recordedBy: user?.id ?? null,
        });
      }

      await tx
        .update(baskets)
        .set({ status: "converted", updatedAt: new Date() })
        .where(eq(baskets.id, basketId));

      return { order, invoice };
    });

    await logActivity({
      userId: user?.id,
      action: "إنشاء طلب وفاتورة بيع",
      entityType: "order",
      entityId: result.order.orderNumber,
      details: `${customerName} — ${summary.totalSheets} ورقة — ${result.invoice.invoiceNumber}`,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error("Checkout error:", err);
    return NextResponse.json({ error: "تعذر إتمام حفظ الطلب" }, { status: 500 });
  }
}
