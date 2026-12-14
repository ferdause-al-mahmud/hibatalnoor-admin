// What the Stock entry form sends to createStockReceipt(). Client-safe.

import type { StockEntryType } from "@/lib/store-definitions";

export type StockEntryLine = {
  productId: string;
  /** null for a product without options. */
  variantId: string | null;
  /** Units to add (stock-in) or remove (stock-out), or the counted total (count). */
  quantity: number;
};

export type StockEntryInput = {
  type: StockEntryType;
  /** Date on the receipt, YYYY-MM-DD (Dhaka time). */
  date: string;
  supplier: string;
  /** Supplier's invoice or challan number. */
  reference: string;
  /** Why stock is removed (stock-out), one of STOCK_OUT_REASONS. */
  reason: string;
  note: string;
  lines: StockEntryLine[];
  /** Cost of one unit, per product code (stock received only). */
  unitCosts: Record<string, number | null>;
};

/** A product as the Stock entry form lists it. */
export type StockProduct = {
  id: string;
  name: string;
  image: string | null;
  costPrice: number | null;
  stock: number;
  isActive: boolean;
  variants: { id: string; label: string; sku: string; stock: number; isActive: boolean }[];
};

export const stockEntryLabels: Record<StockEntryType, { title: string; verb: string; quantity: string }> = {
  "stock-in": { title: "Stock received", verb: "Receive stock", quantity: "Add" },
  "stock-out": { title: "Stock removed", verb: "Remove stock", quantity: "Remove" },
  count: { title: "Stock count", verb: "Stock count", quantity: "Counted" },
};

/** Today's date in Dhaka as YYYY-MM-DD. */
export function todayInDhaka() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });
}
