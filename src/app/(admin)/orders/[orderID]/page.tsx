import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Mail, MapPin, Phone, Printer, Repeat, StickyNote, Tag, UserRound } from "lucide-react";
import { BkashPanel } from "@/components/orders/BkashPanel";
import { CourierBooking } from "@/components/orders/CourierBooking";
import { CustomerRecordButton } from "@/components/orders/CustomerRecord";
import { DeleteOrderButton } from "@/components/orders/DeleteOrderButton";
import { AdvancePanel, EditCustomerButton, NotePanel, PaymentPanel, StatusPanel } from "@/components/orders/OrderPanels";
import { OrderStatusBadge, PaymentBadge, PaymentMethodBadge, orderStatusMeta } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/Page";
import { StockChange } from "@/components/stock/StockChange";
import { requireStaffPage } from "@/lib/auth/session";
import { courierConfigured, courierOutcome } from "@/lib/couriers";
import { connectToDatabase } from "@/lib/db";
import { formatDate, formatTaka } from "@/lib/format";
import { Order } from "@/lib/models/Order";
import { StockMovement } from "@/lib/models/StockMovement";
import { stockReasonLabels } from "@/lib/store-definitions";

export async function generateMetadata({ params }: PageProps<"/orders/[orderID]">): Promise<Metadata> {
  return { title: `Order #${(await params).orderID}` };
}

export default async function OrderPage({ params }: PageProps<"/orders/[orderID]">) {
  const user = await requireStaffPage();
  const orderID = Number((await params).orderID);
  if (!Number.isInteger(orderID)) notFound();

  await connectToDatabase();
  const order = await Order.findOne({ orderID }).lean();
  if (!order) notFound();

  const [previousOrders, exchanges, movements] = await Promise.all([
    Order.countDocuments({ "customer.phone": order.customer.phone, orderID: { $ne: orderID } }),
    Order.find({ exchangeOf: orderID }, { orderID: 1, status: 1, items: 1, exchangeReturns: 1, createdAt: 1 }).sort({ createdAt: 1 }).lean(),
    StockMovement.find({ orderID }).sort({ createdAt: 1, _id: 1 }).lean(),
  ]);
  const units = order.items.reduce((sum, item) => sum + item.quantity, 0);
  const advancePaid = order.advancePaid ?? 0;
  const exchangeCredit = order.exchangeCredit ?? 0;
  const dueOnDelivery = order.paymentStatus === "paid" ? 0 : Math.max(0, order.total - advancePaid);
  const describe = (lines: { name: string; variantLabel?: string | null; quantity: number }[]) =>
    lines.map((line) => `${line.name}${line.variantLabel ? ` (${line.variantLabel})` : ""} × ${line.quantity}`).join(", ");
  const isExchange = Boolean(order.exchangeOf && order.exchangeReturns?.length);
  const history = [...(order.statusHistory ?? [])].reverse();

  return (
    <>
      <PageHeader
        actions={
          <>
            {order.status === "delivered" && (
              <ButtonLink href={`/orders/${orderID}/exchange`} variant="secondary">
                <Repeat /> Create exchange
              </ButtonLink>
            )}
            {user.role === "admin" && (
              <DeleteOrderButton canRestock={!order.restockedAt && order.status !== "delivered"} orderID={orderID} />
            )}
            <ButtonLink href={`/orders/${orderID}/invoice`} target="_blank" variant="secondary">
              <Printer /> Invoice
            </ButtonLink>
            <ButtonLink href={`/orders/${orderID}/sticker`} target="_blank" variant="secondary">
              <Tag /> Sticker
            </ButtonLink>
          </>
        }
        back={{ href: "/orders", label: "Orders" }}
        description={
          isExchange
            ? `Exchange for order #${order.exchangeOf} · created by ${order.createdBy ?? "staff"} ${formatDate(order.createdAt, true)}`
            : order.source === "admin"
            ? `Entered by ${order.createdBy ?? "staff"} ${formatDate(order.createdAt, true)}${order.channel ? ` · via ${order.channel}` : ""}`
            : `Placed ${formatDate(order.createdAt, true)} · ${order.user ? "signed-in customer" : "guest checkout"}`
        }
        title={
          <span className="flex flex-wrap items-center gap-3">
            Order #{orderID} <OrderStatusBadge status={order.status} /> <PaymentBadge status={order.paymentStatus} />
            <PaymentMethodBadge method={order.paymentOption} />
          </span>
        }
      />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid min-w-0 gap-6">
          {isExchange && (
            <Card className="border-brand-secondary/60">
              <CardHeader
                description={
                  order.exchangeReturnedAt
                    ? order.exchangeReturnResellable
                      ? `Collected ${formatDate(order.exchangeReturnedAt, true)} and put back into stock.`
                      : `Collected ${formatDate(order.exchangeReturnedAt, true)}. Not resellable, so not added to stock.`
                    : "The courier collects these when delivering. They go back into stock when this exchange is marked delivered."
                }
                title={`Exchange for order #${order.exchangeOf}`}
              />
              <CardBody className="grid gap-2 text-sm">
                <p>
                  <span className="font-semibold">Collect from customer:</span> {describe(order.exchangeReturns ?? [])}
                </p>
                <Link className="w-fit text-xs font-semibold text-brand-primary hover:underline" href={`/orders/${order.exchangeOf}`}>
                  View order #{order.exchangeOf}
                </Link>
              </CardBody>
            </Card>
          )}
          {exchanges.length > 0 && (
            <Card>
              <CardHeader description="Items from this order swapped later." title="Exchanges" />
              <ul className="divide-y divide-line">
                {exchanges.map((exchange) => (
                  <li className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm" key={exchange.orderID}>
                    <span className="min-w-0">
                      <Link className="font-semibold text-brand-primary hover:underline" href={`/orders/${exchange.orderID}`}>
                        #{exchange.orderID}
                      </Link>{" "}
                      <span className="text-muted">
                        {describe(exchange.exchangeReturns ?? [])} → {describe(exchange.items)}
                      </span>
                    </span>
                    <OrderStatusBadge status={exchange.status} />
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card>
            <CardHeader description={`${units} unit${units === 1 ? "" : "s"}`} title="Items" />
            <ul className="divide-y divide-line">
              {order.items.map((item, index) => (
                <li className="flex items-center gap-4 px-5 py-3" key={`${item.productId}-${item.variantId ?? index}`}>
                  <span className="relative size-14 shrink-0 overflow-hidden rounded-lg border border-line bg-surface-muted">
                    {item.image && <Image alt="" className="object-cover" fill sizes="56px" src={item.image} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link className="font-semibold text-brand-ink hover:text-brand-primary" href={`/products/${encodeURIComponent(item.productId)}`}>
                      {item.name}
                    </Link>
                    <p className="text-xs text-muted">
                      {[item.variantLabel || (item.selectedSize && `Size ${item.selectedSize}`), item.sku || item.productId].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                  <span className="text-sm tabular-nums text-muted">
                    {formatTaka(item.price)} × {item.quantity}
                  </span>
                  <span className="w-24 text-right font-semibold tabular-nums">{formatTaka(item.price * item.quantity)}</span>
                </li>
              ))}
            </ul>
            <dl className="grid gap-2 border-t border-line px-5 py-4 text-sm">
              <div className="flex justify-between text-muted">
                <dt>Subtotal</dt>
                <dd className="tabular-nums text-brand-ink">{formatTaka(order.subtotal)}</dd>
              </div>
              {order.couponDiscount > 0 && (
                <div className="flex justify-between text-muted">
                  <dt>Coupon {order.couponCode}</dt>
                  <dd className="tabular-nums text-good">−{formatTaka(order.couponDiscount)}</dd>
                </div>
              )}
              {(order.discount ?? 0) > 0 && (
                <div className="flex justify-between text-muted">
                  <dt>Discount</dt>
                  <dd className="tabular-nums text-good">−{formatTaka(order.discount ?? 0)}</dd>
                </div>
              )}
              {exchangeCredit > 0 && (
                <div className="flex justify-between text-muted">
                  <dt>Credit for returned items</dt>
                  <dd className="tabular-nums text-good">−{formatTaka(exchangeCredit)}</dd>
                </div>
              )}
              <div className="flex justify-between text-muted">
                <dt>Delivery · {order.shippingLabel ?? order.shippingOption}</dt>
                <dd className="tabular-nums text-brand-ink">{order.shippingCost ? formatTaka(order.shippingCost) : "Free"}</dd>
              </div>
              <div className="flex justify-between border-t border-line pt-2 text-base font-bold text-brand-ink">
                <dt>Total</dt>
                <dd className="tabular-nums">{formatTaka(order.total)}</dd>
              </div>
              {advancePaid > 0 && advancePaid < order.total && (
                <div className="flex justify-between text-muted">
                  <dt>Advance received</dt>
                  <dd className="tabular-nums text-good">−{formatTaka(advancePaid)}</dd>
                </div>
              )}
              <div className="flex justify-between text-muted">
                <dt>{order.status === "delivered" ? "Collected on delivery" : "Courier collects"}</dt>
                <dd className="font-semibold tabular-nums text-brand-ink">
                  {order.paymentStatus === "paid" && advancePaid >= order.total
                    ? "Nothing (paid in advance)"
                    : formatTaka(Math.max(0, order.total - advancePaid))}
                </dd>
              </div>
            </dl>
          </Card>

          {movements.length > 0 && (
            <Card>
              <CardHeader
                actions={
                  <Link className="text-xs font-semibold text-brand-primary hover:underline" href={`/products/stock/history?order=${orderID}`}>
                    Stock history
                  </Link>
                }
                description="Every stock change this order made."
                title="Stock"
              />
              <ul className="divide-y divide-line">
                {movements.map((movement) => (
                  <li className="flex items-start justify-between gap-4 px-5 py-2.5 text-sm" key={String(movement._id)}>
                    <span className="min-w-0">
                      <span className="font-semibold text-brand-ink">
                        {movement.productName}
                        {movement.variantLabel && ` (${movement.variantLabel})`}
                      </span>
                      <span className="block text-xs text-muted">
                        {stockReasonLabels[movement.reason]} · {formatDate(movement.createdAt, true)}
                        {movement.by && ` · ${movement.by}`}
                        {movement.note && ` · ${movement.note}`}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <StockChange value={movement.change} />
                      {movement.stockAfter !== undefined && movement.stockAfter !== null && (
                        <span className="block text-xs text-muted">{movement.stockAfter} left</span>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card>
            <CardHeader title="Timeline" />
            <CardBody>
              <ol className="relative grid gap-5 border-l border-line pl-5">
                {history.map((entry, index) => (
                  <li className="relative" key={index}>
                    <span
                      aria-hidden="true"
                      className={`absolute -left-[26px] top-1 size-3 rounded-full border-2 border-surface ${index === 0 ? "bg-brand-primary" : "bg-line-strong"}`}
                    />
                    <p className="text-sm font-semibold text-brand-ink">{orderStatusMeta[entry.status].label}</p>
                    <p className="text-xs text-muted">
                      {formatDate(entry.at ?? order.createdAt, true)}
                      {entry.by && ` · ${entry.by}`}
                    </p>
                    {entry.note && <p className="mt-1 text-sm text-brand-ink/80">{entry.note}</p>}
                  </li>
                ))}
                {history.length === 0 && (
                  <li className="text-sm text-muted">Placed {formatDate(order.createdAt, true)}</li>
                )}
              </ol>
            </CardBody>
          </Card>
        </div>

        <aside className="grid gap-6">
          <StatusPanel
            exchangeReturns={isExchange && !order.exchangeReturnedAt ? describe(order.exchangeReturns ?? []) : null}
            orderID={orderID}
            restocked={Boolean(order.restockedAt)}
            status={order.status}
          />

          {order.paymentOption === "bkash" && order.bkash?.trxId && (
            <BkashPanel
              bkash={{
                sender: order.bkash.sender ?? "",
                trxId: order.bkash.trxId,
                amount: order.bkash.amount ?? order.total,
                receiver: order.bkash.receiver ?? "",
                verifiedAt: order.bkash.verifiedAt?.toISOString() ?? null,
                verifiedBy: order.bkash.verifiedBy ?? null,
                rejectedAt: order.bkash.rejectedAt?.toISOString() ?? null,
                rejectedReason: order.bkash.rejectedReason ?? null,
              }}
              orderID={orderID}
              paid={order.paymentStatus === "paid"}
            />
          )}

          <Card>
            <CardHeader
              actions={
                <EditCustomerButton
                  customer={{
                    name: order.customer.name,
                    phone: order.customer.phone,
                    email: order.customer.email ?? "",
                    address: order.customer.address,
                  }}
                  orderID={orderID}
                />
              }
              title="Customer"
            />
            <CardBody className="grid gap-3 text-sm">
              <p className="flex items-center gap-2.5 font-semibold">
                <UserRound className="size-4 text-muted" /> {order.customer.name}
              </p>
              <a className="flex items-center gap-2.5 text-brand-primary hover:underline" href={`tel:${order.customer.phone}`}>
                <Phone className="size-4 text-muted" /> {order.customer.phone}
              </a>
              {order.customer.email && (
                <a className="flex items-center gap-2.5 break-all text-brand-primary hover:underline" href={`mailto:${order.customer.email}`}>
                  <Mail className="size-4 shrink-0 text-muted" /> {order.customer.email}
                </a>
              )}
              <p className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 size-4 shrink-0 text-muted" /> <span className="whitespace-pre-line">{order.customer.address}</span>
              </p>
              {order.customer.notes && (
                <p className="flex items-start gap-2.5 rounded-lg bg-brand-secondary/10 p-2.5 text-[13px]">
                  <StickyNote className="mt-0.5 size-4 shrink-0 text-[#8a6a1f]" /> {order.customer.notes}
                </p>
              )}
              <p className="text-xs text-muted">
                {previousOrders ? (
                  <Link className="hover:text-brand-primary hover:underline" href={`/orders?q=${order.customer.phone}`}>
                    {previousOrders} other order{previousOrders === 1 ? "" : "s"} from this number
                  </Link>
                ) : (
                  "First order from this number"
                )}
              </p>
              <CustomerRecordButton phone={order.customer.phone} />
              <PaymentPanel orderID={orderID} paymentStatus={order.paymentStatus} />
              {!["delivered", "cancelled", "returned"].includes(order.status) && order.paymentStatus !== "refunded" && (
                <AdvancePanel advance={advancePaid} orderID={orderID} total={order.total} />
              )}
            </CardBody>
          </Card>

          <CourierBooking
            address={order.customer.address}
            bookable={!["delivered", "cancelled", "returned"].includes(order.status)}
            codAmount={dueOnDelivery}
            configured={{ pathao: courierConfigured("pathao"), steadfast: courierConfigured("steadfast") }}
            courier={{
              name: order.courier?.name ?? "",
              provider: order.courier?.provider ?? null,
              trackingNumber: order.courier?.trackingNumber ?? "",
              trackingUrl: order.courier?.trackingUrl ?? "",
              bookedAt: order.courier?.bookedAt?.toISOString() ?? null,
              deliveryFee: order.courier?.deliveryFee ?? null,
              status: order.courier?.status ?? "",
              statusCheckedAt: order.courier?.statusCheckedAt?.toISOString() ?? null,
            }}
            customerNote={[isExchange ? `Exchange: collect ${describe(order.exchangeReturns ?? [])}` : "", order.customer.notes ?? ""]
              .filter(Boolean)
              .join(". ")}
            orderID={orderID}
            outcome={order.courier?.status && !["delivered", "returned"].includes(order.status) ? courierOutcome(order.courier.status) : null}
          />
          <NotePanel note={order.adminNote ?? ""} orderID={orderID} />
        </aside>
      </div>
    </>
  );
}
