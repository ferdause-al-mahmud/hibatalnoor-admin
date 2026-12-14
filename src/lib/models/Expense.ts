import "server-only";
import { model, models, Schema, type InferSchemaType } from "mongoose";

// Admin-only. Money spent running the shop (ads, salaries, packaging, rent…). Reports subtract it
// from gross profit to show net profit.
export const EXPENSE_CATEGORIES = [
  "Marketing & ads",
  "Salary",
  "Packaging",
  "Courier & delivery",
  "Rent & utilities",
  "Product sourcing",
  "Photography",
  "Software & subscriptions",
  "Office",
  "Other",
] as const;

export const EXPENSE_METHODS = ["Cash", "bKash", "Nagad", "Bank", "Card"] as const;

const expenseSchema = new Schema(
  {
    date: { type: Date, required: true, index: true },
    category: { type: String, required: true, trim: true, index: true },
    amount: { type: Number, required: true, min: 0 },
    // Who was paid, e.g. "Meta Ads" or a staff member's name.
    paidTo: { type: String, trim: true, default: "" },
    method: { type: String, trim: true, default: "Cash" },
    note: { type: String, trim: true, default: "" },
    // Staff member who entered it.
    createdBy: { type: String, default: "" },
  },
  { timestamps: true },
);

export type ExpenseDocument = InferSchemaType<typeof expenseSchema>;

const createExpenseModel = () => model("Expense", expenseSchema);

export const Expense = (models.Expense as ReturnType<typeof createExpenseModel> | undefined) ?? createExpenseModel();
