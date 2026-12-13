import { NextResponse } from "next/server";
import { db } from "@/db";
import { books, customers, orders } from "@/db/schema";
import { ilike, or } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") || "").trim();
  if (q.length < 2) {
    return NextResponse.json({ books: [], orders: [], customers: [] });
  }
  const pattern = `%${q}%`;
  const [foundBooks, foundOrders, foundCustomers] = await Promise.all([
    db
      .select({ id: books.id, title: books.title, pageCount: books.pageCount })
      .from(books)
      .where(or(ilike(books.title, pattern), ilike(books.author, pattern)))
      .limit(5),
    db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        customerName: orders.customerName,
        status: orders.status,
      })
      .from(orders)
      .where(or(ilike(orders.orderNumber, pattern), ilike(orders.customerName, pattern)))
      .limit(5),
    db
      .select({ id: customers.id, name: customers.name, phone: customers.phone })
      .from(customers)
      .where(or(ilike(customers.name, pattern), ilike(customers.phone, pattern)))
      .limit(5),
  ]);

  return NextResponse.json({
    books: foundBooks,
    orders: foundOrders,
    customers: foundCustomers,
  });
}
