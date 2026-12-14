import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PrintButton } from "../invoice/PrintButton";
import { ShippingSticker, toStickerOrder } from "@/components/orders/ShippingSticker";
import { requireStaffPage } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db";
import { Order } from "@/lib/models/Order";
import { STORE_SETTINGS_ID, StoreSettings } from "@/lib/models/StoreSettings";

export async function generateMetadata({ params }: PageProps<"/orders/[orderID]/sticker">): Promise<Metadata> {
  return { title: `Sticker #${(await params).orderID}` };
}

export default async function StickerPage({ params }: PageProps<"/orders/[orderID]/sticker">) {
  await requireStaffPage();
  const orderID = Number((await params).orderID);
  if (!Number.isInteger(orderID)) notFound();

  await connectToDatabase();
  const [order, settings] = await Promise.all([Order.findOne({ orderID }).lean(), StoreSettings.findById(STORE_SETTINGS_ID).lean()]);
  if (!order) notFound();

  return (
    <main className="mx-auto w-fit bg-white p-8 print:p-0">
      <style>{"@page { size: 4in 3in; margin: 0; }"}</style>
      <div className="mb-6 flex justify-end print:hidden">
        <PrintButton />
      </div>
      <ShippingSticker
        order={toStickerOrder(order)}
        store={{ name: settings?.storeName || "Hibatalnoor", phone: settings?.supportPhone ?? "", address: settings?.address ?? "" }}
      />
    </main>
  );
}
