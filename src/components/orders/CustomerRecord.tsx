"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import { Boxes, Gauge, Info, LoaderCircle, ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/client";
import { checkCustomerRecord, type CustomerRecord } from "@/lib/actions/couriers";
import { cn } from "@/lib/cn";
import type { CourierCheck } from "@/lib/couriers";

// "Check success rate": this phone's record across couriers (BD Courier) and in this store.

const percent = (value: number) => `${Math.round(value * 10) / 10}%`;

const TONES = {
  good: { box: "border-good/30 bg-good-soft", text: "text-good", icon: ShieldCheck },
  warn: { box: "border-warn/30 bg-warn-soft", text: "text-warn", icon: ShieldAlert },
  bad: { box: "border-bad/30 bg-bad-soft", text: "text-bad", icon: ShieldAlert },
  neutral: { box: "border-line bg-surface-muted", text: "text-brand-ink", icon: ShieldQuestion },
};

/** Status colour from the success rate, always shown next to the number. */
function rateTone(rate: number | null) {
  if (rate === null) return "neutral" as const;
  if (rate >= 80) return "good" as const;
  if (rate >= 60) return "warn" as const;
  return "bad" as const;
}

function SemiGauge({ rate }: { rate: number | null }) {
  const tone = rateTone(rate);
  const stroke = { good: "stroke-good", warn: "stroke-warn", bad: "stroke-bad", neutral: "stroke-line-strong" }[tone];
  const arc = "M 15 85 A 70 70 0 0 1 155 85";
  return (
    <div className="relative mx-auto w-44">
      <svg aria-hidden="true" className="w-full" viewBox="0 0 170 95">
        <path className="stroke-surface-muted" d={arc} fill="none" strokeLinecap="round" strokeWidth={14} />
        {rate !== null && (
          <path
            className={stroke}
            d={arc}
            fill="none"
            pathLength={100}
            strokeDasharray={`${Math.max(0.5, Math.min(100, rate))} 100`}
            strokeLinecap="round"
            strokeWidth={14}
          />
        )}
      </svg>
      <div className="absolute inset-x-0 bottom-0 text-center">
        <p className={cn("text-2xl font-bold tabular-nums", TONES[tone].text)}>{rate === null ? "—" : percent(rate)}</p>
        <p className="text-[11px] text-muted">Delivered</p>
      </div>
    </div>
  );
}

function Verdict({ verdict }: { verdict: NonNullable<CourierCheck["verdict"]> }) {
  const tone = TONES[verdict.tone];
  const Icon = tone.icon;
  return (
    <section className={cn("flex gap-3 rounded-xl border p-4", tone.box)}>
      <span className={cn("grid size-9 shrink-0 place-items-center rounded-lg bg-surface/70", tone.text)}>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className={cn("font-bold", tone.text)}>{verdict.label}</p>
        {verdict.action && <p className="text-sm text-brand-ink/80">{verdict.action}</p>}
        {verdict.reasons.length > 0 && (
          <ul className="mt-1.5 list-disc pl-4 text-xs text-brand-ink/80">
            {verdict.reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function CourierTable({ check }: { check: CourierCheck }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full min-w-[440px] text-sm">
        <thead>
          <tr className="bg-brand-primary text-left text-[11px] font-bold uppercase tracking-[0.06em] text-white">
            <th className="px-3 py-2.5">Courier</th>
            <th className="px-3 py-2.5 text-center">Total</th>
            <th className="px-3 py-2.5 text-center">Success</th>
            <th className="px-3 py-2.5 text-center">Cancel</th>
            <th className="px-3 py-2.5 text-center">Rate</th>
          </tr>
        </thead>
        <tbody>
          {check.couriers.map((courier) => (
            <tr className="border-t border-line" key={courier.key} title={courier.notice ?? undefined}>
              <td className="px-3 py-2">
                <span className="inline-flex h-8 w-24 items-center justify-center rounded-md border border-line bg-white px-1.5">
                  {courier.logo ? (
                    <Image alt={courier.name} className="max-h-6 w-auto object-contain" height={24} src={courier.logo} unoptimized width={80} />
                  ) : (
                    <span className="text-xs font-semibold">{courier.name}</span>
                  )}
                </span>
              </td>
              <td className="px-3 py-2 text-center tabular-nums">{courier.rateOnly ? (courier.parcelRange ?? "—") : courier.total}</td>
              <td className="px-3 py-2 text-center tabular-nums text-good">{courier.rateOnly ? "—" : courier.success}</td>
              <td className="px-3 py-2 text-center tabular-nums text-bad">{courier.rateOnly ? "—" : courier.cancelled}</td>
              <td className="px-3 py-2 text-center font-semibold tabular-nums">{courier.rate === null ? "—" : percent(courier.rate)}</td>
            </tr>
          ))}
          <tr className="border-t border-line bg-surface-muted font-bold">
            <td className="px-3 py-2.5">Total</td>
            <td className="px-3 py-2.5 text-center tabular-nums">{check.summary.total}</td>
            <td className="px-3 py-2.5 text-center tabular-nums text-good">{check.summary.success}</td>
            <td className="px-3 py-2.5 text-center tabular-nums text-bad">{check.summary.cancelled}</td>
            <td className="px-3 py-2.5 text-center tabular-nums">{check.summary.rate === null ? "—" : percent(check.summary.rate)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function CourierRecord({ check, store }: { check: CourierCheck; store: CustomerRecord["store"] }) {
  const { summary } = check;
  const cancelledRate = summary.total ? (summary.cancelled / summary.total) * 100 : null;
  const range = check.couriers.find((courier) => courier.parcelRange);
  const notes = [summary.note, ...check.couriers.map((courier) => courier.notice), ...check.notices].filter(
    (note): note is string => Boolean(note),
  );

  return (
    <div className="grid gap-4">
      {check.verdict && <Verdict verdict={check.verdict} />}

      <div className="grid gap-4 md:grid-cols-[240px_minmax(0,1fr)]">
        <section className="grid content-start gap-3">
          <h3 className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted">Overall</h3>
          <div className="rounded-xl border border-line p-4 text-center">
            <SemiGauge rate={summary.rate} />
            {summary.rate !== null && (
              <p className="mt-3 text-lg font-semibold text-good">{percent(summary.rate)} Delivered</p>
            )}
            {cancelledRate !== null && <p className="text-lg font-semibold text-bad">{percent(cancelledRate)} Cancelled</p>}
            <p className="mt-1 text-xs text-muted">
              {summary.total} orders · {summary.success} delivered · {summary.cancelled} cancelled
            </p>
          </div>
          {range && (
            <div className="rounded-xl border border-good/30 bg-good-soft p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.06em] text-good">
                <Boxes className="size-3.5" /> {range.name} parcel volume
              </p>
              <p className="mt-1 text-lg font-bold text-brand-ink">{range.parcelRange}</p>
            </div>
          )}
          <div className={cn("rounded-xl border p-3", check.reports.length ? "border-bad/30 bg-bad-soft" : "border-line bg-surface-muted")}>
            <p className={cn("flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.06em]", check.reports.length ? "text-bad" : "text-muted")}>
              <ShieldAlert className="size-3.5" /> Fraud reports
            </p>
            <p className="mt-1 text-lg font-bold text-brand-ink">{check.reports.length}</p>
            {check.reports.length > 0 && (
              <ul className="mt-1 grid gap-1 text-xs text-bad">
                {check.reports.map((report, index) => (
                  <li key={index}>{report}</li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="grid min-w-0 content-start gap-3">
          <h3 className="text-[11px] font-bold uppercase tracking-[0.08em] text-muted">Courier breakdown</h3>
          <CourierTable check={check} />
          <StoreRecord store={store} />
        </section>
      </div>

      {notes.length > 0 && (
        <section className="rounded-xl border border-line p-4 text-xs leading-5 text-muted">
          <p className="mb-1 flex items-center gap-1.5 font-semibold text-brand-ink">
            <Info className="size-3.5" /> How the rate is worked out
          </p>
          {[...new Set(notes)].map((note) => (
            <p key={note}>{note}</p>
          ))}
        </section>
      )}
    </div>
  );
}

function StoreRecord({ store }: { store: CustomerRecord["store"] }) {
  const stats = [
    { label: "Orders here", value: store.total },
    { label: "Delivered", value: store.delivered },
    { label: "Returned", value: store.returned },
    { label: "Cancelled", value: store.cancelled },
  ];
  return (
    <dl className="grid grid-cols-4 gap-2 text-center">
      {stats.map((stat) => (
        <div className="rounded-lg bg-surface-muted py-2" key={stat.label}>
          <dd className="text-sm font-bold tabular-nums text-brand-ink">{stat.value}</dd>
          <dt className="text-[11px] text-muted">{stat.label}</dt>
        </div>
      ))}
    </dl>
  );
}

/** "Check success rate" button: this phone's delivery record across couriers and in this store. */
export function CustomerRecordButton({ phone, compact }: { phone: string; compact?: boolean }) {
  const [record, setRecord] = useState<CustomerRecord | null>(null);
  const [loading, startLoading] = useTransition();

  const check = () =>
    startLoading(async () => {
      const result = await checkCustomerRecord(phone);
      if (!result.ok) toast.error(result.error);
      else setRecord(result.data);
    });

  return (
    <>
      <Button
        aria-label={`Check delivery record for ${phone}`}
        disabled={loading}
        onClick={check}
        size={compact ? "xs" : "sm"}
        title="Delivery success rate"
        variant={compact ? "ghost" : "secondary"}
      >
        {loading ? <LoaderCircle className="animate-spin" /> : <Gauge />}
        {compact ? "Rate" : "Check success rate"}
      </Button>
      <Modal
        description={`How parcels to ${record?.phone ?? phone} have gone across couriers, and orders in this store.`}
        onClose={() => setRecord(null)}
        open={record !== null}
        size="lg"
        title="Customer delivery record"
      >
        {record &&
          (record.couriers.ok ? (
            <CourierRecord check={record.couriers} store={record.store} />
          ) : (
            <div className="grid gap-4">
              <section className="rounded-xl border border-dashed border-line-strong p-4">
                <h3 className="text-sm font-bold text-brand-ink">Courier history</h3>
                <p className="mt-1 text-xs text-muted">{record.couriers.error}</p>
              </section>
              <StoreRecord store={record.store} />
            </div>
          ))}
      </Modal>
    </>
  );
}
