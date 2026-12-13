import { NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { resolveDataPath } from "@/lib/pdf-engine";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const rel = url.searchParams.get("path") || "";
    if (!rel) {
      return NextResponse.json({ error: "مسار الملف مطلوب" }, { status: 400 });
    }
    const abs = resolveDataPath(rel);
    const bytes = await fs.readFile(abs);
    const ext = path.extname(abs).toLowerCase();
    const download = url.searchParams.get("download") === "1";

    const contentType =
      ext === ".pdf"
        ? "application/pdf"
        : ext === ".json"
          ? "application/json"
          : ext === ".png"
            ? "image/png"
            : ext === ".jpg" || ext === ".jpeg"
              ? "image/jpeg"
              : "application/octet-stream";

    const filename = path.basename(abs).replace(/[^a-zA-Z0-9._-]/g, "_");
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(bytes.byteLength),
        "Content-Disposition": download
          ? `attachment; filename="${filename}"`
          : `inline; filename="${filename}"`,
        "Cache-Control": "private, max-age=60",
      },
    });
  } catch {
    return NextResponse.json({ error: "الملف غير موجود" }, { status: 404 });
  }
}
