import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { BarChart3, CircleAlert, Users } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { EmptyState, PageHeader } from "@/components/ui/Page";
import { LinkTabs } from "@/components/ui/Tabs";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { requireStaffPage } from "@/lib/auth/session";
import { getProductReport, getProfitReport, getStaffReport } from "@/lib/data/reports";
import { formatTaka } from "@/lib/format";
import { cn } from "@/lib/cn";
import { dateRange, dhakaDate, dhakaMonth, monthRange, shiftMonth } from "@/lib/period";
import { daysAgo } from "@/lib/time";

export const metadata: Metadata = { title: "Reports" };

const TABS = [
  { value: "profit", label: "Profit & loss" },
  { value: "products", label: "Product revenue" },
  { value: "staff", label: "Staff performance" },
] as const;

export default async function ReportsPage({ searchParams }: PageProps<"/reports">) {
  await requireStaffPage({ adminOnly: true });
  const params = await searchParams;
  const get = (key: string) => (typeof params[key] === "string" ? (params[key] as string) : undefined);
  const tab = TABS.find((item) => item.value === get("tab"))?.value ?? "profit";
  const { from, to, fromValue, toValue } = dateRange(get("from"), get("to"));
  const query = (overrides: Record<string, string>) => {
    const search = new URLSearchParams({ tab, from: fromValue, to: toValue, ...overrides });
    if (search.get("tab") === "profit") search.delete("tab");
    return `/reports?${search}`;
  };

  // Quick ranges.
  const thisMonth = monthRange(dhakaMonth());
  const lastMonth = monthRange(shiftMonth(dhakaMonth(), -1));
  const last = (days: number) => ({ from: dhakaDate(daysAgo(days - 1)), to: dhakaDate() });
  const presets = [
    { label: "This month", from: dhakaDate(thisMonth.from), to: dhakaDate() },
    { label: "Last month", from: dhakaDate(lastMonth.from), to: dhakaDate(new Date(lastMonth.to.getTime() - 1)) },
    { label: "Last 7 days", ...last(7) },
    { label: "Last 90 days", ...last(90) },
    { label: "This year", from: `${dhakaDate().slice(0, 4)}-01-01`, to: dhakaDate() },
  ];

  return (
    <>
      <PageHeader description="Profit after product cost, courier fees and expenses; what each product earned; and what each team member did." title="Reports" />

      <Card className="mb-6">
        <div className="border-b border-line px-5 pt-1">
          <LinkTabs active={tab} tabs={TABS.map((item) => ({ ...item, href: query({ tab: item.value }) }))} />
        </div>
        <form className="flex flex-wrap items-end gap-3 px-5 py-4" method="get">
          {tab !== "profit" && <input name="tab" type="hidden" value={tab} />}
          <label className="grid gap-1 text-xs font-semibold text-brand-ink">
            From
            <input className="h-9 rounded-lg border border-line-strong bg-surface px-3 text-sm" defaultValue={fromValue} name="from" type="date" />
          </label>
          <label className="grid gap-1 text-xs font-semibold text-brand-ink">
            To
            <input className="h-9 rounded-lg border border-line-strong bg-surface px-3 text-sm" defaultValue={toValue} name="to" type="date" />
          </label>
          <Button size="sm" type="submit">
            Show
          </Button>
          <div className="flex flex-wrap gap-1.5">
            {presets.map((preset) => (
              <Link
                className={cn(
                  "rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors",
                  preset.from === fromValue && preset.to === toValue
                    ? "border-brand-primary bg-brand-primary text-white"
                    : "border-line-strong text-muted hover:border-brand-primary/50 hover:text-brand-ink",
                )}
                href={query({ from: preset.from, to: preset.to })}
                key={preset.label}
              >
                {preset.label}
              </Link>
            ))}
          </div>
        </form>
      </Card>

      {tab === "profit" && <ProfitTab from={from} to={to} />}
      {tab === "products" && <ProductsTab from={from} to={to} />}
      {tab === "staff" && <StaffTab from={from} to={to} />}
    </>
  );
}

async function ProfitTab({ from, to }: { from: Date; to: Date }) {
  const report = await getProfitReport(from, to);
  const maxDay = Math.max(1, ...report.byDay.map((day) => day.revenue));
  const margin = report.revenue ? Math.round((report.netProfit / report.revenue) * 100) : 0;

  const tiles = [
    { label: "Revenue (delivered)", value: report.revenue, hint: `${report.orders} order${report.orders === 1 ? "" : "s"}` },
    { label: "Gross profit", value: report.grossProfit, hint: "Revenue − product cost" },
    { label: "Expenses", value: report.expenses, hint: `${report.expensesByCategory.length} categor${report.expensesByCategory.length === 1 ? "y" : "ies"}` },
    { label: "Net profit", value: report.netProfit, hint: `${margin}% of revenue`, strong: true },
  ];

  return (
    <div className="grid gap-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((tile) => (
          <Card className={cn("p-5", tile.strong && "border-brand-primary/40")} key={tile.label}>
            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">{tile.label}</p>
            <p className={cn("mt-2 text-2xl font-bold tracking-tight tabular-nums", tile.value < 0 ? "text-bad" : "text-brand-ink")}>{formatTaka(tile.value)}</p>
            <p className="mt-1 text-xs text-muted">{tile.hint}</p>
          </Card>
        ))}
      </div>

      {report.unitsWithoutCost > 0 && (
        <p className="flex items-start gap-2 rounded-lg bg-warn-soft px-4 py-3 text-sm text-warn">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          {report.unitsWithoutCost} unit{report.unitsWithoutCost === 1 ? "" : "s"} sold have no cost price, so profit looks higher than it is. Add a cost price on those products.
        </p>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <CardHeader description="What the period earned, step by step." title="Profit & loss" />
          <CardBody>
            <dl className="grid gap-2.5 text-sm">
              <Line label="Product sales" value={report.productSales} />
              <Line label="Delivery charges collected" value={report.deliveryCharges} />
              <Line label="Discounts & exchange credit" negative value={report.discounts} />
              <Line bold label="Revenue" value={report.revenue} />
              <Line label="Cost of goods sold" negative value={report.costOfGoods} />
              <Line bold label="Gross profit" value={report.grossProfit} />
              <Line label="Courier fees (booked from the admin)" negative value={report.courierFees} />
              {report.expensesByCategory.map((row) => (
                <Line key={row.category} label={`Expense · ${row.category}`} negative value={row.total} />
              ))}
              <Line bold highlight label="Net profit" value={report.netProfit} />
            </dl>
          </CardBody>
        </Card>

        <div className="grid gap-6">
          <Card>
            <CardHeader title="By payment method" />
            <CardBody className="grid gap-2 text-sm">
              {report.byPayment.length === 0 && <p className="text-muted">No delivered orders.</p>}
              {report.byPayment.map((row) => (
                <div className="flex justify-between" key={row.method}>
                  <span>
                    {row.method} <span className="text-xs text-muted">· {row.orders}</span>
                  </span>
                  <span className="font-semibold tabular-nums">{formatTaka(row.revenue)}</span>
                </div>
              ))}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="By channel" />
            <CardBody className="grid gap-2 text-sm">
              {report.byChannel.length === 0 && <p className="text-muted">No delivered orders.</p>}
              {report.byChannel.map((row) => (
                <div className="flex justify-between" key={row.channel}>
                  <span>
                    {row.channel} <span className="text-xs text-muted">· {row.orders}</span>
                  </span>
                  <span className="font-semibold tabular-nums">{formatTaka(row.revenue)}</span>
                </div>
              ))}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Lost sales" />
            <CardBody className="grid gap-2 text-sm">
              <div className="flex justify-between">
                <span>Cancelled · {report.cancelled.orders}</span>
                <span className="tabular-nums text-muted">{formatTaka(report.cancelled.value)}</span>
              </div>
              <div className="flex justify-between">
                <span>Returned · {report.returned.orders}</span>
                <span className="tabular-nums text-muted">{formatTaka(report.returned.value)}</span>
              </div>
            </CardBody>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader description="Revenue by delivery day." title="Daily sales" />
        <CardBody>
          {report.byDay.length === 0 ? (
            <p className="text-sm text-muted">No delivered orders in this period.</p>
          ) : (
            <div className="flex h-48 items-end gap-1 overflow-x-auto">
              {report.byDay.map((day) => (
                <div className="flex h-full min-w-5 flex-1 flex-col items-center justify-end gap-1" key={day.day} title={`${day.day}: ${formatTaka(day.revenue)} · ${day.orders} orders`}>
                  <span className="w-full rounded-t bg-brand-primary/80 transition-colors hover:bg-brand-primary" style={{ height: `${Math.max(2, (day.revenue / maxDay) * 100)}%` }} />
                  <span className="text-[9px] text-muted">{day.day.slice(8)}</span>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}

function Line({ label, value, negative, bold, highlight }: { label: string; value: number; negative?: boolean; bold?: boolean; highlight?: boolean }) {
  return (
    <div
      className={cn(
        "flex justify-between gap-4",
        bold && "border-t border-line pt-2.5 font-bold text-brand-ink",
        highlight && "rounded-lg bg-brand-primary/6 px-3 py-2 text-base",
        !bold && "text-muted",
      )}
    >
      <dt>{label}</dt>
      <dd className={cn("tabular-nums", value < 0 && bold && "text-bad")}>
        {negative && value > 0 ? "−" : ""}
        {formatTaka(Math.abs(value))}
        {!negative && value < 0 ? " loss" : ""}
      </dd>
    </div>
  );
}

async function ProductsTab({ from, to }: { from: Date; to: Date }) {
  const rows = await getProductReport(from, to);
  const totalRevenue = rows.reduce((sum, row) => sum + row.revenue, 0);

  return (
    <Card>
      {rows.length === 0 ? (
        <EmptyState description="Products appear here once their orders are delivered." icon={<BarChart3 />} title="No sales in this period" />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Product</Th>
              <Th className="text-right">Units</Th>
              <Th className="text-right">Revenue</Th>
              <Th className="text-right">Share</Th>
              <Th className="text-right">Cost</Th>
              <Th className="text-right">Profit</Th>
              <Th className="text-right">Margin</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <Tr key={row.productId}>
                <Td>
                  <Link className="flex items-center gap-3 hover:text-brand-primary" href={`/products/${encodeURIComponent(row.productId)}`}>
                    <span className="relative size-9 shrink-0 overflow-hidden rounded-md bg-surface-muted">
                      {row.image && <Image alt="" className="object-cover" fill sizes="36px" src={row.image} />}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{row.name}</span>
                      <span className="text-xs text-muted">{row.productId}</span>
                    </span>
                  </Link>
                </Td>
                <Td className="text-right tabular-nums">{row.units}</Td>
                <Td className="text-right font-semibold tabular-nums">{formatTaka(row.revenue)}</Td>
                <Td className="text-right text-xs tabular-nums text-muted">{totalRevenue ? Math.round((row.revenue / totalRevenue) * 100) : 0}%</Td>
                <Td className="text-right tabular-nums text-muted">{row.cost === null ? "—" : formatTaka(row.cost)}</Td>
                <Td className={cn("text-right font-semibold tabular-nums", row.profit !== null && row.profit < 0 && "text-bad")}>
                  {row.profit === null ? <span className="text-xs font-normal text-muted">No cost price</span> : formatTaka(row.profit)}
                </Td>
                <Td className="text-right text-xs tabular-nums">{row.profit === null || !row.revenue ? "—" : `${Math.round((row.profit / row.revenue) * 100)}%`}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}

async function StaffTab({ from, to }: { from: Date; to: Date }) {
  const rows = await getStaffReport(from, to);
  return (
    <Card>
      <CardHeader
        description="Orders each person entered (and how they ended), plus the status updates they made. Website orders aren't credited to anyone."
        title="Staff performance"
      />
      {rows.length === 0 ? (
        <EmptyState description="Staff activity shows up once they enter orders or update statuses." icon={<Users />} title="No staff activity in this period" />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Staff</Th>
              <Th className="text-right">Orders entered</Th>
              <Th className="text-right">Value</Th>
              <Th className="text-right">Delivered</Th>
              <Th className="text-right">Cancelled / returned</Th>
              <Th className="text-right">Confirmed</Th>
              <Th className="text-right">Shipped</Th>
              <Th className="text-right">Marked delivered</Th>
              <Th className="text-right">Cancelled</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <Tr key={row.name}>
                <Td className="font-semibold">{row.name}</Td>
                <Td className="text-right tabular-nums">{row.entered}</Td>
                <Td className="text-right tabular-nums">{formatTaka(row.enteredValue)}</Td>
                <Td className="text-right tabular-nums text-good">{row.enteredDelivered}</Td>
                <Td className="text-right tabular-nums text-bad">{row.enteredFailed}</Td>
                <Td className="text-right tabular-nums">{row.confirmed}</Td>
                <Td className="text-right tabular-nums">{row.shipped}</Td>
                <Td className="text-right tabular-nums">{row.delivered}</Td>
                <Td className="text-right tabular-nums">{row.cancelled}</Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}
