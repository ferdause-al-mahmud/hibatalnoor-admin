import "server-only";
import { model, models, Schema, type InferSchemaType } from "mongoose";

import { ISSUE_STATUSES } from "@/lib/issue-meta";

// Admin-only. A problem a customer raised about an order (wrong size, damaged, wrong item, late,
// refund request…), tracked until it's resolved. Exchanges themselves are separate orders.

const historySchema = new Schema(
  {
    status: { type: String, enum: ISSUE_STATUSES, required: true },
    note: { type: String },
    by: { type: String },
    at: { type: Date, default: Date.now },
  },
  { _id: false },
);

const returnIssueSchema = new Schema(
  {
    orderID: { type: Number, required: true, index: true },
    customerName: { type: String, default: "" },
    phone: { type: String, default: "" },
    type: { type: String, required: true },
    description: { type: String, default: "" },
    status: { type: String, enum: ISSUE_STATUSES, default: "open", index: true },
    resolution: { type: String, default: "" },
    // Money given back, if any.
    refundAmount: { type: Number, min: 0, default: 0 },
    // Order number of the exchange created for it, if any.
    exchangeOrderID: { type: Number },
    history: { type: [historySchema], default: [] },
    createdBy: { type: String, default: "" },
    resolvedAt: { type: Date },
  },
  { timestamps: true },
);

export type ReturnIssueDocument = InferSchemaType<typeof returnIssueSchema>;

const createReturnIssueModel = () => model("ReturnIssue", returnIssueSchema);

export const ReturnIssue =
  (models.ReturnIssue as ReturnType<typeof createReturnIssueModel> | undefined) ?? createReturnIssueModel();
