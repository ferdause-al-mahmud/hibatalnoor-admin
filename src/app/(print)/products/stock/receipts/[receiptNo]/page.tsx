import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PrintButton } from "@/app/(print)/orders/[orderID]/invoice/PrintButton";
import { requireStaffPage } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db";
import { formatDate, formatTaka } from "@/lib/format";
import { STORE_SETTINGS_ID, StoreSettings } from "@/lib/models/StoreSettings";
import { receiptCode, StockReceipt } from "@/lib/models/StockReceipt";
import { stockEntryLabels } from "@/lib/stock-entry";

export async function generateMetadata({ params }: PageProps<"/products/stock/receipts/[receiptNo]">): Promise<Metadata> {
  return { title: `Stock receipt SR-${(await params).receiptNo}` };
}

const signed = (value: number) => (value > 0 ? `+${value}` : value < 0 ? `−${Math.abs(value)}` : "0");

export default async function StockReceiptPage({ params }: PageProps<"/products/stock/receipts/[receiptNo]">) {
  await requireStaffPage();
  const receiptNo = Number((await params).receiptNo);
  if (!Number.isInteger(receiptNo)) notFound();

  await connectToDatabase();
  const [receipt, settings] = await Promise.all([
    StockReceipt.findOne({ receiptNo }).lean(),
    StoreSettings.findById(STORE_SETTINGS_ID).lean(),
  ]);
  if (!receipt) notFound();
  const isIn = receipt.type === "stock-in";
  const isCount = receipt.type === "count";

  return (
    <main className="mx-auto max-w-3xl bg-white p-8 text-sm text-brand-ink print:p-0">
      <div className="mb-6 flex items-center justify-between gap-3 print:hidden">
        <Link className="text-xs font-semibold text-muted hover:text-brand-primary" href="/products/stock/receipts">
          ← All receipts
        </Link>
        <PrintButton />
      </div>

      <header className="flex items-start justify-between gap-6 border-b border-line pb-6">
        <div className="flex items-center gap-3">
          <Image alt="" height={48} src="/logo.svg" unoptimized width={48} />
          <div>
            <p className="text-lg font-bold">{settings?.storeName || "Hibatalnoor"}</p>
            <p className="text-xs text-muted">{[settings?.supportPhone, settings?.supportEmail].filter(Boolean).join(" · ")}</p>
            {settings?.address && <p className="text-xs text-muted">{settings.address}</p>}
          </div>
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold">{stockEntryLabels[receipt.type].title}</p>
          <p className="text-muted">{receiptCode(receipt.receiptNo)}</p>
          <p className="text-muted">{formatDate(receipt.date)}</p>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-6 py-6">
        <div>
          {isIn && (
            <>
              <p className="text-[11px] font-bold uppercase tracking-widest text-muted">Supplier</p>
              <p className="mt-1 font-semibold">{receipt.supplier || "—"}</p>
              {receipt.reference && <p>Reference: {receipt.reference}</p>}
            </>
          )}
          {receipt.type === "stock-out" && (
            <>
              <p className="text-[11px] font-bold uppercase tracking-widest text-muted">Reason</p>
              <p className="mt-1 font-semibold">{receipt.reason || "—"}</p>
            </>
          )}
          {isCount && (
            <>
              <p className="text-[11px] font-bold uppercase tracking-widest text-muted">Stock count</p>
              <p className="mt-1">Each line was set to the number counted.</p>
            </>
          )}
          {receipt.note && <p className="mt-2 whitespace-pre-line text-muted">{receipt.note}</p>}
        </div>
        <div className="text-right">
          <p className="text-[11px] font-bold uppercase tracking-widest text-muted">Entered by</p>
          <p className="mt-1 font-semibold">{receipt.createdBy}</p>
          <p className="text-muted">{formatDate(receipt.createdAt, true)}</p>
        </div>
      </section>

      <table className="w-full border-collapse">
        <thead>
          <tr className="border-y border-line text-left text-[11px] uppercase tracking-widest text-muted">
            <th className="py-2">Item</th>
            <th className="py-2 text-right">Before</th>
            <th className="py-2 text-right">{isCount ? "Counted" : isIn ? "Received" : "Removed"}</th>
            <th className="py-2 text-right">After</th>
            {isIn && <th className="py-2 text-right">Unit cost</th>}
            {isIn && <th className="py-2 text-right">Amount</th>}
          </tr>
        </thead>
        <tbody>
          {receipt.lines.map((line, index) => (
            <tr className="border-b border-line" key={index}>
              <td className="py-2.5">
                <p className="font-semibold">{line.productName}</p>
                <p className="text-xs text-muted">{[line.variantLabel, line.sku || line.productId].filter(Boolean).join(" · ")}</p>
              </td>
              <td className="py-2.5 text-right tabular-nums">{line.before}</td>
              <td className="py-2.5 text-right tabular-nums">
                {isCount ? (
                  <>
                    {line.after} <span className="text-xs text-muted">({signed(line.change)})</span>
                  </>
                ) : (
                  Math.abs(line.change)
                )}
              </td>
              <td className="py-2.5 text-right font-semibold tabular-nums">{line.after}</td>
              {isIn && <td className="py-2.5 text-right tabular-nums">{line.unitCost !== undefined && line.unitCost !== null ? formatTaka(line.unitCost) : "—"}</td>}
              {isIn && (
                <td className="py-2.5 text-right tabular-nums">
                  {line.unitCost !== undefined && line.unitCost !== null ? formatTaka(line.unitCost * line.change) : "—"}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="ml-auto mt-4 grid w-64 gap-1.5">
        <div className="flex justify-between">
          <dt className="text-muted">Lines</dt>
          <dd className="tabular-nums">{receipt.lines.length}</dd>
        </div>
        <div className="flex justify-between font-bold">
          <dt>{isCount ? "Net change" : isIn ? "Units received" : "Units removed"}</dt>
          <dd className="tabular-nums">{isCount ? signed(receipt.units) : Math.abs(receipt.units)}</dd>
        </div>
        {isIn && (receipt.totalCost ?? 0) > 0 && (
          <div className="flex justify-between border-t border-brand-ink pt-1.5 text-base font-bold">
            <dt>Total cost</dt>
            <dd className="tabular-nums">{formatTaka(receipt.totalCost ?? 0)}</dd>
          </div>
        )}
      </dl>

      <footer className="mt-16 grid grid-cols-2 gap-10 text-xs text-muted">
        <p className="border-t border-line pt-2">{isIn ? "Received by" : "Checked by"}</p>
        <p className="border-t border-line pt-2 text-right">{isIn ? "Supplier" : "Approved by"}</p>
      </footer>
    </main>
  );
}
