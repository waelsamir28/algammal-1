import assert from "node:assert/strict";
import {
  calculateBasketPricing,
  calculateItemPricing,
  calculateSheetsPerCopy,
} from "./pricing-engine";
import { formatEGP, parseEGPToPiasters, roundPiasters } from "./money";

// 1. Exact sheet calculation rules
assert.equal(calculateSheetsPerCopy(101, "duplex"), 51, "101 pages duplex MUST equal 51 sheets");
assert.equal(calculateSheetsPerCopy(100, "duplex"), 50, "100 pages duplex MUST equal 50 sheets");
assert.equal(calculateSheetsPerCopy(1, "duplex"), 1, "1 page duplex MUST equal 1 sheet");
assert.equal(calculateSheetsPerCopy(101, "single"), 101, "101 pages single MUST equal 101 sheets");
assert.equal(calculateSheetsPerCopy(101, "duplex", 1), 51, "101 + 1 blank duplex = 51 sheets");
assert.equal(calculateSheetsPerCopy(101, "duplex", 2), 52, "101 + 2 blank duplex = 52 sheets");
assert.equal(calculateSheetsPerCopy(0, "duplex"), 0, "0 pages = 0 sheets");

// 2. Integer piaster rounding (0.25, 0.50, 1.00 EGP)
assert.equal(roundPiasters(6545, 50), 6550);
assert.equal(roundPiasters(6520, 50), 6500);
assert.equal(roundPiasters(6513, 25), 6525);
assert.equal(roundPiasters(6512, 25), 6500);
assert.equal(roundPiasters(6550, 100), 6600);
assert.equal(roundPiasters(6549, 100), 6500);
assert.equal(parseEGPToPiasters("65.45"), 6545);
assert.equal(formatEGP(6550), "65.50 ج.م");

// 3. Full item + basket pricing (101 pages duplex, A4 80g, wire + cover)
const paper = { id: 1, name: "A4 80g", size: "A4", sheetCostPiasters: 30, wastePercentBps: 300 };
const rate = { paperId: 1, colorMode: "bw" as const, sideMode: "duplex" as const, pricePerPagePiasters: 45, costPerPagePiasters: 10 };
const finishings = [
  { id: 1, name: "سلك حلزوني", category: "wire", costPiasters: 600, pricePiasters: 1200 },
  { id: 2, name: "غلاف شفاف", category: "cover", costPiasters: 400, pricePiasters: 800 },
];

const item = calculateItemPricing({
  pageCount: 101,
  quantity: 1,
  colorMode: "bw",
  sideMode: "duplex",
  paper,
  rate,
  finishings,
});

assert.equal(item.sheetsPerCopy, 51);
assert.equal(item.paperCostPiasters, 51 * 30); // 1530 piasters
assert.equal(item.printSalePiasters, 51 * 45); // physical sheets
assert.equal(item.finishingSalePiasters, 2000); // 20.00 EGP
assert.equal(item.lineTotalPiasters, 4295); // 42.95 EGP
assert.ok(Number.isInteger(item.lineCostPiasters), "All costs must be exact integers (piasters)");

const basket = calculateBasketPricing(
  [{ pageCount: 101, quantity: 1, colorMode: "bw", sideMode: "duplex", paper, rate, finishings }],
  0,
  50
);
assert.equal(basket.totalPiasters, 4300, "Rounded to nearest 0.50 EGP = 43.00");
assert.equal(basket.totalSheets, 51);

console.log("✅ All Pricing Engine & Money integer-piaster tests passed!");
