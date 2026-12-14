import "server-only";
import { model, models, Schema, type InferSchemaType } from "mongoose";

// Identical in customer/lib/models/Outlet.ts — change both together.
//
// A physical shop listed on the storefront's Store locator page.
const outletSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true },
    city: { type: String, trim: true, default: "" },
    phone: { type: String, trim: true, default: "" },
    // e.g. "10 AM – 10 PM, Friday closed till 3 PM"
    hours: { type: String, trim: true, default: "" },
    // Google Maps link for "Get directions".
    mapUrl: { type: String, trim: true, default: "" },
    image: { type: String, default: "" },
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export type OutletDocument = InferSchemaType<typeof outletSchema>;

const createOutletModel = () => model("Outlet", outletSchema);

export const Outlet = (models.Outlet as ReturnType<typeof createOutletModel> | undefined) ?? createOutletModel();
