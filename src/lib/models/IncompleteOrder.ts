import "server-only";
import { model, models, Schema, type InferSchemaType } from "mongoose";

// Identical in customer/lib/models/IncompleteOrder.ts — change both together.
//
// A checkout that was started but not finished. The storefront saves it (keyed by phone) once the
// customer has typed a valid mobile number, so staff can call and recover the sale. Placing an order
// from the same phone marks it "converted".
export const INCOMPLETE_STATUSES = ["open", "contacted", "converted", "dismissed"] as const;
export type IncompleteStatus = (typeof INCOMPLETE_STATUSES)[number];

const lineSchema = new Schema(
  {
    productId: { type: String, required: true },
    variantId: { type: String },
    name: { type: String, required: true },
    variantLabel: { type: String },
    quantity: { type: Number, required: true, min: 1 },
    price: { type: Number, required: true, min: 0 },
    image: { type: String },
  },
  { _id: false },
);

const incompleteOrderSchema = new Schema(
  {
    phone: { type: String, required: true, index: true },
    name: { type: String, default: "" },
    email: { type: String, default: "" },
    address: { type: String, default: "" },
    notes: { type: String, default: "" },
    items: { type: [lineSchema], default: [] },
    subtotal: { type: Number, default: 0 },
    shippingOption: { type: String, default: "" },
    status: { type: String, enum: INCOMPLETE_STATUSES, default: "open", index: true },
    // Order number when the customer came back and ordered.
    orderID: { type: Number },
    // Staff note, e.g. "Called, will order tomorrow".
    staffNote: { type: String, default: "" },
    // Last time the customer touched the checkout.
    lastSeenAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true },
);

export type IncompleteOrderDocument = InferSchemaType<typeof incompleteOrderSchema>;

const createIncompleteOrderModel = () => model("IncompleteOrder", incompleteOrderSchema);

export const IncompleteOrder =
  (models.IncompleteOrder as ReturnType<typeof createIncompleteOrderModel> | undefined) ??
  createIncompleteOrderModel();
