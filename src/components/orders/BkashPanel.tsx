"use client";

import { useState } from "react";
import { CircleCheck, CircleX, Copy, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Field, Input } from "@/components/ui/Field";
import { Modal, useAction } from "@/components/ui/client";
import { rejectBkashPayment, verifyBkashPayment } from "@/lib/actions/payments";
import { formatDate, formatTaka } from "@/lib/format";

export type BkashInfo = {
  sender: string;
  trxId: string;
  amount: number;
  receiver: string;
  verifiedAt: string | null;
  verifiedBy: string | null;
  rejectedAt: string | null;
  rejectedReason: string | null;
};

/** The bKash transaction a customer entered at checkout, with Verify / Reject. */
export function BkashPanel({ orderID, bkash, paid }: { orderID: number; bkash: BkashInfo; paid: boolean }) {
  const { pending, run } = useAction();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");

  const state = bkash.verifiedAt && paid ? "verified" : bkash.rejectedAt ? "rejected" : "waiting";

  return (
    <Card className={state === "waiting" ? "border-[#e2136e]/40 ring-2 ring-[#e2136e]/10" : undefined}>
      <CardHeader
        actions={
          state === "verified" ? (
            <Badge dot tone="good">
              Verified
            </Badge>
          ) : state === "rejected" ? (
            <Badge dot tone="bad">
              Rejected
            </Badge>
          ) : (
            <Badge dot tone="warn">
              To verify
            </Badge>
          )
        }
        description={
          state === "waiting"
            ? "Find this transaction in the bKash app or merchant panel, then verify it."
            : state === "verified"
              ? `Verified by ${bkash.verifiedBy ?? "staff"} · ${formatDate(bkash.verifiedAt!, true)}`
              : `Rejected ${formatDate(bkash.rejectedAt!, true)}: ${bkash.rejectedReason}. Collect cash on delivery.`
        }
        title={
          <span className="flex items-center gap-2">
            <Smartphone className="size-4 text-[#e2136e]" /> bKash payment
          </span>
        }
      />
      <CardBody className="grid gap-3 text-sm">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
          <dt className="text-muted">Transaction ID</dt>
          <dd className="flex items-center gap-1.5 font-mono font-bold tracking-wider text-brand-ink">
            {bkash.trxId}
            <button
              aria-label="Copy transaction ID"
              className="grid size-6 place-items-center rounded text-muted hover:bg-surface-muted hover:text-brand-ink"
              onClick={() => navigator.clipboard.writeText(bkash.trxId).then(() => toast.success("Copied"))}
              type="button"
            >
              <Copy className="size-3.5" />
            </button>
          </dd>
          <dt className="text-muted">Sent from</dt>
          <dd className="tabular-nums">{bkash.sender}</dd>
          <dt className="text-muted">Amount asked</dt>
          <dd className="font-semibold tabular-nums">{formatTaka(bkash.amount)}</dd>
          {bkash.receiver && (
            <>
              <dt className="text-muted">Sent to</dt>
              <dd className="tabular-nums">{bkash.receiver}</dd>
            </>
          )}
        </dl>
        {state !== "verified" && (
          <div className="flex flex-wrap gap-2">
            <Button loading={pending} onClick={() => run(() => verifyBkashPayment(orderID))} size="sm">
              <CircleCheck /> Verify payment
            </Button>
            {state === "waiting" && (
              <Button onClick={() => setRejecting(true)} size="sm" variant="danger-ghost">
                <CircleX /> Reject
              </Button>
            )}
          </div>
        )}
      </CardBody>
      <Modal
        description="The order stays open and switches to cash on delivery. The reason is added to the internal note."
        footer={
          <>
            <Button onClick={() => setRejecting(false)} variant="secondary">
              Cancel
            </Button>
            <Button loading={pending} onClick={() => run(() => rejectBkashPayment(orderID, reason), { onSuccess: () => setRejecting(false) })} variant="danger">
              Reject payment
            </Button>
          </>
        }
        onClose={() => setRejecting(false)}
        open={rejecting}
        size="sm"
        title={`Reject ${bkash.trxId}?`}
      >
        <Field htmlFor="reject-reason" label="Reason" optional>
          <Input id="reject-reason" onChange={(event) => setReason(event.target.value)} placeholder="Transaction not found / wrong amount" value={reason} />
        </Field>
      </Modal>
    </Card>
  );
}
