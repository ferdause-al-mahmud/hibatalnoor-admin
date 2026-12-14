import type { Metadata } from "next";
import { ReceiptText } from "lucide-react";
import { StockChange } from "@/components/stock/StockChange";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ClickableRow } from "@/components/ui/ClickableRow";
import { EmptyState, PageHeader, Pagination, withParams } from "@/components/ui/Page";
import { LinkTabs } from "@/components/ui/Tabs";
import { Table, Td, Th } from "@/components/ui/Table";
import { requireStaffPage } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db";
import { formatDate, formatTaka } from "@/lib/format";
import { receiptCode, StockReceipt } from "@/lib/models/StockReceipt";
import { stockEntryLabels } from "@/lib/stock-entry";
import { STOCK_ENTRY_TYPES } from "@/lib/store-definitions";

export const metadata: Metadata = { title: "Stock receipts" };

const PAGE_SIZE = 40;

export default async function StockReceiptsPage({ searchParams }: PageProps<"/products/stock/receipts">) {
  await requireStaffPage();
  const params = Object.fromEntries(
    Object.entries(await searchParams).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]),
  ) as Record<string, string | undefined>;
  const type = STOCK_ENTRY_TYPES.find((value) => value === params.type);
  const page = Math.max(1, Number(params.page) || 1);
  const filter = type ? { type } : {};

  await connectToDatabase();
  const [receipts, total] = await Promise.all([
    StockReceipt.find(filter)
      .sort({ receiptNo: -1 })
      .skip((page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
    StockReceipt.countDocuments(filter),
  ]);
  const href = (overrides: Record<string, string | number | undefined>) => withParams("/products/stock/receipts", params, overrides);

  return (
    <>
      <PageHeader
        actions={
          <>
            <ButtonLink href="/products/stock/history" variant="secondary">
              Stock history
            </ButtonLink>
            <ButtonLink href="/products/stock/new">Stock entry</ButtonLink>
          </>
        }
        back={{ href: "/products/stock", label: "Stock" }}
        description="Every stock entry: stock received, removed and counted. Open one to see or print it."
        title="Stock receipts"
      />

      <Card>
        <div className="border-b border-line px-5 pt-1">
          <LinkTabs
            active={type ?? "all"}
            tabs={[
              { value: "all", label: "All", href: href({ type: undefined, page: undefined }) },
              ...STOCK_ENTRY_TYPES.map((value) => ({ value, label: stockEntryLabels[value].title, href: href({ type: value, page: undefined }) })),
            ]}
          />
        </div>
        {receipts.length === 0 ? (
          <EmptyState
            action={<ButtonLink href="/products/stock/new">Make a stock entry</ButtonLink>}
            description="Stock received, removed or counted is saved here as a numbered receipt."
            icon={<ReceiptText />}
            title="No receipts yet"
          />
        ) : (
          <Table className="min-w-[760px]">
            <thead>
              <tr>
                <Th>Receipt</Th>
                <Th>Date</Th>
                <Th>Type</Th>
                <Th>Details</Th>
                <Th className="text-right">Units</Th>
                <Th className="text-right">Cost</Th>
                <Th>By</Th>
              </tr>
            </thead>
            <tbody>
              {receipts.map((receipt) => (
                <ClickableRow href={`/products/stock/receipts/${receipt.receiptNo}`} key={receipt.receiptNo}>
                  <Td className="font-semibold text-brand-primary">{receiptCode(receipt.receiptNo)}</Td>
                  <Td className="whitespace-nowrap text-xs text-muted">{formatDate(receipt.date)}</Td>
                  <Td>
                    <Badge tone={receipt.type === "stock-in" ? "good" : receipt.type === "stock-out" ? "bad" : "info"}>
                      {stockEntryLabels[receipt.type].title}
                    </Badge>
                  </Td>
                  <Td className="max-w-xs text-xs text-muted">
                    <span className="block truncate">
                      {[receipt.supplier, receipt.reference && `Ref ${receipt.reference}`, receipt.reason, receipt.note].filter(Boolean).join(" · ") || "—"}
                    </span>
                    <span className="block truncate">
                      {receipt.lines.length} line{receipt.lines.length === 1 ? "" : "s"}: {[...new Set(receipt.lines.map((line) => line.productName))].join(", ")}
                    </span>
                  </Td>
                  <Td className="text-right">
                    <StockChange value={receipt.units} />
                  </Td>
                  <Td className="text-right tabular-nums">{receipt.totalCost ? formatTaka(receipt.totalCost) : "—"}</Td>
                  <Td className="text-xs text-muted">{receipt.createdBy}</Td>
                </ClickableRow>
              ))}
            </tbody>
          </Table>
        )}
        <Pagination hrefFor={(next) => href({ page: next })} page={page} pageSize={PAGE_SIZE} total={total} totalPages={Math.ceil(total / PAGE_SIZE)} />
      </Card>
    </>
  );
}
