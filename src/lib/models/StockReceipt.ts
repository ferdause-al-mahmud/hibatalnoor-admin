import "server-only";
import { model, models, Schema, type InferSchemaType } from "mongoose";
import { STOCK_ENTRY_TYPES } from "@/lib/store-definitions";

// A manual stock entry made in the admin (Stock → Stock entry): stock received from a supplier,
// stock removed (damaged, lost…), or a stock count that corrects the numbers. Admin only.

const receiptLineSchema = new Schema(
  {
    productId: { type: String, required: true },
    variantId: { type: String },
    productName: { type: String, required: true },
    variantLabel: { type: String },
    sku: { type: String },
    before: { type: Number, required: true },
    // Units added (positive) or removed (negative).
    change: { type: Number, required: true },
    after: { type: Number, required: true },
    // Cost of one unit on this receipt (stock received only).
    unitCost: { type: Number, min: 0 },
  },
  { _id: false },
);

const stockReceiptSchema = new Schema(
  {
    // Shown as SR-1001, SR-1002, …
    receiptNo: { type: Number, required: true, unique: true },
    type: { type: String, enum: STOCK_ENTRY_TYPES, required: true, index: true },
    // The date on the receipt (when the goods arrived or were counted); createdAt is when it was entered.
    date: { type: Date, required: true },
    supplier: { type: String },
    // Supplier's invoice or challan number.
    reference: { type: String },
    // Why stock was removed (stock-out only), e.g. "Damaged".
    reason: { type: String },
    note: { type: String },
    lines: { type: [receiptLineSchema], required: true },
    // Net units added (negative when removed).
    units: { type: Number, required: true },
    // Σ unit cost × units received.
    totalCost: { type: Number, default: 0 },
    createdBy: { type: String, required: true },
  },
  { timestamps: true, collection: "stock_receipts" },
);

stockReceiptSchema.index({ createdAt: -1 });

export type StockReceiptDocument = InferSchemaType<typeof stockReceiptSchema>;

const createStockReceiptModel = () => model("StockReceipt", stockReceiptSchema);

export const StockReceipt =
  (models.StockReceipt as ReturnType<typeof createStockReceiptModel> | undefined) ?? createStockReceiptModel();

export function receiptCode(receiptNo: number) {
  return `SR-${receiptNo}`;
}
