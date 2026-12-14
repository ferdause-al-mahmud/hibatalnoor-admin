import "server-only";
import { Types, type ClientSession } from "mongoose";
import { Product } from "@/lib/models/Product";
import { StockMovement } from "@/lib/models/StockMovement";
import type { StockReason } from "@/lib/store-definitions";

// Every stock change in the admin goes through this file, inside a transaction, and writes a line to
// the stock history (StockMovement) in that same transaction. The storefront's checkout does the
// same in customer/lib/orders.ts.
//
// Rules:
// - Stock never goes below 0: taking stock only happens when enough is left, otherwise nothing changes
//   and OutOfStockError says how many are left.
// - A variant's stock and the product's total move together. The total only counts active variants
//   (see the Product model's hook), so a change to a hidden variant leaves the total alone.
// - soldCount (it drives "Best sellers") follows orders: up when an order takes stock, down when its
//   items come back. Stock received or removed by hand doesn't touch it.

export type StockLine = {
  productId: string;
  variantId?: string | null;
  quantity: number;
  name: string;
  variantLabel?: string | null;
  sku?: string | null;
};

export type StockContext = {
  session: ClientSession;
  reason: StockReason;
  /** Staff member's name. */
  by: string;
  orderID?: number;
  receiptNo?: number;
  note?: string;
};

export class OutOfStockError extends Error {}

export function lineName(line: { name: string; variantLabel?: string | null }) {
  return line.variantLabel ? `${line.name} (${line.variantLabel})` : line.name;
}

function variantObjectId(line: { variantId?: string | null }) {
  if (!line.variantId) return null;
  return Types.ObjectId.isValid(line.variantId) ? new Types.ObjectId(line.variantId) : undefined;
}

/** Units of this variant (or product without variants) right now, or null if it no longer exists. */
export async function unitsInStock(line: Pick<StockLine, "productId" | "variantId">, session: ClientSession) {
  const product = await Product.findById(line.productId, { stock: 1, variants: 1 }).session(session).lean();
  if (!product) return null;
  if (line.variantId) {
    const variant = product.variants.find((item) => String(item._id) === line.variantId);
    return variant ? variant.stock : null;
  }
  return product.variants.length ? null : product.stock;
}

/**
 * Moves stock by `delta`. With `expect`, only applies while the stock is exactly that number; with a
 * negative delta, only while at least that many are left. Returns false when nothing was changed.
 */
async function applyChange(
  line: Pick<StockLine, "productId" | "variantId">,
  delta: number,
  session: ClientSession,
  { soldDelta = 0, expect }: { soldDelta?: number; expect?: number } = {},
) {
  if (delta === 0) return true;
  const guard = expect !== undefined ? { stock: expect } : delta < 0 ? { stock: { $gte: -delta } } : {};
  const sold = soldDelta ? { soldCount: soldDelta } : {};
  const variantId = variantObjectId(line);
  if (variantId === undefined) return false;

  if (variantId) {
    // Active variant: the product's total moves too. Hidden variant: only the variant's own count.
    for (const active of [true, false]) {
      const result = await Product.updateOne(
        { _id: line.productId, variants: { $elemMatch: { _id: variantId, isActive: active ? { $ne: false } : false, ...guard } } },
        { $inc: { "variants.$.stock": delta, ...(active ? { stock: delta } : {}), ...sold } },
        { session },
      );
      if (result.modifiedCount === 1) return true;
    }
    return false;
  }

  const result = await Product.updateOne(
    { _id: line.productId, "variants.0": { $exists: false }, ...guard },
    { $inc: { stock: delta, ...sold } },
    { session },
  );
  return result.modifiedCount === 1;
}

/** Writes one line of the stock history. */
export async function recordStockMovement(line: StockLine, change: number, stockAfter: number | null, ctx: StockContext, note?: string) {
  await StockMovement.create(
    [
      {
        productId: line.productId,
        variantId: line.variantId || undefined,
        productName: line.name,
        variantLabel: line.variantLabel || undefined,
        sku: line.sku || undefined,
        change,
        stockAfter: stockAfter ?? undefined,
        reason: ctx.reason,
        orderID: ctx.orderID,
        receiptNo: ctx.receiptNo,
        note: [ctx.note, note].filter(Boolean).join(" · ") || undefined,
        by: ctx.by,
      },
    ],
    { session: ctx.session },
  );
}

/** Takes stock for an order line, or throws OutOfStockError (nothing changes) if not enough is left. */
export async function takeStock(line: StockLine, ctx: StockContext, { countAsSold = true } = {}) {
  const quantity = line.quantity;
  if (!Number.isInteger(quantity) || quantity < 1) throw new OutOfStockError(`Invalid quantity for ${lineName(line)}`);
  const applied = await applyChange(line, -quantity, ctx.session, { soldDelta: countAsSold ? quantity : 0 });
  const left = await unitsInStock(line, ctx.session);
  if (!applied) {
    if (left === null) throw new OutOfStockError(`${lineName(line)} no longer exists in the catalog`);
    throw new OutOfStockError(left > 0 ? `Only ${left} × ${lineName(line)} left in stock` : `${lineName(line)} is out of stock`);
  }
  await recordStockMovement(line, -quantity, left, ctx);
}

/**
 * Puts an order line back on the shelf. If its product or variant was deleted since, nothing can be
 * added; that is recorded in the history (change 0) instead of failing the whole action.
 */
export async function putBackStock(line: StockLine, ctx: StockContext, { unsell = true } = {}) {
  const quantity = line.quantity;
  if (!Number.isInteger(quantity) || quantity < 1) return;
  const applied = await applyChange(line, quantity, ctx.session, { soldDelta: unsell ? -quantity : 0 });
  if (!applied && unsell) {
    await Product.updateOne({ _id: line.productId }, { $inc: { soldCount: -quantity } }, { session: ctx.session });
  }
  const left = await unitsInStock(line, ctx.session);
  if (applied) await recordStockMovement(line, quantity, left, ctx);
  else await recordStockMovement(line, 0, left, ctx, `${quantity} not added: this ${line.variantId ? "option" : "product"} no longer exists`);
}

/** Order lines as stock lines. */
export function orderLines(
  items: { productId: string; variantId?: string | null; quantity: number; name: string; variantLabel?: string | null; sku?: string | null }[],
): StockLine[] {
  return items.map(({ productId, variantId, quantity, name, variantLabel, sku }) => ({ productId, variantId, quantity, name, variantLabel, sku }));
}

/**
 * The old items from a delivered exchange are back with us. They no longer count as sold; resellable
 * ones also go back on the shelf, damaged ones don't (recorded with change 0).
 */
export async function receiveExchangedItems(items: StockLine[], resellable: boolean, ctx: StockContext) {
  for (const item of items) {
    if (resellable) {
      await putBackStock(item, ctx);
    } else {
      await Product.updateOne({ _id: item.productId }, { $inc: { soldCount: -item.quantity } }, { session: ctx.session });
      await recordStockMovement(item, 0, await unitsInStock(item, ctx.session), ctx, `${item.quantity} received damaged, not put back in stock`);
    }
  }
}

/**
 * Manual stock change from a stock receipt: add (stock-in), remove (stock-out) or set to a counted
 * number (count). Returns the stock before and after. Throws OutOfStockError when it can't be applied.
 */
export async function adjustStock(
  line: Omit<StockLine, "quantity">,
  mode: "add" | "remove" | "set",
  quantity: number,
  ctx: StockContext,
) {
  const before = await unitsInStock(line, ctx.session);
  if (before === null) throw new OutOfStockError(`${lineName(line)} no longer exists in the catalog`);

  const change = mode === "add" ? quantity : mode === "remove" ? -quantity : quantity - before;
  if (mode === "remove" && quantity > before) {
    throw new OutOfStockError(before > 0 ? `Only ${before} × ${lineName(line)} in stock, can't remove ${quantity}` : `${lineName(line)} is already at 0`);
  }
  // A count only applies if nothing else changed the stock since it was read.
  const applied = await applyChange(line, change, ctx.session, mode === "set" ? { expect: before } : {});
  if (!applied) throw new OutOfStockError(`Stock of ${lineName(line)} just changed. Please try again.`);

  const after = before + change;
  if (change !== 0) await recordStockMovement({ ...line, quantity: Math.abs(change) }, change, after, ctx);
  return { before, change, after };
}

type OrderLineForStock = StockLine & { quantity: number };

/**
 * What an order's cancellation or return puts back (and a reopen takes out again): its items, minus
 * units that already came back to us through delivered exchanges (those were handled then).
 */
export function linesStillWithCustomer(
  items: OrderLineForStock[],
  exchanges: { exchangeReturnedAt?: Date | null; exchangeReturns?: { itemIndex: number; quantity: number }[] | null }[],
) {
  const back = new Map<number, number>();
  for (const exchange of exchanges) {
    if (!exchange.exchangeReturnedAt) continue;
    for (const line of exchange.exchangeReturns ?? []) back.set(line.itemIndex, (back.get(line.itemIndex) ?? 0) + line.quantity);
  }
  return orderLines(items)
    .map((item, index) => ({ ...item, quantity: item.quantity - (back.get(index) ?? 0) }))
    .filter((item) => item.quantity > 0);
}
