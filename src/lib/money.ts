/**
 * Exact integer-piaster monetary helpers for ALGAMMAL PRINT.
 * 1 EGP = 100 piasters. NEVER use float/double for storage or core arithmetic.
 * Strictly NO tax/VAT calculations.
 */

export type RoundingStepPiasters = 1 | 25 | 50 | 100;

export function roundPiasters(
  amountPiasters: number,
  stepPiasters: number = 50
): number {
  const safeAmount = Math.trunc(amountPiasters);
  const step = stepPiasters === 25 || stepPiasters === 50 || stepPiasters === 100 ? stepPiasters : 1;
  if (step === 1) return safeAmount;
  const remainder = safeAmount % step;
  const half = step / 2;
  if (remainder >= half) {
    return safeAmount + (step - remainder);
  }
  return safeAmount - remainder;
}

export function formatEGP(
  amountPiasters: number | null | undefined,
  withCurrency = true
): string {
  const value = Math.trunc(amountPiasters ?? 0);
  const isNegative = value < 0;
  const abs = Math.abs(value);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  const wholeFormatted = whole.toLocaleString("en-US");
  const fracFormatted = frac.toString().padStart(2, "0");
  const sign = isNegative ? "-" : "";
  return withCurrency
    ? `${sign}${wholeFormatted}.${fracFormatted} ج.م`
    : `${sign}${wholeFormatted}.${fracFormatted}`;
}

export function parseEGPToPiasters(input: string | number): number {
  if (typeof input === "number") {
    if (!Number.isFinite(input)) return 0;
    return Math.round(input * 100);
  }
  const cleaned = input.replace(/[^\d.-]/g, "").trim();
  if (!cleaned) return 0;
  const isNeg = cleaned.startsWith("-");
  const unsigned = isNeg ? cleaned.slice(1) : cleaned;
  const [wholeStr = "0", fracStr = ""] = unsigned.split(".");
  const whole = parseInt(wholeStr || "0", 10) || 0;
  const fracPadded = (fracStr + "00").slice(0, 2);
  const frac = parseInt(fracPadded, 10) || 0;
  const total = whole * 100 + frac;
  return isNeg ? -total : total;
}

export function applyBps(amountPiasters: number, bps: number): number {
  // Exact integer rounding half-up: (amount * bps + 5000) / 10000
  const safe = Math.trunc(amountPiasters);
  const safeBps = Math.max(0, Math.trunc(bps));
  return Math.floor((safe * safeBps + 5000) / 10000);
}
