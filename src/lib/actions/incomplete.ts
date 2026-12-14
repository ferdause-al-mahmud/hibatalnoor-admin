"use server";

import { isValidObjectId } from "mongoose";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db";
import { INCOMPLETE_STATUSES, IncompleteOrder, type IncompleteStatus } from "@/lib/models/IncompleteOrder";
import { InputError, runAction } from "./result";

function checkId(id: string) {
  if (!isValidObjectId(id)) throw new InputError("This checkout no longer exists");
}

export async function setIncompleteStatus(id: string, status: IncompleteStatus) {
  return runAction(async () => {
    await requireStaff();
    checkId(id);
    if (!INCOMPLETE_STATUSES.includes(status)) throw new InputError("Unknown status");
    await connectToDatabase();
    await IncompleteOrder.updateOne({ _id: id }, { $set: { status } });
    revalidatePath("/orders/incomplete");
  }, status === "contacted" ? "Marked as contacted" : status === "dismissed" ? "Dismissed" : "Updated");
}

export async function saveIncompleteNote(id: string, staffNote: string) {
  return runAction(async () => {
    await requireStaff();
    checkId(id);
    await connectToDatabase();
    await IncompleteOrder.updateOne({ _id: id }, { $set: { staffNote: staffNote.trim().slice(0, 500) } });
    revalidatePath("/orders/incomplete");
  }, "Note saved");
}

export async function deleteIncomplete(id: string) {
  return runAction(async () => {
    await requireStaff({ adminOnly: true });
    checkId(id);
    await connectToDatabase();
    await IncompleteOrder.deleteOne({ _id: id });
    revalidatePath("/orders/incomplete");
  }, "Deleted");
}
