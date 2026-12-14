import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  books,
  expenses,
  inventoryItems,
  orderItems,
  orders,
  payments,
  printJobs,
  supplierTransactions,
} from "@/db/schema";
import { desc } from "drizzle-orm";
import { toCsv } from "@/lib/format";
import { ORDER_STATUS_META, EXPENSE_CATEGORY_LABELS } from "@/lib/constants";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const fromStr = url.searchParams.get("from");
    const toStr = url.searchParams.get("to");
    const format = url.searchParams.get("format");
    const reportType = url.searchParams.get("type") || "summary";

    const from = fromStr ? new Date(fromStr + "T00:00:00") : new Date(Date.now() - 30 * 86400000);
    const to = toStr ? new Date(toStr + "T00:00:00") : new Date();
    if (toStr) to.setDate(to.getDate() + 1);

    const [allOrders, allItems, allPayments, allExpenses, allInv, allJobs, allBooks, allSupTx] =
      await Promise.all([
        db.select().from(orders).orderBy(desc(orders.createdAt)),
        db.select().from(orderItems),
        db.select().from(payments).orderBy(desc(payments.createdAt)),
        db.select().from(expenses).orderBy(desc(expenses.expenseDate)),
        db.select().from(inventoryItems),
        db.select().from(printJobs),
        db.select().from(books).orderBy(desc(books.usageCount)),
        db.select().from(supplierTransactions),
      ]);

    const inRange = (d: Date | string) => {
      const t = new Date(d).getTime();
      return t >= from.getTime() && (toStr ? t < to.getTime() : t <= to.getTime());
    };

    const rangedOrders = allOrders.filter((o) => inRange(o.createdAt) && o.status !== "cancelled");
    const rangedPayments = allPayments.filter((p) => inRange(p.createdAt));
    const rangedExpenses = allExpenses.filter((e) => inRange(e.expenseDate));
    const rangedJobs = allJobs.filter((j) => inRange(j.createdAt) && j.status !== "cancelled");

    // Accounting vs Cash Flow (strictly separated, ZERO tax!)
    const totalSalesPiasters = rangedOrders.reduce((s, o) => s + o.totalPiasters, 0);
    const totalDiscountsPiasters = rangedOrders.reduce((s, o) => s + o.discountPiasters, 0);
    const totalCostPiasters = rangedOrders.reduce((s, o) => s + o.costPiasters, 0);
    const grossProfitPiasters = totalSalesPiasters - totalCostPiasters;
    const totalExpensesPiasters = rangedExpenses.reduce((s, e) => s + e.amountPiasters, 0);
    const accountingNetProfitPiasters = grossProfitPiasters - totalExpensesPiasters;

    const collectedCashPiasters = rangedPayments.reduce((s, p) => s + p.amountPiasters, 0);
    const creditSalesPiasters = rangedOrders.reduce((s, o) => s + o.remainingPiasters, 0);
    const supplierPaidPiasters = allSupTx
      .filter((t) => t.type === "payment" && inRange(t.createdAt))
      .reduce((s, t) => s + t.amountPiasters, 0);
    const netCashFlowPiasters = collectedCashPiasters - totalExpensesPiasters - supplierPaidPiasters;

    const totalSheetsPrinted = rangedJobs
      .filter((j) => ["printing_confirmed", "completed"].includes(j.status))
      .reduce((s, j) => s + j.estimatedSheets, 0);

    const overdueOrders = allOrders.filter(
      (o) =>
        !["delivered", "cancelled"].includes(o.status) &&
        o.deliveryDate &&
        new Date(o.deliveryDate).getTime() < Date.now()
    );

    const receivables = allOrders.filter((o) => o.status !== "cancelled" && o.remainingPiasters > 0);
    const totalReceivablesPiasters = receivables.reduce((s, o) => s + o.remainingPiasters, 0);

    // Expenses by category
    const expByCat = new Map<string, number>();
    for (const e of rangedExpenses) {
      expByCat.set(e.category, (expByCat.get(e.category) || 0) + e.amountPiasters);
    }
    const expensesByCategory = Array.from(expByCat.entries()).map(([category, amountPiasters]) => ({
      category,
      label: EXPENSE_CATEGORY_LABELS[category] || category,
      amountPiasters,
      amountEgp: Number((amountPiasters / 100).toFixed(2)),
    }));

    // Top sold items
    const itemSales = new Map<string, { title: string; qty: number; revenuePiasters: number; sheets: number }>();
    const validOrderIds = new Set(rangedOrders.map((o) => o.id));
    for (const it of allItems) {
      if (!validOrderIds.has(it.orderId)) continue;
      const cur = itemSales.get(it.titleSnapshot) || {
        title: it.titleSnapshot,
        qty: 0,
        revenuePiasters: 0,
        sheets: 0,
      };
      cur.qty += it.quantity;
      cur.revenuePiasters += it.lineTotalPiasters;
      cur.sheets += it.totalSheets;
      itemSales.set(it.titleSnapshot, cur);
    }
    const topItems = Array.from(itemSales.values())
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 10);

    // CSV Export
    if (format === "csv") {
      let csv = "";
      let filename = `algammal-${reportType}.csv`;
      if (reportType === "orders") {
        csv = toCsv(
          ["رقم الطلب", "العميل", "الحالة", "الصفحات", "الأوراق", "الإجمالي (ج.م)", "المدفوع (ج.م)", "المتبقي (ج.م)", "التاريخ"],
          rangedOrders.map((o) => [
            o.orderNumber,
            o.customerName,
            ORDER_STATUS_META[o.status]?.label || o.status,
            o.totalPages,
            o.totalSheets,
            (o.totalPiasters / 100).toFixed(2),
            (o.paidPiasters / 100).toFixed(2),
            (o.remainingPiasters / 100).toFixed(2),
            new Date(o.createdAt).toISOString().slice(0, 10),
          ])
        );
      } else if (reportType === "expenses") {
        csv = toCsv(
          ["البيان", "التصنيف", "المبلغ (ج.م)", "التاريخ", "ملاحظات"],
          rangedExpenses.map((e) => [
            e.title,
            EXPENSE_CATEGORY_LABELS[e.category] || e.category,
            (e.amountPiasters / 100).toFixed(2),
            new Date(e.expenseDate).toISOString().slice(0, 10),
            e.note || "",
          ])
        );
      } else if (reportType === "inventory") {
        csv = toCsv(
          ["الكود", "الصنف", "الوحدة", "الكمية الحالية", "حد إعادة الطلب", "سعر الشراء (ج.م)"],
          allInv.map((i) => [
            i.code,
            i.name,
            i.unit,
            i.currentQty,
            i.reorderLevel,
            (i.purchasePricePiasters / 100).toFixed(2),
          ])
        );
      } else {
        filename = "algammal-financial-summary.csv";
        csv = toCsv(
          ["البند", "القيمة (ج.م)"],
          [
            ["إجمالي المبيعات (فواتير بيع عادية)", (totalSalesPiasters / 100).toFixed(2)],
            ["إجمالي الخصومات", (totalDiscountsPiasters / 100).toFixed(2)],
            ["تكلفة الطباعة والخامات", (totalCostPiasters / 100).toFixed(2)],
            ["مجمل الربح", (grossProfitPiasters / 100).toFixed(2)],
            ["المصروفات التشغيلية والإدارية", (totalExpensesPiasters / 100).toFixed(2)],
            ["صافي الربح المحاسبي", (accountingNetProfitPiasters / 100).toFixed(2)],
            ["الإيرادات المحصلة نقداً", (collectedCashPiasters / 100).toFixed(2)],
            ["المبيعات الآجلة (مستحقات الفترة)", (creditSalesPiasters / 100).toFixed(2)],
            ["صافي التدفق النقدي", (netCashFlowPiasters / 100).toFixed(2)],
          ]
        );
      }
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
        },
      });
    }

    return NextResponse.json({
      range: { from: fromStr || from.toISOString().slice(0, 10), to: toStr || to.toISOString().slice(0, 10) },
      summary: {
        ordersCount: rangedOrders.length,
        totalSalesPiasters,
        totalDiscountsPiasters,
        totalCostPiasters,
        grossProfitPiasters,
        totalExpensesPiasters,
        accountingNetProfitPiasters,
        collectedCashPiasters,
        creditSalesPiasters,
        supplierPaidPiasters,
        netCashFlowPiasters,
        totalSheetsPrinted,
        totalReceivablesPiasters,
        overdueCount: overdueOrders.length,
        inventoryValuePiasters: allInv.reduce(
          (s, i) => s + i.currentQty * i.purchasePricePiasters,
          0
        ),
      },
      expensesByCategory,
      topItems,
      topBooks: allBooks.slice(0, 8),
      overdueOrders,
      receivables,
    });
  } catch (err) {
    console.error("Reports API error:", err);
    return NextResponse.json({ error: "تعذر توليد التقرير" }, { status: 500 });
  }
}
