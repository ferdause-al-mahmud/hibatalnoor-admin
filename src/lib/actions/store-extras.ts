"use server";

import { isValidObjectId } from "mongoose";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db";
import { Inquiry } from "@/lib/models/Inquiry";
import { Outlet } from "@/lib/models/Outlet";
import { revalidateStorefront } from "@/lib/revalidate";
import { INQUIRY_STATUSES, type InquiryStatus } from "@/lib/store-definitions";
import { InputError, runAction } from "./result";

// Inquiries (storefront forms) and outlets (store locator).

function checkId(id: string) {
  if (!isValidObjectId(id)) throw new InputError("This item no longer exists");
}

/* ---------- Inquiries ---------- */

export async function updateInquiry(id: string, input: { status: InquiryStatus; staffNote: string }) {
  return runAction(async () => {
    await requireStaff();
    checkId(id);
    if (!INQUIRY_STATUSES.includes(input.status)) throw new InputError("Unknown status");
    await connectToDatabase();
    await Inquiry.updateOne({ _id: id }, { $set: { status: input.status, staffNote: input.staffNote.trim().slice(0, 1000) } });
    revalidatePath("/inquiries");
  }, "Inquiry updated");
}

export async function deleteInquiry(id: string) {
  return runAction(async () => {
    await requireStaff({ adminOnly: true });
    checkId(id);
    await connectToDatabase();
    await Inquiry.deleteOne({ _id: id });
    revalidatePath("/inquiries");
  }, "Inquiry deleted");
}

/* ---------- Outlets ---------- */

export type OutletInput = {
  name: string;
  address: string;
  city: string;
  phone: string;
  hours: string;
  mapUrl: string;
  image: string | null;
  isActive: boolean;
};

async function refreshOutlets(userId: string) {
  revalidatePath("/outlets");
  // The store locator page reads outlets with the "settings" cache tag.
  await revalidateStorefront(["settings"], userId);
}

export async function saveOutlet(input: OutletInput, id: string | null) {
  return runAction(async () => {
    const user = await requireStaff({ adminOnly: true });
    const errors: Record<string, string> = {};
    if (!input.name.trim()) errors.name = "Enter the outlet name";
    if (!input.address.trim()) errors.address = "Enter the address";
    const mapUrl = input.mapUrl.trim();
    if (mapUrl && !/^https?:\/\//.test(mapUrl)) errors.mapUrl = "Paste the full Google Maps link (https://…)";
    if (Object.keys(errors).length) throw new InputError("Please fix the highlighted fields", errors);

    const fields = {
      name: input.name.trim(),
      address: input.address.trim(),
      city: input.city.trim(),
      phone: input.phone.trim(),
      hours: input.hours.trim(),
      mapUrl,
      image: input.image ?? "",
      isActive: input.isActive,
    };
    await connectToDatabase();
    if (id) {
      checkId(id);
      await Outlet.updateOne({ _id: id }, { $set: fields });
    } else {
      await Outlet.create({ ...fields, sortOrder: await Outlet.countDocuments() });
    }
    await refreshOutlets(user.id);
  }, id ? "Outlet saved" : "Outlet added");
}

export async function moveOutlet(id: string, by: -1 | 1) {
  return runAction(async () => {
    const user = await requireStaff({ adminOnly: true });
    checkId(id);
    await connectToDatabase();
    const outlets = await Outlet.find({}, { _id: 1 }).sort({ sortOrder: 1, createdAt: 1 }).lean();
    const index = outlets.findIndex((outlet) => String(outlet._id) === id);
    const target = index + by;
    if (index < 0 || target < 0 || target >= outlets.length) return;
    const order = outlets.map((outlet) => String(outlet._id));
    [order[index], order[target]] = [order[target], order[index]];
    await Outlet.bulkWrite(order.map((outletId, sortOrder) => ({ updateOne: { filter: { _id: outletId }, update: { $set: { sortOrder } } } })));
    await refreshOutlets(user.id);
  });
}

export async function deleteOutlet(id: string) {
  return runAction(async () => {
    const user = await requireStaff({ adminOnly: true });
    checkId(id);
    await connectToDatabase();
    await Outlet.deleteOne({ _id: id });
    await refreshOutlets(user.id);
  }, "Outlet deleted");
}
