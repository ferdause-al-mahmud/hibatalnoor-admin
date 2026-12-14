"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db";
import { Order } from "@/lib/models/Order";
import { InputError, runAction } from "./result";

// bKash payments are checked by hand: staff find the transaction ID in the bKash app (or merchant
// panel), then verify it here, or reject it so the order falls back to cash on delivery.

function refresh(orderID: number) {
  revalidatePath("/orders");
  revalidatePath(`/orders/${orderID}`);
  revalidatePath("/dashboard");
}

async function bkashOrder(orderID: number) {
  await connectToDatabase();
  const order = await Order.findOne({ orderID });
  if (!order) throw new InputError("This order no longer exists");
  if (order.paymentOption !== "bkash" || !order.bkash?.trxId) throw new InputError("This order wasn't paid with bKash");
  return order;
}

/** The money arrived: the order is paid in full and the courier collects nothing. */
export async function verifyBkashPayment(orderID: number) {
  return runAction(async () => {
    const user = await requireStaff();
    const order = await bkashOrder(orderID);
    if (order.paymentStatus === "refunded") throw new InputError("This order was refunded");

    order.paymentStatus = "paid";
    order.advancePaid = order.total;
    order.set("bkash.verifiedAt", new Date());
    order.set("bkash.verifiedBy", user.name);
    order.set("bkash.rejectedAt", undefined);
    order.set("bkash.rejectedReason", undefined);
    // A paid website order is ready to process; confirm it if nobody has yet.
    if (order.status === "pending") {
      order.status = "confirmed";
      order.statusHistory.push({ status: "confirmed", note: `bKash payment ${order.bkash?.trxId} verified`, by: user.name, at: new Date() });
    }
    await order.save();
    refresh(orderID);
  }, "bKash payment verified — order marked paid");
}

/** The transaction couldn't be found (or the amount was wrong): fall back to cash on delivery. */
export async function rejectBkashPayment(orderID: number, reason: string) {
  return runAction(async () => {
    const user = await requireStaff();
    const order = await bkashOrder(orderID);
    if (["delivered", "returned"].includes(order.status)) throw new InputError(`This order is already ${order.status}`);

    const note = reason.trim() || "Transaction not found";
    order.paymentStatus = "unpaid";
    order.advancePaid = 0;
    order.set("bkash.verifiedAt", undefined);
    order.set("bkash.verifiedBy", undefined);
    order.set("bkash.rejectedAt", new Date());
    order.set("bkash.rejectedReason", note);
    order.adminNote = [order.adminNote, `bKash ${order.bkash?.trxId} rejected by ${user.name}: ${note}. Collect cash on delivery.`]
      .filter(Boolean)
      .join("\n");
    await order.save();
    refresh(orderID);
  }, "bKash payment rejected — the courier will collect cash");
}
