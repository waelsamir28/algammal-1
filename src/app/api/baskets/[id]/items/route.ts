import { NextResponse } from "next/server";
import { db } from "@/db";
import { basketItems, baskets, bookParts, books, pricingPapers, settings } from "@/db/schema";
import { eq } from "drizzle-orm";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const basketId = Number(id);
    const body = await req.json();

    let bookId = Number(body.bookId || 0) || null;
    const partId = Number(body.partId || 0) || null;
    let titleSnapshot = String(body.titleSnapshot || "").trim();
    let pageCount = Math.max(1, Math.trunc(Number(body.pageCount || 0)));

    if (partId) {
      const [part] = await db.select().from(bookParts).where(eq(bookParts.id, partId)).limit(1);
      if (part) {
        bookId = part.bookId;
        const [book] = await db.select().from(books).where(eq(books.id, part.bookId)).limit(1);
        titleSnapshot = book ? `${book.title} — ${part.title}` : part.title;
        pageCount = part.pageCount;
      }
    } else if (bookId) {
      const [book] = await db.select().from(books).where(eq(books.id, bookId)).limit(1);
      if (book) {
        titleSnapshot = book.title;
        pageCount = Math.max(1, book.pageCount);
      }
    }

    if (!titleSnapshot) {
      return NextResponse.json({ error: "عنوان العنصر مطلوب" }, { status: 400 });
    }

    let paperId = Number(body.paperId || 0) || null;
    if (!paperId) {
      const [defPaper] = await db
        .select()
        .from(pricingPapers)
        .where(eq(pricingPapers.isDefault, true))
        .limit(1);
      paperId = defPaper?.id ?? null;
    }

    let preferences: { colorMode?: string; sideMode?: string } = {};
    if (bookId) {
      const [pref] = await db.select().from(settings).where(eq(settings.key, `book_print_${bookId}`));
      try { preferences = pref ? JSON.parse(pref.value) : {}; } catch { preferences = {}; }
    }
    const [item] = await db
      .insert(basketItems)
      .values({
        basketId,
        bookId,
        partId,
        titleSnapshot,
        pageCount,
        blankPages: Math.max(0, Math.trunc(Number(body.blankPages || 0))),
        quantity: Math.max(1, Math.trunc(Number(body.quantity || 1))),
        paperId,
        colorMode: (body.colorMode ?? preferences.colorMode) === "color" ? "color" : "bw",
        sideMode: (body.sideMode ?? preferences.sideMode) === "single" ? "single" : "duplex",
        finishingIdsJson: JSON.stringify(Array.isArray(body.finishingIds) ? body.finishingIds.map(Number) : []),
      })
      .returning();

    await db.update(baskets).set({ updatedAt: new Date() }).where(eq(baskets.id, basketId));
    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    console.error("Basket item POST error:", err);
    return NextResponse.json({ error: "تعذر إضافة العنصر للسلة" }, { status: 400 });
  }
}
