"use client";

import Link from "next/link";
import { useState } from "react";
import { MessageCircle, PhoneCall, ShoppingCart, Trash2, X } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ConfirmButton, useAction } from "@/components/ui/client";
import { Td, Tr } from "@/components/ui/Table";
import { deleteIncomplete, saveIncompleteNote, setIncompleteStatus } from "@/lib/actions/incomplete";
import { formatDate, formatTaka } from "@/lib/format";
import type { IncompleteStatus } from "@/lib/models/IncompleteOrder";

export type IncompleteRowData = {
  id: string;
  phone: string;
  name: string;
  address: string;
  items: { name: string; variantLabel: string; quantity: number }[];
  subtotal: number;
  status: IncompleteStatus;
  orderID: number | null;
  staffNote: string;
  lastSeenAt: string;
};

const statusMeta: Record<IncompleteStatus, { label: string; tone: BadgeTone }> = {
  open: { label: "Not contacted", tone: "warn" },
  contacted: { label: "Contacted", tone: "info" },
  converted: { label: "Ordered", tone: "good" },
  dismissed: { label: "Dismissed", tone: "neutral" },
};

function whatsapp(phone: string, name: string) {
  const digits = phone.replace(/\D/g, "").replace(/^0/, "880");
  const text = `Assalamu alaikum${name ? ` ${name.split(" ")[0]}` : ""}, we noticed you didn't finish your order on Hibatalnoor. Can we help you complete it?`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function IncompleteRow({ row, isAdmin }: { row: IncompleteRowData; isAdmin: boolean }) {
  const { pending, run } = useAction();
  const [note, setNote] = useState(row.staffNote);
  const meta = statusMeta[row.status];
  const open = row.status === "open" || row.status === "contacted";

  return (
    <Tr>
      <Td>
        <p className="font-semibold">{row.name || "No name yet"}</p>
        <a className="font-mono text-xs text-brand-primary hover:underline" href={`tel:${row.phone}`}>
          {row.phone}
        </a>
        {row.address && <p className="mt-0.5 max-w-56 truncate text-xs text-muted">{row.address}</p>}
      </Td>
      <Td className="max-w-64">
        {row.items.length ? (
          <span className="line-clamp-2 text-xs">
            {row.items.map((item) => `${item.name}${item.variantLabel ? ` (${item.variantLabel})` : ""} ×${item.quantity}`).join(", ")}
          </span>
        ) : (
          <span className="text-xs text-muted">Empty cart</span>
        )}
      </Td>
      <Td className="text-right font-semibold tabular-nums">{formatTaka(row.subtotal)}</Td>
      <Td className="text-xs text-muted">{formatDate(row.lastSeenAt, true)}</Td>
      <Td>
        <Badge dot tone={meta.tone}>
          {meta.label}
        </Badge>
        {row.orderID && (
          <Link className="mt-1 block text-xs font-semibold text-brand-primary hover:underline" href={`/orders/${row.orderID}`}>
            Order #{row.orderID}
          </Link>
        )}
      </Td>
      <Td className="min-w-48">
        <input
          aria-label="Staff note"
          className="h-8 w-full rounded-md border border-line-strong bg-surface px-2 text-xs outline-none focus:border-brand-primary"
          onBlur={() => note !== row.staffNote && run(() => saveIncompleteNote(row.id, note))}
          onChange={(event) => setNote(event.target.value)}
          placeholder="e.g. Will order Friday"
          value={note}
        />
      </Td>
      <Td>
        <div className="flex items-center justify-end gap-1">
          <a aria-label="Call" className="grid size-8 place-items-center rounded-md text-muted hover:bg-surface-muted hover:text-brand-ink" href={`tel:${row.phone}`} title="Call">
            <PhoneCall className="size-4" />
          </a>
          <a
            aria-label="WhatsApp"
            className="grid size-8 place-items-center rounded-md text-[#1f9d55] hover:bg-good-soft"
            href={whatsapp(row.phone, row.name)}
            rel="noreferrer"
            target="_blank"
            title="WhatsApp"
          >
            <MessageCircle className="size-4" />
          </a>
          {open && (
            <>
              {row.status === "open" && (
                <Button loading={pending} onClick={() => run(() => setIncompleteStatus(row.id, "contacted"))} size="xs" variant="secondary">
                  Contacted
                </Button>
              )}
              {row.items.length > 0 && (
                <ButtonLink href={`/orders/new?from=${row.id}`} size="xs">
                  <ShoppingCart /> Create order
                </ButtonLink>
              )}
              <Button aria-label="Dismiss" onClick={() => run(() => setIncompleteStatus(row.id, "dismissed"))} size="icon" title="Dismiss" variant="ghost">
                <X />
              </Button>
            </>
          )}
          {isAdmin && (
            <ConfirmButton action={() => deleteIncomplete(row.id)} aria-label="Delete" size="icon" title="Delete this checkout?">
              <Trash2 />
            </ConfirmButton>
          )}
        </div>
      </Td>
    </Tr>
  );
}
