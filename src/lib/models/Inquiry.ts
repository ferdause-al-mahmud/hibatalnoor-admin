import "server-only";
import { model, models, Schema, type InferSchemaType } from "mongoose";
import { INQUIRY_STATUSES, INQUIRY_TYPES } from "@/lib/store-definitions";

// Identical in customer/lib/models/Inquiry.ts — change both together.
//
// A message from one of the storefront's forms: "Partner with us" (investment / profit-sharing),
// "Contact us" or wholesale. Staff follow up from Inquiries in the admin.

const inquirySchema = new Schema(
  {
    type: { type: String, enum: INQUIRY_TYPES, required: true, index: true },
    // Newsletter sign-ups only give an email.
    name: { type: String, trim: true, maxlength: 100, default: "" },
    phone: { type: String, trim: true, default: "" },
    email: { type: String, trim: true, default: "" },
    // Partner inquiries: how much they'd like to invest, in taka.
    amount: { type: Number, min: 0, default: null },
    occupation: { type: String, trim: true, default: "" },
    city: { type: String, trim: true, default: "" },
    message: { type: String, trim: true, default: "", maxlength: 2000 },
    status: { type: String, enum: INQUIRY_STATUSES, default: "new", index: true },
    staffNote: { type: String, default: "" },
  },
  { timestamps: true },
);

export type InquiryDocument = InferSchemaType<typeof inquirySchema>;

const createInquiryModel = () => model("Inquiry", inquirySchema);

export const Inquiry =
  (models.Inquiry as ReturnType<typeof createInquiryModel> | undefined) ?? createInquiryModel();
