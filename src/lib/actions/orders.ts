"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db";
import { Order } from "@/lib/models/Order";
import {
  linesStillWithCustomer,
  orderLines,
  OutOfStockError,
  putBackStock,
  receiveExchangedItems,
  takeStock,
} from "@/lib/order-stock";
import { revalidateStorefront } from "@/lib/revalidate";
import {
  ORDER_STATUSES,
  PAYMENT_STATUSES,
  RESTOCKING_STATUSES,
  type OrderStatus,
  type PaymentStatus,
  type StockReason,
} from "@/lib/store-definitions";
import { InputError, runAction } from "./result";

function refresh(orderID: number) {
  revalidatePath("/orders");
  revalidatePath(`/orders/${orderID}`);
  revalidatePath("/dashboard");
}

/**
 * Moves an order to a new status and records it in the history.
 *
 * Stock: cancelling or returning puts the items back on the shelf; moving such an order back to an
 * active status (reopening) takes them out again, if enough is in stock. `restockedAt` says which side
 * an order is on, so no move can ever happen twice. Delivering an exchange takes back the customer's
 * old items, into stock if `resellable`. Every change is written to the stock history.
 */
export async function updateOrderStatus(orderID: number, status: OrderStatus, note: string, options: { resellable?: boolean } = {}) {
  return runAction(async () => {
    const user = await requireStaff();
    if (!ORDER_STATUSES.includes(status)) throw new InputError("Unknown status");
    const { connection } = await connectToDatabase();

    let stockMoved = false;
    try {
      await connection.transaction(async (session) => {
        stockMoved = false;
        const order = await Order.findOne({ orderID }).session(session);
        if (!order) throw new InputError("This order no longer exists");
        if (order.status === status) throw new InputError(`The order is already ${status}`);
        const stock = (reason: StockReason) => ({ session, reason, by: user.name, orderID });

        // Exchanges made from this order. Units they already brought back were restocked then.
        const exchanges = await Order.find(
          { exchangeOf: orderID },
          { orderID: 1, status: 1, exchangeReturns: 1, exchangeReturnedAt: 1 },
        )
          .session(session)
          .lean();

        const backOnShelf = RESTOCKING_STATUSES.includes(status);
        if (backOnShelf && !order.restockedAt) {
          // An exchange still on its way would bring the same item back again when delivered.
          const open = exchanges.find((exchange) => !exchange.exchangeReturnedAt && !RESTOCKING_STATUSES.includes(exchange.status));
          if (open) throw new InputError(`Exchange #${open.orderID} for this order is still open. Cancel or deliver it first.`);
          for (const line of linesStillWithCustomer(order.items, exchanges)) {
            await putBackStock(line, stock(status === "cancelled" ? "cancelled" : "returned"));
          }
          order.restockedAt = new Date();
          stockMoved = true;
        } else if (!backOnShelf && order.restockedAt) {
          // Reopening a cancelled or returned order: its items leave the shelf again.
          for (const line of linesStillWithCustomer(order.items, exchanges)) await takeStock(line, stock("reopened"));
          order.restockedAt = undefined;
          stockMoved = true;
        }

        if (status === "delivered" && order.exchangeOf && order.exchangeReturns?.length && !order.exchangeReturnedAt) {
          // If the original order was returned or cancelled, its items (these included) are already back.
          const original = await Order.findOne({ orderID: order.exchangeOf }, { status: 1, restockedAt: 1 }).session(session).lean();
          if (original?.restockedAt) {
            throw new InputError(
              `Order #${order.exchangeOf} is ${original.status}, so its items are already back in stock. Reopen order #${order.exchangeOf} first, or cancel this exchange.`,
            );
          }
          const resellable = options.resellable ?? true;
          await receiveExchangedItems(orderLines(order.exchangeReturns), resellable, stock("exchange-in"));
          order.exchangeReturnedAt = new Date();
          order.exchangeReturnResellable = resellable;
          stockMoved = true;
        }

        order.status = status;
        order.statusHistory.push({ status, note: note.trim() || undefined, by: user.name, at: new Date() });
        // Revenue counts delivered orders on the day they were delivered.
        order.deliveredAt = status === "delivered" ? new Date() : undefined;
        if (status === "delivered" && order.paymentStatus === "unpaid") {
          // Cash on delivery: delivered means the courier collected the money.
          order.paymentStatus = "paid";
        }
        await order.save({ session });
      });
    } catch (error) {
      if (error instanceof OutOfStockError) throw new InputError(`Can't reopen this order: ${error.message}`);
      throw error;
    }

    refresh(orderID);
    if (stockMoved) {
      revalidatePath("/products/stock", "layout");
      await revalidateStorefront(["products"], user.id);
    }
  }, `Order marked ${status}`);
}

export async function updatePaymentStatus(orderID: number, paymentStatus: PaymentStatus) {
  return runAction(async () => {
    await requireStaff();
    if (!PAYMENT_STATUSES.includes(paymentStatus)) throw new InputError("Unknown payment status");
    await connectToDatabase();
    await Order.updateOne({ orderID }, { $set: { paymentStatus } });
    refresh(orderID);
  }, "Payment updated");
}

/** Records money received before delivery; the courier then collects only the rest. */
export async function updateAdvance(orderID: number, amount: number) {
  return runAction(async () => {
    await requireStaff();
    if (!Number.isFinite(amount) || amount < 0) throw new InputError("Enter 0 or more");
    await connectToDatabase();
    const order = await Order.findOne({ orderID });
    if (!order) throw new InputError("This order no longer exists");
    if (["delivered", "cancelled", "returned"].includes(order.status)) throw new InputError(`This order is already ${order.status}`);
    const advancePaid = Math.round(amount);
    if (advancePaid > order.total) throw new InputError(`The advance can't be more than the total (${order.total})`);

    order.advancePaid = advancePaid;
    if (order.paymentStatus !== "refunded") order.paymentStatus = advancePaid === order.total && advancePaid > 0 ? "paid" : "unpaid";
    await order.save();
    refresh(orderID);
  }, "Advance saved");
}

export async function updateCourier(orderID: number, courier: { name: string; trackingNumber: string; trackingUrl: string }) {
  return runAction(async () => {
    await requireStaff();
    const trackingUrl = courier.trackingUrl.trim();
    if (trackingUrl && !/^https?:\/\//.test(trackingUrl)) throw new InputError("The tracking link must start with https://");
    await connectToDatabase();
    await Order.updateOne(
      { orderID },
      { $set: { courier: { name: courier.name.trim(), trackingNumber: courier.trackingNumber.trim(), trackingUrl } } },
    );
    refresh(orderID);
  }, "Courier details saved");
}

export async function updateAdminNote(orderID: number, adminNote: string) {
  return runAction(async () => {
    await requireStaff();
    await connectToDatabase();
    await Order.updateOne({ orderID }, { $set: { adminNote: adminNote.trim().slice(0, 2000) } });
    refresh(orderID);
  }, "Note saved");
}

/** Fixes delivery details (a typo in the phone or address) before the order ships. */
export async function updateOrderCustomer(
  orderID: number,
  customer: { name: string; phone: string; email: string; address: string },
) {
  return runAction(async () => {
    await requireStaff();
    const phone = customer.phone.replace(/\D/g, "");
    const errors: Record<string, string> = {};
    if (customer.name.trim().length < 2) errors.name = "Enter a name";
    if (!/^01[3-9]\d{8}$/.test(phone)) errors.phone = "Enter an 11-digit number starting 013–019";
    if (customer.address.trim().length < 10) errors.address = "Enter the full address";
    if (Object.keys(errors).length) throw new InputError("Please fix the highlighted fields", errors);

    await connectToDatabase();
    await Order.updateOne(
      { orderID },
      {
        $set: {
          "customer.name": customer.name.trim(),
          "customer.phone": phone,
          "customer.email": customer.email.trim() || undefined,
          "customer.address": customer.address.trim(),
        },
      },
    );
    refresh(orderID);
  }, "Customer details saved");
}

/**
 * Deletes an order for good (admin only). With `restock`, its items go back on the shelf first,
 * unless that already happened (cancelled/returned) or they were delivered. Orders that exchanges
 * depend on can't be deleted, because that would let the same item be exchanged (and restocked) twice.
 */
export async function deleteOrder(orderID: number, restock: boolean) {
  return runAction(async () => {
    const user = await requireStaff({ adminOnly: true });
    const { connection } = await connectToDatabase();
    let restocked = false;
    await connection.transaction(async (session) => {
      restocked = false;
      const order = await Order.findOne({ orderID }).session(session);
      if (!order) return;
      const exchange = await Order.findOne({ exchangeOf: orderID }, { orderID: 1 }).session(session).lean();
      if (exchange) throw new InputError(`Exchange #${exchange.orderID} was made from this order. Delete that exchange first.`);
      if (order.exchangeReturnedAt) {
        throw new InputError("The items this exchange collected are already back in stock, so it can't be deleted. Mark it returned or cancelled instead.");
      }
      if (restock && !order.restockedAt && order.status !== "delivered") {
        for (const line of orderLines(order.items)) {
          await putBackStock(line, { session, reason: "order-deleted", by: user.name, orderID });
        }
        restocked = true;
      }
      await order.deleteOne({ session });
    });
    revalidatePath("/orders");
    revalidatePath("/dashboard");
    if (restocked) {
      revalidatePath("/products/stock", "layout");
      await revalidateStorefront(["products"], user.id);
    }
  }, `Order #${orderID} deleted`);
}
