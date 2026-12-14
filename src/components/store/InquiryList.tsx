"use client";

import { useState } from "react";
import { Inbox, Mail, MessageCircle, Phone, Trash2 } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Select } from "@/components/ui/Field";
import { ConfirmButton, useAction } from "@/components/ui/client";
import { EmptyState } from "@/components/ui/Page";
import { deleteInquiry, updateInquiry } from "@/lib/actions/store-extras";
import { formatDate, formatTaka } from "@/lib/format";
import { INQUIRY_STATUSES, type InquiryStatus, type InquiryType } from "@/lib/store-definitions";

export type InquiryRow = {
  id: string;
  type: InquiryType;
  name: string;
  phone: string;
  email: string;
  amount: number | null;
  occupation: string;
  city: string;
  message: string;
  status: InquiryStatus;
  staffNote: string;
  createdAt: string;
};

const typeLabels: Record<InquiryType, string> = { partner: "Partner / invest", contact: "Contact", wholesale: "Wholesale", newsletter: "Email sign-up" };
const statusMeta: Record<InquiryStatus, { label: string; tone: BadgeTone }> = {
  new: { label: "New", tone: "gold" },
  contacted: { label: "Contacted", tone: "info" },
  closed: { label: "Closed", tone: "neutral" },
};

export function InquiryList({ inquiries, isAdmin }: { inquiries: InquiryRow[]; isAdmin: boolean }) {
  if (inquiries.length === 0) {
    return (
      <Card>
        <EmptyState description="Messages from the Partner with us and Contact forms arrive here." icon={<Inbox />} title="No inquiries" />
      </Card>
    );
  }
  return (
    <div className="grid gap-3">
      {inquiries.map((inquiry) => (
        <InquiryCard inquiry={inquiry} isAdmin={isAdmin} key={inquiry.id} />
      ))}
    </div>
  );
}

function InquiryCard({ inquiry, isAdmin }: { inquiry: InquiryRow; isAdmin: boolean }) {
  const { pending, run } = useAction();
  const [note, setNote] = useState(inquiry.staffNote);
  const whatsapp = `https://wa.me/${inquiry.phone.replace(/\D/g, "").replace(/^0/, "880")}`;

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-bold text-brand-ink">{inquiry.name || inquiry.email || "No name"}</p>
            <Badge tone="brand">{typeLabels[inquiry.type]}</Badge>
            <Badge dot tone={statusMeta[inquiry.status].tone}>
              {statusMeta[inquiry.status].label}
            </Badge>
          </div>
          <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
            {inquiry.phone && (
              <>
                <a className="inline-flex items-center gap-1 hover:text-brand-primary" href={`tel:${inquiry.phone}`}>
                  <Phone className="size-3.5" /> {inquiry.phone}
                </a>
                <a className="inline-flex items-center gap-1 text-[#1f9d55] hover:underline" href={whatsapp} rel="noreferrer" target="_blank">
                  <MessageCircle className="size-3.5" /> WhatsApp
                </a>
              </>
            )}
            {inquiry.email && (
              <a className="inline-flex items-center gap-1 hover:text-brand-primary" href={`mailto:${inquiry.email}`}>
                <Mail className="size-3.5" /> {inquiry.email}
              </a>
            )}
            <span>{formatDate(inquiry.createdAt, true)}</span>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select
            aria-label="Status"
            className="h-8 w-36 text-xs"
            disabled={pending}
            onChange={(event) => run(() => updateInquiry(inquiry.id, { status: event.target.value as InquiryStatus, staffNote: note }))}
            value={inquiry.status}
          >
            {INQUIRY_STATUSES.map((status) => (
              <option key={status} value={status}>
                {statusMeta[status].label}
              </option>
            ))}
          </Select>
          {isAdmin && (
            <ConfirmButton action={() => deleteInquiry(inquiry.id)} aria-label="Delete" size="icon" title={`Delete ${inquiry.name}'s inquiry?`}>
              <Trash2 />
            </ConfirmButton>
          )}
        </div>
      </div>

      {(inquiry.amount || inquiry.occupation || inquiry.city) && (
        <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm">
          {inquiry.amount ? (
            <div>
              <dt className="inline text-muted">Wants to invest: </dt>
              <dd className="inline font-bold text-brand-ink">{formatTaka(inquiry.amount)}</dd>
            </div>
          ) : null}
          {inquiry.occupation && (
            <div>
              <dt className="inline text-muted">Occupation: </dt>
              <dd className="inline">{inquiry.occupation}</dd>
            </div>
          )}
          {inquiry.city && (
            <div>
              <dt className="inline text-muted">City: </dt>
              <dd className="inline">{inquiry.city}</dd>
            </div>
          )}
        </dl>
      )}
      {inquiry.message && <p className="mt-3 whitespace-pre-line rounded-lg bg-surface-muted p-3 text-sm">{inquiry.message}</p>}

      <div className="mt-3 flex gap-2">
        <input
          aria-label="Staff note"
          className="h-8 flex-1 rounded-md border border-line-strong bg-surface px-2.5 text-xs outline-none focus:border-brand-primary"
          onChange={(event) => setNote(event.target.value)}
          placeholder="Staff note, e.g. Called on Sunday, sending the partnership deck"
          value={note}
        />
        {note !== inquiry.staffNote && (
          <Button loading={pending} onClick={() => run(() => updateInquiry(inquiry.id, { status: inquiry.status, staffNote: note }))} size="sm" variant="secondary">
            Save note
          </Button>
        )}
      </div>
    </Card>
  );
}
