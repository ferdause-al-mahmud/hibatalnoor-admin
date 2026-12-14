import { formatTaka } from "@/lib/format";

export type StickerOrder = {
  orderID: number;
  name: string;
  phone: string;
  address: string;
  notes: string;
  shippingLabel: string;
  courier: string;
  trackingNumber: string;
  items: string[];
  /** Cash the courier collects; 0 when paid in advance. */
  collect: number;
  paidBy: string | null;
};

export type StickerStore = { name: string; phone: string; address: string };

/** A 4 × 3 inch parcel label: big order number, recipient, cash to collect, items. */
export function ShippingSticker({ order, store }: { order: StickerOrder; store: StickerStore }) {
  return (
    <article className="flex h-[3in] w-[4in] break-inside-avoid flex-col overflow-hidden rounded-md border-2 border-black bg-white p-3 text-[11px] leading-tight text-black print:rounded-none">
      <header className="flex items-start justify-between gap-2 border-b border-black pb-1.5">
        <div className="min-w-0">
          <p className="truncate text-[13px] font-extrabold uppercase tracking-wide">{store.name}</p>
          <p className="truncate text-[9px]">{[store.phone, store.address].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[9px] uppercase">Order</p>
          <p className="font-mono text-[20px] font-black leading-none">#{order.orderID}</p>
        </div>
      </header>

      <section className="mt-1.5 grid flex-1 grid-cols-[1fr_auto] gap-2">
        <div className="min-w-0">
          <p className="text-[9px] font-bold uppercase">Deliver to</p>
          <p className="truncate text-[14px] font-extrabold">{order.name}</p>
          <p className="font-mono text-[13px] font-bold">{order.phone}</p>
          <p className="mt-0.5 line-clamp-3 text-[11px]">{order.address}</p>
          {order.notes && <p className="mt-0.5 line-clamp-1 text-[9px] italic">Note: {order.notes}</p>}
        </div>
        <div className="flex w-[1.25in] flex-col items-center justify-center rounded border-2 border-black p-1 text-center">
          {order.collect > 0 ? (
            <>
              <p className="text-[9px] font-bold uppercase">Collect (COD)</p>
              <p className="text-[18px] font-black leading-tight">{formatTaka(order.collect)}</p>
            </>
          ) : (
            <>
              <p className="text-[13px] font-black uppercase">Paid</p>
              <p className="text-[9px]">{order.paidBy ? `by ${order.paidBy}` : "in advance"}</p>
              <p className="text-[9px] font-bold">Collect ৳0</p>
            </>
          )}
        </div>
      </section>

      <p className="mt-1 line-clamp-2 border-t border-dashed border-black pt-1 text-[9px]">
        <span className="font-bold">Items: </span>
        {order.items.join(", ")}
      </p>
      <footer className="mt-1 flex justify-between gap-2 text-[9px]">
        <span>{order.shippingLabel}</span>
        <span className="font-mono font-bold">{[order.courier, order.trackingNumber].filter(Boolean).join(" · ")}</span>
      </footer>
    </article>
  );
}

type StoredOrder = {
  orderID: number;
  customer: { name: string; phone: string; address: string; notes?: string | null };
  shippingLabel?: string | null;
  shippingOption: string;
  courier?: { name?: string | null; trackingNumber?: string | null } | null;
  items: { name: string; variantLabel?: string | null; quantity: number }[];
  total: number;
  advancePaid?: number | null;
  paymentStatus: string;
  paymentOption?: string | null;
};

export function toStickerOrder(order: StoredOrder): StickerOrder {
  const collect = order.paymentStatus === "paid" ? 0 : Math.max(0, order.total - (order.advancePaid ?? 0));
  return {
    orderID: order.orderID,
    name: order.customer.name,
    phone: order.customer.phone,
    address: order.customer.address,
    notes: order.customer.notes ?? "",
    shippingLabel: order.shippingLabel ?? order.shippingOption,
    courier: order.courier?.name ?? "",
    trackingNumber: order.courier?.trackingNumber ?? "",
    items: order.items.map((item) => `${item.name}${item.variantLabel ? ` (${item.variantLabel})` : ""} ×${item.quantity}`),
    collect,
    paidBy: collect === 0 ? (order.paymentOption === "bkash" ? "bKash" : null) : null,
  };
}
