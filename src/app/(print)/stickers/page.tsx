import type { Metadata } from "next";
import { PrintButton } from "../orders/[orderID]/invoice/PrintButton";
import { ShippingSticker, toStickerOrder } from "@/components/orders/ShippingSticker";
import { requireStaffPage } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db";
import { Order } from "@/lib/models/Order";
import { STORE_SETTINGS_ID, StoreSettings } from "@/lib/models/StoreSettings";
import { ORDER_STATUSES, type OrderStatus } from "@/lib/store-definitions";

export const metadata: Metadata = { title: "Print stickers" };

const MAX_STICKERS = 200;

/**
 * Bulk parcel stickers, one per page: /stickers?status=confirmed (all confirmed orders) or
 * /stickers?ids=10001,10002.
 */
export default async function StickersPage({ searchParams }: PageProps<"/stickers">) {
  await requireStaffPage();
  const params = await searchParams;
  const ids = String(params.ids ?? "")
    .split(",")
    .map((id) => Number(id.trim()))
    .filter((id) => Number.isInteger(id) && id > 0);
  const status = ORDER_STATUSES.find((value) => value === params.status) as OrderStatus | undefined;

  await connectToDatabase();
  const [orders, settings] = await Promise.all([
    ids.length || status
      ? Order.find(ids.length ? { orderID: { $in: ids } } : { status }).sort({ orderID: 1 }).limit(MAX_STICKERS).lean()
      : Promise.resolve([]),
    StoreSettings.findById(STORE_SETTINGS_ID).lean(),
  ]);
  const store = { name: settings?.storeName || "Hibatalnoor", phone: settings?.supportPhone ?? "", address: settings?.address ?? "" };

  return (
    <main className="mx-auto w-fit bg-white p-8 print:p-0">
      <style>{"@page { size: 4in 3in; margin: 0; } @media print { article { break-after: page; } }"}</style>
      <div className="mb-6 flex items-center justify-between gap-6 print:hidden">
        <p className="text-sm text-muted">
          {orders.length
            ? `${orders.length} sticker${orders.length === 1 ? "" : "s"}${status ? ` for ${status} orders` : ""}`
            : "No orders: open from Orders → “Print stickers”, or add ?status=confirmed to the address."}
        </p>
        {orders.length > 0 && <PrintButton />}
      </div>
      <div className="grid gap-4 print:gap-0">
        {orders.map((order) => (
          <ShippingSticker key={order.orderID} order={toStickerOrder(order)} store={store} />
        ))}
      </div>
    </main>
  );
}
