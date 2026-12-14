"use server";

import { isValidObjectId } from "mongoose";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db";
import { Order } from "@/lib/models/Order";
import { ISSUE_STATUSES, type IssueStatus } from "@/lib/issue-meta";
import { ReturnIssue } from "@/lib/models/ReturnIssue";
import { InputError, runAction } from "./result";

export type IssueInput = { orderID: number; type: string; description: string };
export type IssueUpdate = { status: IssueStatus; resolution: string; refundAmount: number; exchangeOrderID: number | null; note: string };

function refresh(orderID?: number) {
  revalidatePath("/returns");
  if (orderID) revalidatePath(`/orders/${orderID}`);
}

/** Name and phone of an order, to check the number before opening an issue. */
export async function lookUpOrder(orderID: number) {
  return runAction(async () => {
    await requireStaff();
    await connectToDatabase();
    const order = await Order.findOne({ orderID }, { customer: 1, status: 1, total: 1 }).lean();
    if (!order) return null;
    return { name: order.customer.name, phone: order.customer.phone, status: order.status, total: order.total };
  });
}

export async function createIssue(input: IssueInput) {
  return runAction(async () => {
    const user = await requireStaff();
    const errors: Record<string, string> = {};
    if (!Number.isInteger(input.orderID) || input.orderID < 1) errors.orderID = "Enter the order number";
    if (!input.type.trim()) errors.type = "Choose what happened";
    if (Object.keys(errors).length) throw new InputError("Please fix the highlighted fields", errors);

    await connectToDatabase();
    const order = await Order.findOne({ orderID: input.orderID }, { customer: 1 }).lean();
    if (!order) throw new InputError("No order with that number", { orderID: "Not found" });

    await ReturnIssue.create({
      orderID: input.orderID,
      customerName: order.customer.name,
      phone: order.customer.phone,
      type: input.type.trim(),
      description: input.description.trim(),
      createdBy: user.name,
      history: [{ status: "open", note: "Issue opened", by: user.name }],
    });
    refresh(input.orderID);
  }, "Issue opened");
}

export async function updateIssue(id: string, input: IssueUpdate) {
  return runAction(async () => {
    const user = await requireStaff();
    if (!isValidObjectId(id)) throw new InputError("This issue no longer exists");
    if (!ISSUE_STATUSES.includes(input.status)) throw new InputError("Unknown status");
    if (!Number.isFinite(input.refundAmount) || input.refundAmount < 0) throw new InputError("Enter a refund of 0 or more", { refundAmount: "0 or more" });

    await connectToDatabase();
    const issue = await ReturnIssue.findById(id);
    if (!issue) throw new InputError("This issue no longer exists");
    const closing = (input.status === "resolved" || input.status === "rejected") && !["resolved", "rejected"].includes(issue.status);
    if (input.status === "resolved" && !input.resolution.trim()) throw new InputError("Say how it was resolved", { resolution: "Choose a resolution" });

    if (input.status !== issue.status || input.note.trim()) {
      issue.history.push({ status: input.status, note: input.note.trim() || undefined, by: user.name, at: new Date() });
    }
    issue.status = input.status;
    issue.resolution = input.resolution.trim();
    issue.refundAmount = Math.round(input.refundAmount);
    issue.exchangeOrderID = input.exchangeOrderID ?? undefined;
    if (closing) issue.resolvedAt = new Date();
    if (!["resolved", "rejected"].includes(input.status)) issue.resolvedAt = undefined;
    await issue.save();
    refresh(issue.orderID);
  }, "Issue updated");
}

export async function deleteIssue(id: string) {
  return runAction(async () => {
    await requireStaff({ adminOnly: true });
    if (!isValidObjectId(id)) throw new InputError("This issue no longer exists");
    await connectToDatabase();
    await ReturnIssue.deleteOne({ _id: id });
    refresh();
  }, "Issue deleted");
}
