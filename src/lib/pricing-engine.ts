import { applyBps, roundPiasters } from "./money";

export type ColorMode = "bw" | "color";
export type SideMode = "single" | "duplex";

export interface PaperConfig {
  id: number;
  name: string;
  size: string;
  sheetCostPiasters: number;
  wastePercentBps: number; // e.g., 300 = 3%
}

export interface PrintRateConfig {
  paperId: number;
  colorMode: ColorMode;
  sideMode: SideMode;
  pricePerPagePiasters: number;
  costPerPagePiasters: number;
}

export interface FinishingConfig {
  id: number;
  name: string;
  category: string;
  costPiasters: number;
  pricePiasters: number;
}

export interface PricingItemInput {
  pageCount: number;
  blankPages?: number;
  quantity: number;
  colorMode: ColorMode;
  sideMode: SideMode;
  paper: PaperConfig;
  rate: PrintRateConfig;
  finishings: FinishingConfig[];
}

export interface PricingItemResult {
  pageCount: number;
  blankPages: number;
  effectivePagesPerCopy: number;
  sheetsPerCopy: number;
  totalPages: number;
  totalSheets: number;
  wasteSheets: number;
  paperCostPiasters: number;
  wasteCostPiasters: number;
  printCostPiasters: number;
  finishingCostPiasters: number;
  lineCostPiasters: number;
  printSalePiasters: number;
  finishingSalePiasters: number;
  unitPricePiasters: number;
  lineTotalPiasters: number;
  lineProfitPiasters: number;
  finishingSummary: string;
}

export interface BasketPricingResult {
  items: PricingItemResult[];
  totalPages: number;
  totalSheets: number;
  rawSubtotalPiasters: number;
  discountPiasters: number;
  beforeRoundingPiasters: number;
  totalPiasters: number;
  roundingDeltaPiasters: number;
  totalCostPiasters: number;
  paperCostPiasters: number;
  wasteCostPiasters: number;
  printCostPiasters: number;
  finishingCostPiasters: number;
  profitPiasters: number;
  roundingStepPiasters: number;
}

/**
 * Core sheet calculation rule (NEVER equate PDF pages with physical sheets!).
 * Example: 101 pages duplex = 51 sheets (last page printed on 1 side).
 */
export function calculateSheetsPerCopy(
  pageCount: number,
  sideMode: SideMode,
  blankPages = 0
): number {
  const effectivePages = Math.max(0, Math.trunc(pageCount)) + Math.max(0, Math.trunc(blankPages));
  if (effectivePages === 0) return 0;
  if (sideMode === "duplex") {
    return Math.ceil(effectivePages / 2);
  }
  return effectivePages;
}

export function calculateItemPricing(input: PricingItemInput): PricingItemResult {
  const pageCount = Math.max(0, Math.trunc(input.pageCount));
  const blankPages = Math.max(0, Math.trunc(input.blankPages ?? 0));
  const quantity = Math.max(1, Math.trunc(input.quantity));
  const effectivePagesPerCopy = pageCount + blankPages;

  const sheetsPerCopy = calculateSheetsPerCopy(pageCount, input.sideMode, blankPages);
  const totalPages = pageCount * quantity;
  const totalSheets = sheetsPerCopy * quantity;

  // Waste calculated strictly in integer basis points
  const wasteSheets =
    totalSheets > 0 && input.paper.wastePercentBps > 0
      ? Math.max(1, Math.ceil((totalSheets * input.paper.wastePercentBps) / 10000))
      : 0;

  const paperCostPiasters = totalSheets * input.paper.sheetCostPiasters;
  const wasteCostPiasters = applyBps(paperCostPiasters, input.paper.wastePercentBps);

  // Sale price includes paper and is charged per physical sheet for either side mode.
  // The legacy database field retains its name to preserve existing data.
  const printCostPiasters = totalPages * input.rate.costPerPagePiasters;
  const printSalePiasters = totalSheets * input.rate.pricePerPagePiasters;

  // Finishing is applied per copy
  const finishingCostPerCopy = input.finishings.reduce((acc, f) => acc + f.costPiasters, 0);
  const finishingPricePerCopy = input.finishings.reduce((acc, f) => acc + f.pricePiasters, 0);
  const finishingCostPiasters = finishingCostPerCopy * quantity;
  const finishingSalePiasters = finishingPricePerCopy * quantity;

  const lineCostPiasters =
    paperCostPiasters + wasteCostPiasters + printCostPiasters + finishingCostPiasters;
  const lineTotalPiasters = printSalePiasters + finishingSalePiasters;
  const unitPricePiasters = Math.round(lineTotalPiasters / quantity);
  const lineProfitPiasters = lineTotalPiasters - lineCostPiasters;

  const finishingSummary =
    input.finishings.length > 0
      ? input.finishings.map((f) => f.name).join(" + ")
      : "بدون تشطيب";

  return {
    pageCount,
    blankPages,
    effectivePagesPerCopy,
    sheetsPerCopy,
    totalPages,
    totalSheets,
    wasteSheets,
    paperCostPiasters,
    wasteCostPiasters,
    printCostPiasters,
    finishingCostPiasters,
    lineCostPiasters,
    printSalePiasters,
    finishingSalePiasters,
    unitPricePiasters,
    lineTotalPiasters,
    lineProfitPiasters,
    finishingSummary,
  };
}

export function calculateBasketPricing(
  items: PricingItemInput[],
  discountPiasters: number = 0,
  roundingStepPiasters: number = 50
): BasketPricingResult {
  const computed = items.map(calculateItemPricing);

  const totalPages = computed.reduce((s, i) => s + i.totalPages, 0);
  const totalSheets = computed.reduce((s, i) => s + i.totalSheets, 0);
  const rawSubtotalPiasters = computed.reduce((s, i) => s + i.lineTotalPiasters, 0);
  const paperCostPiasters = computed.reduce((s, i) => s + i.paperCostPiasters, 0);
  const wasteCostPiasters = computed.reduce((s, i) => s + i.wasteCostPiasters, 0);
  const printCostPiasters = computed.reduce((s, i) => s + i.printCostPiasters, 0);
  const finishingCostPiasters = computed.reduce((s, i) => s + i.finishingCostPiasters, 0);
  const totalCostPiasters = computed.reduce((s, i) => s + i.lineCostPiasters, 0);

  const safeDiscount = Math.min(Math.max(0, Math.trunc(discountPiasters)), rawSubtotalPiasters);
  const beforeRoundingPiasters = rawSubtotalPiasters - safeDiscount;
  const totalPiasters = roundPiasters(beforeRoundingPiasters, roundingStepPiasters);
  const roundingDeltaPiasters = totalPiasters - beforeRoundingPiasters;
  const profitPiasters = totalPiasters - totalCostPiasters;

  return {
    items: computed,
    totalPages,
    totalSheets,
    rawSubtotalPiasters,
    discountPiasters: safeDiscount,
    beforeRoundingPiasters,
    totalPiasters,
    roundingDeltaPiasters,
    totalCostPiasters,
    paperCostPiasters,
    wasteCostPiasters,
    printCostPiasters,
    finishingCostPiasters,
    profitPiasters,
    roundingStepPiasters,
  };
}
