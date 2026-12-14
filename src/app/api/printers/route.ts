import { execFile } from "node:child_process";
import { promisify } from "node:util";

export const dynamic = "force-dynamic";
export async function GET() {
  if (process.platform !== "win32") return Response.json({ error: "البحث عن الطابعات متاح في نسخة Windows فقط" }, { status: 400 });
  try {
    const { stdout } = await promisify(execFile)("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", "[Console]::OutputEncoding = [System.Text.Encoding]::UTF8; @(Get-Printer | Select-Object -ExpandProperty Name) | ConvertTo-Json -Compress"], { timeout: 15000, windowsHide: true, encoding: "utf8" });
    const parsed = JSON.parse(stdout.trim() || "[]");
    const printers = (Array.isArray(parsed) ? parsed : [parsed]).filter((v): v is string => typeof v === "string");
    return Response.json({ printers });
  } catch {
    return Response.json({ error: "تعذر البحث عن طابعات Windows" }, { status: 500 });
  }
}
