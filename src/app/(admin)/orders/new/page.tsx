import type { Metadata } from "next";
import { isValidObjectId } from "mongoose";
import { ManualOrderForm, type ManualOrderPrefill } from "@/components/orders/ManualOrderForm";
import { PageHeader } from "@/components/ui/Page";
import { requireStaffPage } from "@/lib/auth/session";
import { getSettings } from "@/lib/data/settings";
import { connectToDatabase } from "@/lib/db";
import { IncompleteOrder } from "@/lib/models/IncompleteOrder";
import { getPickerProducts } from "@/lib/order-create";

export const metadata: Metadata = { title: "New order" };

/** Details of an incomplete checkout (?from=<id>), so staff can finish it for the customer. */
async function prefillFromIncomplete(id: string | undefined): Promise<ManualOrderPrefill | undefined> {
  if (!id || !isValidObjectId(id)) return undefined;
  const draft = await IncompleteOrder.findById(id).lean();
  if (!draft) return undefined;
  return {
    customer: { name: draft.name, phone: draft.phone, email: draft.email, address: draft.address, notes: draft.notes },
    lines: draft.items.map((item, index) => ({
      key: `incomplete-${index}`,
      productId: item.productId,
      variantId: item.variantId ?? null,
      quantity: item.quantity,
      price: item.price,
    })),
    shippingOption: draft.shippingOption,
    // Recovered by calling the customer.
    channel: "Phone",
  };
}

export default async function NewOrderPage({ searchParams }: PageProps<"/orders/new">) {
  await requireStaffPage();
  const { from } = await searchParams;
  await connectToDatabase();
  const [products, settings, prefill] = await Promise.all([
    getPickerProducts(),
    getSettings(),
    prefillFromIncomplete(typeof from === "string" ? from : undefined),
  ]);

  return (
    <>
      <PageHeader
        back={{ href: prefill ? "/orders/incomplete" : "/orders", label: prefill ? "Incomplete checkouts" : "Orders" }}
        description={
          prefill
            ? "Filled in from the customer's unfinished checkout. Check the details with them, then create the order."
            : "For orders taken by phone, Facebook, WhatsApp or in person. It gets a normal order number and appears with website orders."
        }
        title="New order"
      />
      <ManualOrderForm
        prefill={prefill}
        products={products}
        shippingOptions={settings.shippingOptions.filter((option) => option.isActive).map(({ value, label, cost }) => ({ value, label, cost }))}
      />
    </>
  );
}
