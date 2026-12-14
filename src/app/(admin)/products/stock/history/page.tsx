import type { Metadata } from "next";
import Link from "next/link";
import { History } from "lucide-react";
import { StockChange } from "@/components/stock/StockChange";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ParamSelect, SearchBox } from "@/components/ui/client";
import { EmptyState, PageHeader, Pagination, withParams } from "@/components/ui/Page";
import { LinkTabs } from "@/components/ui/Tabs";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { requireStaffPage } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db";
import { formatDate } from "@/lib/format";
import { StockMovement } from "@/lib/models/StockMovement";
import { receiptCode } from "@/lib/models/StockReceipt";
import { STOCK_REASONS, stockReasonLabels, type StockReason } from "@/lib/store-definitions";

export const metadata: Metadata = { title: "Stock history" };

const PAGE_SIZE = 50;

const VIEWS: Record<string, { label: string; reasons: StockReason[] | null }> = {
  all: { label: "All", reasons: null },
  orders: { label: "Orders", reasons: ["order", "exchange-out", "cancelled", "returned", "reopened", "order-deleted", "exchange-in"] },
  manual: { label: "Stock entries", reasons: ["stock-in", "stock-out", "count", "initial", "product-edit"] },
};

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export default async function StockHistoryPage({ searchParams }: PageProps<"/products/stock/history">) {
  await requireStaffPage();
  const params = Object.fromEntries(
    Object.entries(await searchParams).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]),
  ) as Record<string, string | undefined>;
  const view = params.view && params.view in VIEWS ? params.view : "all";
  const reason = STOCK_REASONS.find((value) => value === params.reason);
  const page = Math.max(1, Number(params.page) || 1);
  const q = params.q?.trim();
  const orderID = Number(params.order) || null;
  const product = params.product?.trim() || null;

  const filter: Record<string, unknown> = {};
  const reasons = reason ? [reason] : VIEWS[view].reasons;
  if (reasons) filter.reason = { $in: reasons };
  if (orderID) filter.orderID = orderID;
  if (product) filter.productId = product;
  if (q) {
    const pattern = new RegExp(escapeRegex(q), "i");
    const number = Number(q.replace(/^(SR-|#)/i, ""));
    filter.$or = [
      { productName: pattern },
      { productId: pattern },
      { sku: pattern },
      { variantLabel: pattern },
      { by: pattern },
      ...(Number.isInteger(number) && number > 0 ? [{ orderID: number }, { receiptNo: number }] : []),
    ];
  }

  await connectToDatabase();
  const [movements, total] = await Promise.all([
    StockMovement.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
    StockMovement.countDocuments(filter),
  ]);
  const href = (overrides: Record<string, string | number | undefined>) => withParams("/products/stock/history", params, overrides);

  return (
    <>
      <PageHeader
        actions={
          <>
            <ButtonLink href="/products/stock/receipts" variant="secondary">
              Receipts
            </ButtonLink>
            <ButtonLink href="/products/stock/new">Stock entry</ButtonLink>
          </>
        }
        back={{ href: "/products/stock", label: "Stock" }}
        description="Every change to stock: orders, cancellations, returns, exchanges and stock entries, with who did it and when."
        title="Stock history"
      />

      <Card>
        <div className="border-b border-line px-5 pt-1">
          <LinkTabs
            active={view}
            tabs={Object.entries(VIEWS).map(([value, { label }]) => ({
              value,
              label,
              href: href({ view: value === "all" ? undefined : value, reason: undefined, page: undefined }),
            }))}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 px-5 py-3">
          <SearchBox placeholder="Product, SKU, order no., SR-no. or staff" />
          <ParamSelect
            label="What happened"
            options={[
              { value: "", label: "Anything" },
              ...(VIEWS[view].reasons ?? STOCK_REASONS).map((value) => ({ value, label: stockReasonLabels[value] })),
            ]}
            param="reason"
          />
          {(orderID || product) && (
            <Link className="text-xs font-semibold text-brand-primary hover:underline" href={href({ order: undefined, product: undefined, page: undefined })}>
              {orderID ? `Order #${orderID}` : product} · show all
            </Link>
          )}
        </div>

        {movements.length === 0 ? (
          <EmptyState
            description="Stock changes appear here from now on: orders, returns, exchanges and stock entries."
            icon={<History />}
            title="Nothing recorded yet"
          />
        ) : (
          <Table className="min-w-[860px]">
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Product</Th>
                <Th>What happened</Th>
                <Th className="text-right">Change</Th>
                <Th className="text-right">Stock after</Th>
                <Th>By</Th>
              </tr>
            </thead>
            <tbody>
              {movements.map((movement) => (
                <Tr key={String(movement._id)}>
                  <Td className="whitespace-nowrap text-xs text-muted">{formatDate(movement.createdAt, true)}</Td>
                  <Td>
                    <Link className="font-semibold hover:text-brand-primary" href={href({ product: movement.productId, page: undefined })}>
                      {movement.productName}
                    </Link>
                    <span className="block text-xs text-muted">
                      {[movement.variantLabel, movement.sku || movement.productId].filter(Boolean).join(" · ")}
                    </span>
                  </Td>
                  <Td>
                    <span className="block font-medium">
                      {stockReasonLabels[movement.reason]}
                      {movement.orderID && (
                        <>
                          {" "}
                          <Link className="text-brand-primary hover:underline" href={`/orders/${movement.orderID}`}>
                            #{movement.orderID}
                          </Link>
                        </>
                      )}
                      {movement.receiptNo && (
                        <>
                          {" "}
                          <Link className="text-brand-primary hover:underline" href={`/products/stock/receipts/${movement.receiptNo}`}>
                            {receiptCode(movement.receiptNo)}
                          </Link>
                        </>
                      )}
                    </span>
                    {movement.note && <span className="block max-w-xs text-xs text-muted">{movement.note}</span>}
                  </Td>
                  <Td className="text-right">
                    <StockChange value={movement.change} />
                  </Td>
                  <Td className="text-right tabular-nums">{movement.stockAfter ?? "—"}</Td>
                  <Td className="text-xs text-muted">{movement.by ?? "—"}</Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
        <Pagination hrefFor={(next) => href({ page: next })} page={page} pageSize={PAGE_SIZE} total={total} totalPages={Math.ceil(total / PAGE_SIZE)} />
      </Card>
    </>
  );
}
