"use server";

import { isValidObjectId } from "mongoose";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db";
import { Expense } from "@/lib/models/Expense";
import { InputError, runAction } from "./result";

export type ExpenseInput = {
  /** yyyy-mm-dd */
  date: string;
  category: string;
  amount: number;
  paidTo: string;
  method: string;
  note: string;
};

function refresh() {
  revalidatePath("/expenses");
  revalidatePath("/reports");
}

export async function saveExpense(input: ExpenseInput, id: string | null) {
  return runAction(async () => {
    const user = await requireStaff();
    const errors: Record<string, string> = {};
    const date = /^\d{4}-\d{2}-\d{2}$/.test(input.date) ? new Date(`${input.date}T12:00:00+06:00`) : null;
    if (!date || Number.isNaN(date.getTime())) errors.date = "Choose a date";
    if (!input.category.trim()) errors.category = "Choose a category";
    if (!Number.isFinite(input.amount) || input.amount <= 0) errors.amount = "Enter an amount over 0";
    if (Object.keys(errors).length) throw new InputError("Please fix the highlighted fields", errors);

    const fields = {
      date: date!,
      category: input.category.trim(),
      amount: Math.round(input.amount),
      paidTo: input.paidTo.trim(),
      method: input.method.trim() || "Cash",
      note: input.note.trim(),
    };
    await connectToDatabase();
    if (id) {
      if (!isValidObjectId(id)) throw new InputError("This expense no longer exists");
      await Expense.updateOne({ _id: id }, { $set: fields }, { runValidators: true });
    } else {
      await Expense.create({ ...fields, createdBy: user.name });
    }
    refresh();
  }, id ? "Expense updated" : "Expense added");
}

export async function deleteExpense(id: string) {
  return runAction(async () => {
    await requireStaff({ adminOnly: true });
    if (!isValidObjectId(id)) throw new InputError("This expense no longer exists");
    await connectToDatabase();
    await Expense.deleteOne({ _id: id });
    refresh();
  }, "Expense deleted");
}
