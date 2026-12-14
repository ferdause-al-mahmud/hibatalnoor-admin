import "server-only";
import { model, models, Schema, type InferSchemaType } from "mongoose";
import { STOCK_REASONS } from "@/lib/store-definitions";

// Identical in customer/lib/models/StockMovement.ts — change both together.

// One line of the stock history: a change to one product, or one variant of it.
// Written in the same transaction as the stock change itself, so the history never drifts from stock.
const stockMovementSchema = new Schema(
  {
    productId: { type: String, required: true, index: true },
    // Absent for products without variants.
    variantId: { type: String },
    // Copied at the time, so the history still reads right if the product is renamed or deleted.
    productName: { type: String, required: true },
    variantLabel: { type: String },
    sku: { type: String },
    // Units added (positive) or taken out (negative). 0 when nothing could be put back, see `note`.
    change: { type: Number, required: true },
    // Units of this product/variant left right after the change; absent when it no longer exists.
    stockAfter: { type: Number },
    reason: { type: String, enum: STOCK_REASONS, required: true, index: true },
    // The order behind it (orders, cancellations, returns, exchanges).
    orderID: { type: Number, index: true },
    // The stock receipt behind it (Stock entry in the admin).
    receiptNo: { type: Number, index: true },
    note: { type: String },
    // Staff member's name, or "Website" for storefront checkouts.
    by: { type: String },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: "stock_movements" },
);

stockMovementSchema.index({ createdAt: -1 });
stockMovementSchema.index({ productId: 1, createdAt: -1 });

export type StockMovementDocument = InferSchemaType<typeof stockMovementSchema>;

const createStockMovementModel = () => model("StockMovement", stockMovementSchema);

export const StockMovement =
  (models.StockMovement as ReturnType<typeof createStockMovementModel> | undefined) ?? createStockMovementModel();
