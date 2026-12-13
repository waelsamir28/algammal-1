import { NextResponse } from "next/server";
import { inspectPdfBuffer } from "@/lib/pdf-engine";

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const file = form.get("pdf");
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "لم يتم إرفاق ملف PDF" }, { status: 400 });
    }
    const buf = new Uint8Array(await file.arrayBuffer());
    const info = await inspectPdfBuffer(buf);
    return NextResponse.json({
      fileName: file.name,
      pageCount: info.pageCount,
      sizeBytes: info.sizeBytes,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "ملف PDF غير صالح";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
