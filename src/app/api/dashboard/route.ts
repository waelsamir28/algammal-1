import { NextResponse } from "next/server";
import { db } from "@/db";
import {
  activityLogs,
  baskets,
  bookParts,
  books,
  expenses,
  inventoryItems,
  orders,
  payments,
  printJobs,
  users,
} from "@/db/schema";
import { desc, eq, lte, ne, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const range = url.searchParams.get("range") === "month" ? "month" : "week";
    const days = range === "month" ? 30 : 7;

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const rangeStart = new Date(startOfToday.getTime() - (days - 1) * 86400000);

    const [
      [{ totalBooks }],
      [{ totalParts }],
      allOrders,
      allPayments,
      allExpenses,
      lowStockItems,
      topBooks,
      recentActivity,
      [{ openBaskets }],
      activePrintJobs,
    ] = await Promise.all([
      db.select({ totalBooks: sql<number>`count(*)::int` }).from(books),
      db.select({ totalParts: sql<number>`count(*)::int` }).from(bookParts),
      db.select().from(orders).orderBy(desc(orders.createdAt)),
      db.select().from(payments),
      db.select().from(expenses),
      db
        .select()
        .from(inventoryItems)
        .where(lte(inventoryItems.currentQty, inventoryItems.reorderLevel))
        .orderBy(inventoryItems.currentQty),
      db
        .select({
          id: books.id,
          title: books.title,
          pageCount: books.pageCount,
          usageCount: books.usageCount,
          coverUrl: books.coverUrl,
        })
        .from(books)
        .orderBy(desc(books.usageCount))
        .limit(5),
      db
        .select({
          id: activityLogs.id,
          action: activityLogs.action,
          entityType: activityLogs.entityType,
          entityId: activityLogs.entityId,
          details: activityLogs.details,
          createdAt: activityLogs.createdAt,
          userName: users.fullName,
        })
        .from(activityLogs)
        .leftJoin(users, eq(activityLogs.userId, users.id))
        .orderBy(desc(activityLogs.createdAt))
        .limit(8),
      db
        .select({ openBaskets: sql<number>`count(*)::int` })
        .from(baskets)
        .where(eq(baskets.status, "open")),
      db
        .select({ id: printJobs.id, status: printJobs.status })
        .from(printJobs)
        .where(ne(printJobs.status, "cancelled")),
    ]);

    const validOrders = allOrders.filter((o) => o.status !== "cancelled");

    const newOrdersCount = validOrders.filter((o) => o.status === "new").length;
    const inProgressOrdersCount = validOrders.filter((o) =>
      ["preparing", "ready_to_print", "printing"].includes(o.status)
    ).length;
    const readyOrdersCount = validOrders.filter((o) => o.status === "ready_for_pickup").length;

    const todaySalesPiasters = validOrders
      .filter((o) => new Date(o.createdAt) >= startOfToday)
      .reduce((s, o) => s + o.totalPiasters, 0);

    const monthSalesPiasters = validOrders
      .filter((o) => new Date(o.createdAt) >= startOfMonth)
      .reduce((s, o) => s + o.totalPiasters, 0);

    const monthCollectedPiasters = allPayments
      .filter((p) => new Date(p.createdAt) >= startOfMonth)
      .reduce((s, p) => s + p.amountPiasters, 0);

    const monthExpensesPiasters = allExpenses
      .filter((e) => new Date(e.expenseDate) >= startOfMonth)
      .reduce((s, e) => s + e.amountPiasters, 0);

    const monthGrossProfitPiasters = validOrders
      .filter((o) => new Date(o.createdAt) >= startOfMonth)
      .reduce((s, o) => s + o.profitPiasters, 0);

    const totalReceivablesPiasters = validOrders.reduce((s, o) => s + o.remainingPiasters, 0);

    const totalSalesPiasters = validOrders.reduce((s, o) => s + o.totalPiasters, 0);
    const totalExpensesPiasters = allExpenses.reduce((s, e) => s + e.amountPiasters, 0);
    const totalGrossProfitPiasters = validOrders.reduce((s, o) => s + o.profitPiasters, 0);

    // Chart buckets
    const chartMap = new Map<
      string,
      { date: string; label: string; sales: number; collected: number; expenses: number }
    >();
    for (let i = 0; i < days; i++) {
      const d = new Date(rangeStart.getTime() + i * 86400000);
      const key = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString("ar-EG", { day: "numeric", month: "short" });
      chartMap.set(key, { date: key, label, sales: 0, collected: 0, expenses: 0 });
    }

    for (const o of validOrders) {
      const key = new Date(o.createdAt).toISOString().slice(0, 10);
      const bucket = chartMap.get(key);
      if (bucket) bucket.sales += o.totalPiasters;
    }
    for (const p of allPayments) {
      const key = new Date(p.createdAt).toISOString().slice(0, 10);
      const bucket = chartMap.get(key);
      if (bucket) bucket.collected += p.amountPiasters;
    }
    for (const e of allExpenses) {
      const key = new Date(e.expenseDate).toISOString().slice(0, 10);
      const bucket = chartMap.get(key);
      if (bucket) bucket.expenses += e.amountPiasters;
    }

    const chart = Array.from(chartMap.values()).map((b) => ({
      ...b,
      salesEgp: Number((b.sales / 100).toFixed(2)),
      collectedEgp: Number((b.collected / 100).toFixed(2)),
      expensesEgp: Number((b.expenses / 100).toFixed(2)),
    }));

    const pendingPrintJobs = activePrintJobs.filter((j) =>
      ["prepared", "opened_in_foxit", "printing"].includes(j.status)
    ).length;

    return NextResponse.json({
      kpis: {
        totalBooks,
        totalParts,
        newOrdersCount,
        inProgressOrdersCount,
        readyOrdersCount,
        todaySalesPiasters,
        monthSalesPiasters,
        monthCollectedPiasters,
        monthExpensesPiasters,
        monthGrossProfitPiasters,
        totalSalesPiasters,
        totalExpensesPiasters,
        totalGrossProfitPiasters,
        totalReceivablesPiasters,
        lowStockCount: lowStockItems.length,
        openBaskets,
        pendingPrintJobs,
      },
      chart,
      recentOrders: allOrders.slice(0, 8),
      lowStockItems: lowStockItems.slice(0, 6),
      topBooks,
      recentActivity,
    });
  } catch (err) {
    console.error("Dashboard API error:", err);
    return NextResponse.json({ error: "تعذر تحميل بيانات لوحة التحكم" }, { status: 500 });
  }
}
