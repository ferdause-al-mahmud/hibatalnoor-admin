import type { Metadata } from "next";
import { ShoppingCart } from "lucide-react";
import { IncompleteRow, type IncompleteRowData } from "@/components/orders/IncompleteRow";
import { Card } from "@/components/ui/Card";
import { EmptyState, PageHeader, Pagination, withParams } from "@/components/ui/Page";
import { LinkTabs } from "@/components/ui/Tabs";
import { Table, Th } from "@/components/ui/Table";
import { SearchBox } from "@/components/ui/client";
import { requireStaffPage } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db";
import { formatTaka } from "@/lib/format";
import { INCOMPLETE_STATUSES, IncompleteOrder, type IncompleteStatus } from "@/lib/models/IncompleteOrder";

export const metadata: Metadata = { title: "Incomplete checkouts" };

const PAGE_SIZE = 30;
const TAB_LABELS: Record<IncompleteStatus, string> = {
  open: "Not contacted",
  contacted: "Contacted",
  converted: "Ordered",
  dismissed: "Dismissed",
};

export default async function IncompleteOrdersPage({ searchParams }: PageProps<"/orders/incomplete">) {
  const user = await requireStaffPage();
  const params = Object.fromEntries(
    Object.entries(await searchParams).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]),
  ) as Record<string, string | undefined>;
  const status = INCOMPLETE_STATUSES.find((value) => value === params.status) ?? "open";
  const page = Math.max(1, Number(params.page) || 1);
  const q = params.q?.trim();

  const filter: Record<string, unknown> = { status };
  if (q) {
    const digits = q.replace(/\D/g, "");
    filter.$or = [
      ...(digits.length >= 4 ? [{ phone: new RegExp(digits) }] : []),
      { name: new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") },
    ];
  }

  await connectToDatabase();
  const [drafts, total, counts, openValue] = await Promise.all([
    IncompleteOrder.find(filter).sort({ lastSeenAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean(),
    IncompleteOrder.countDocuments(filter),
    IncompleteOrder.aggregate<{ _id: IncompleteStatus; count: number }>([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    IncompleteOrder.aggregate<{ total: number }>([
      { $match: { status: { $in: ["open", "contacted"] } } },
      { $group: { _id: null, total: { $sum: "$subtotal" } } },
    ]),
  ]);
  const countOf = Object.fromEntries(counts.map(({ _id, count }) => [_id, count])) as Partial<Record<IncompleteStatus, number>>;
  const rows: IncompleteRowData[] = drafts.map((draft) => ({
    id: String(draft._id),
    phone: draft.phone,
    name: draft.name,
    address: draft.address,
    items: draft.items.map((item) => ({ name: item.name, variantLabel: item.variantLabel ?? "", quantity: item.quantity })),
    subtotal: draft.subtotal,
    status: draft.status,
    orderID: draft.orderID ?? null,
    staffNote: draft.staffNote,
    lastSeenAt: (draft.lastSeenAt ?? draft.updatedAt).toISOString(),
  }));
  const href = (overrides: Record<string, string | number | undefined>) => withParams("/orders/incomplete", params, overrides);

  return (
    <>
      <PageHeader
        back={{ href: "/orders", label: "Orders" }}
        description={`Customers who typed their phone number at checkout but didn't place the order. Call or WhatsApp them to recover the sale. ${formatTaka(openValue[0]?.total ?? 0)} waiting to be recovered.`}
        title="Incomplete checkouts"
      />
      <Card>
        <div className="border-b border-line px-5 pt-1">
          <LinkTabs
            active={status}
            tabs={INCOMPLETE_STATUSES.map((value) => ({
              value,
              label: TAB_LABELS[value],
              count: countOf[value] ?? 0,
              href: href({ status: value === "open" ? undefined : value, page: undefined }),
            }))}
          />
        </div>
        <div className="px-5 py-3">
          <SearchBox placeholder="Phone or name" />
        </div>
        {rows.length === 0 ? (
          <EmptyState
            description="When a customer starts checking out and leaves, they show up here."
            icon={<ShoppingCart />}
            title={q ? "No checkouts match" : "Nothing here"}
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Customer</Th>
                <Th>Cart</Th>
                <Th className="text-right">Value</Th>
                <Th>Last seen</Th>
                <Th>Status</Th>
                <Th>Note</Th>
                <Th className="w-0" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <IncompleteRow isAdmin={user.role === "admin"} key={row.id} row={row} />
              ))}
            </tbody>
          </Table>
        )}
        <Pagination hrefFor={(next) => href({ page: next })} page={page} pageSize={PAGE_SIZE} total={total} totalPages={Math.ceil(total / PAGE_SIZE)} />
      </Card>
    </>
  );
}
