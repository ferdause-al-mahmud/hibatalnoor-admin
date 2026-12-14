"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db";
import { Counter } from "@/lib/models/Counter";
import { Product } from "@/lib/models/Product";
import { StockReceipt } from "@/lib/models/StockReceipt";
import { adjustStock, OutOfStockError } from "@/lib/order-stock";
import { revalidateStorefront } from "@/lib/revalidate";
import { todayInDhaka, type StockEntryInput } from "@/lib/stock-entry";
import { STOCK_ENTRY_TYPES, STOCK_OUT_REASONS, variantLabel } from "@/lib/store-definitions";
import { InputError, runAction } from "./result";

// Receipts are numbered SR-1001, SR-1002, …
const FIRST_RECEIPT_NO = 1000;

const MODES = { "stock-in": "add", "stock-out": "remove", count: "set" } as const;

function receiptDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00+06:00`);
  if (Number.isNaN(date.getTime())) return null;
  // Allow today in Dhaka, never a future date.
  return value <= todayInDhaka() ? date : null;
}

/** Validates and saves a stock receipt, changing stock for each line in one transaction. */
async function saveReceipt(input: StockEntryInput, user: { id: string; name: string }) {
  const errors: Record<string, string> = {};
  if (!STOCK_ENTRY_TYPES.includes(input.type)) throw new InputError("Choose what kind of entry this is");
  const date = receiptDate(input.date);
  if (!date) errors.date = "Enter a date that isn't in the future";
  const reason = input.reason.trim();
  const note = input.note.trim().slice(0, 1000);
  if (input.type === "stock-out") {
    if (!(STOCK_OUT_REASONS as readonly string[]).includes(reason)) errors.reason = "Choose why the stock is removed";
    else if (reason === "Other" && !note) errors.note = "Say why the stock is removed";
  }

  const seen = new Set<string>();
  const lines = input.lines.filter((line) => {
    const key = `${line.productId}:${line.variantId ?? ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  if (!lines.length) errors.lines = "Add at least one product and enter a quantity";
  for (const line of lines) {
    const min = input.type === "count" ? 0 : 1;
    if (!Number.isInteger(line.quantity) || line.quantity < min || line.quantity > 100000) {
      errors[`line.${line.productId}:${line.variantId ?? ""}`] = input.type === "count" ? "Enter 0 or more" : "Enter 1 or more";
    }
  }
  for (const [productId, cost] of Object.entries(input.unitCosts ?? {})) {
    if (cost !== null && (!Number.isFinite(cost) || cost < 0)) errors[`cost.${productId}`] = "Enter 0 or more";
  }
  if (Object.keys(errors).length) throw new InputError("Please fix the highlighted fields", errors);
  if (!date) throw new InputError("Enter a date that isn't in the future");

  const supplier = input.type === "stock-in" ? input.supplier.trim().slice(0, 200) : "";
  const reference = input.type === "stock-in" ? input.reference.trim().slice(0, 100) : "";
  const movementNote =
    input.type === "stock-in"
      ? [supplier && `From ${supplier}`, reference && `Ref ${reference}`].filter(Boolean).join(" · ")
      : input.type === "stock-out"
        ? [reason, note].filter(Boolean).join(": ")
        : note;

  const { connection } = await connectToDatabase();
  let receiptNo = 0;
  try {
    await connection.transaction(async (session) => {
      const counter = await Counter.findOneAndUpdate(
        { _id: "stockReceiptNo" },
        { $inc: { seq: 1 } },
        { upsert: true, returnDocument: "after", session },
      );
      if (!counter) throw new Error("Couldn't allocate a receipt number");
      receiptNo = FIRST_RECEIPT_NO + counter.seq;

      const products = new Map(
        (await Product.find({ _id: { $in: lines.map((line) => line.productId) } }).session(session).lean()).map((product) => [
          product._id,
          product,
        ]),
      );

      const saved = [];
      for (const line of lines) {
        const product = products.get(line.productId);
        if (!product) throw new InputError("A product on this receipt no longer exists. Reload the page.");
        const variant = line.variantId ? product.variants.find((item) => String(item._id) === line.variantId) : undefined;
        if (product.variants.length ? !variant : line.variantId) {
          throw new InputError(`The options of ${product.name} changed. Reload the page.`);
        }
        const stockLine = {
          productId: product._id,
          variantId: variant ? String(variant._id) : null,
          name: product.name,
          variantLabel: variant ? variantLabel(variant.options) : null,
          sku: variant?.sku ?? null,
        };
        const result = await adjustStock(stockLine, MODES[input.type], line.quantity, {
          session,
          reason: input.type,
          by: user.name,
          receiptNo,
          note: movementNote || undefined,
        });
        const unitCost = input.type === "stock-in" ? (input.unitCosts?.[product._id] ?? product.costPrice ?? null) : null;
        saved.push({
          productId: stockLine.productId,
          variantId: stockLine.variantId ?? undefined,
          productName: stockLine.name,
          variantLabel: stockLine.variantLabel ?? undefined,
          sku: stockLine.sku ?? undefined,
          ...result,
          unitCost: unitCost === null ? undefined : Math.round(unitCost),
        });
      }

      await StockReceipt.create(
        [
          {
            receiptNo,
            type: input.type,
            date,
            supplier: supplier || undefined,
            reference: reference || undefined,
            reason: input.type === "stock-out" ? reason : undefined,
            note: note || undefined,
            lines: saved,
            units: saved.reduce((sum, line) => sum + line.change, 0),
            totalCost: saved.reduce((sum, line) => sum + (line.unitCost ?? 0) * Math.max(0, line.change), 0),
            createdBy: user.name,
          },
        ],
        { session },
      );
    });
  } catch (error) {
    if (error instanceof OutOfStockError) throw new InputError(error.message);
    throw error;
  }

  revalidatePath("/products", "layout");
  revalidatePath("/dashboard");
  await revalidateStorefront(["products"], user.id);
  return receiptNo;
}

/** Saves a Stock entry (received, removed or counted) as a numbered receipt. Returns its number. */
export async function createStockReceipt(input: StockEntryInput) {
  return runAction(async () => {
    const user = await requireStaff();
    return saveReceipt(input, user);
  }, "Stock saved");
}
