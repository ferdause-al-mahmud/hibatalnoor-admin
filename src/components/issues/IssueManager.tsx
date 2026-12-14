"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { LifeBuoy, Pencil, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, Input, PrefixInput, Select, Textarea } from "@/components/ui/Field";
import { ConfirmButton, Modal, useAction } from "@/components/ui/client";
import { EmptyState } from "@/components/ui/Page";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { createIssue, deleteIssue, lookUpOrder, updateIssue, type IssueUpdate } from "@/lib/actions/issues";
import { formatDate, formatTaka } from "@/lib/format";
import { issueStatusMeta, type IssueStatus } from "@/lib/issue-meta";

export type IssueRow = {
  id: string;
  orderID: number;
  customerName: string;
  phone: string;
  type: string;
  description: string;
  status: IssueStatus;
  resolution: string;
  refundAmount: number;
  exchangeOrderID: number | null;
  createdBy: string;
  createdAt: string;
  history: { status: IssueStatus; note: string; by: string; at: string }[];
};

export function IssueManager({
  issues,
  types,
  statuses,
  resolutions,
  isAdmin,
}: {
  issues: IssueRow[];
  types: readonly string[];
  statuses: readonly IssueStatus[];
  resolutions: readonly string[];
  isAdmin: boolean;
}) {
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<IssueRow | null>(null);

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setCreating(true)}>
          <Plus /> New issue
        </Button>
      </div>
      <Card>
        {issues.length === 0 ? (
          <EmptyState
            description="Log size problems, damaged parcels, wrong items and refund requests here, and track each one until it's resolved."
            icon={<LifeBuoy />}
            title="No issues"
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Order</Th>
                <Th>Customer</Th>
                <Th>Issue</Th>
                <Th>Status</Th>
                <Th>Resolution</Th>
                <Th>Opened</Th>
                <Th className="w-0" />
              </tr>
            </thead>
            <tbody>
              {issues.map((issue) => (
                <Tr key={issue.id}>
                  <Td>
                    <Link className="font-semibold text-brand-primary hover:underline" href={`/orders/${issue.orderID}`}>
                      #{issue.orderID}
                    </Link>
                  </Td>
                  <Td>
                    <p className="font-semibold">{issue.customerName}</p>
                    <a className="font-mono text-xs text-muted hover:text-brand-primary" href={`tel:${issue.phone}`}>
                      {issue.phone}
                    </a>
                  </Td>
                  <Td className="max-w-72">
                    <p className="font-semibold">{issue.type}</p>
                    {issue.description && <p className="line-clamp-2 text-xs text-muted">{issue.description}</p>}
                  </Td>
                  <Td>
                    <Badge dot tone={issueStatusMeta[issue.status].tone}>
                      {issueStatusMeta[issue.status].label}
                    </Badge>
                  </Td>
                  <Td className="text-xs">
                    {issue.resolution || <span className="text-muted">—</span>}
                    {issue.refundAmount > 0 && <span className="block text-muted">Refund {formatTaka(issue.refundAmount)}</span>}
                    {issue.exchangeOrderID && (
                      <Link className="block text-brand-primary hover:underline" href={`/orders/${issue.exchangeOrderID}`}>
                        Exchange #{issue.exchangeOrderID}
                      </Link>
                    )}
                  </Td>
                  <Td className="whitespace-nowrap text-xs text-muted">
                    {formatDate(issue.createdAt)}
                    <span className="block">by {issue.createdBy}</span>
                  </Td>
                  <Td>
                    <div className="flex justify-end gap-1">
                      <Button aria-label="Update" onClick={() => setEditing(issue)} size="icon" variant="ghost">
                        <Pencil />
                      </Button>
                      {isAdmin && (
                        <ConfirmButton action={() => deleteIssue(issue.id)} aria-label="Delete" size="icon" title={`Delete the issue on order #${issue.orderID}?`}>
                          <Trash2 />
                        </ConfirmButton>
                      )}
                    </div>
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card>
      {creating && <CreateIssueDialog onClose={() => setCreating(false)} types={types} />}
      {editing && <UpdateIssueDialog issue={editing} onClose={() => setEditing(null)} resolutions={resolutions} statuses={statuses} />}
    </>
  );
}

function CreateIssueDialog({ types, onClose }: { types: readonly string[]; onClose: () => void }) {
  const [orderID, setOrderID] = useState("");
  const [type, setType] = useState(types[0]);
  const [description, setDescription] = useState("");
  const [found, setFound] = useState<{ name: string; phone: string; status: string; total: number } | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [, startLookup] = useTransition();
  const { pending, run } = useAction();

  const lookUp = (value: string) => {
    const id = Number(value.replace(/\D/g, ""));
    if (!id) return setFound(null);
    startLookup(async () => {
      const result = await lookUpOrder(id);
      setFound(result.ok ? result.data : null);
    });
  };

  return (
    <Modal
      footer={
        <>
          <Button onClick={onClose} variant="secondary">
            Cancel
          </Button>
          <Button
            loading={pending}
            onClick={() =>
              run(
                async () => {
                  const result = await createIssue({ orderID: Number(orderID.replace(/\D/g, "")), type, description });
                  if (!result.ok) setErrors(result.fieldErrors ?? {});
                  return result;
                },
                { onSuccess: onClose },
              )
            }
          >
            Open issue
          </Button>
        </>
      }
      onClose={onClose}
      open
      title="New issue"
    >
      <div className="grid gap-4">
        <Field
          error={errors.orderID}
          hint={found ? `${found.name} · ${found.phone} · ${found.status} · ${formatTaka(found.total)}` : "The order the customer is contacting you about."}
          htmlFor="issue-order"
          label="Order number"
        >
          <Input autoFocus id="issue-order" inputMode="numeric" onBlur={(event) => lookUp(event.target.value)} onChange={(event) => setOrderID(event.target.value)} placeholder="10023" value={orderID} />
        </Field>
        <Field error={errors.type} htmlFor="issue-type" label="What happened">
          <Select id="issue-type" onChange={(event) => setType(event.target.value)} value={type}>
            {types.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </Select>
        </Field>
        <Field htmlFor="issue-description" label="Details" optional>
          <Textarea id="issue-description" onChange={(event) => setDescription(event.target.value)} placeholder="e.g. Ordered L, needs XL. Will send the old one back with the courier." value={description} />
        </Field>
      </div>
    </Modal>
  );
}

function UpdateIssueDialog({
  issue,
  statuses,
  resolutions,
  onClose,
}: {
  issue: IssueRow;
  statuses: readonly IssueStatus[];
  resolutions: readonly string[];
  onClose: () => void;
}) {
  const [input, setInput] = useState<IssueUpdate>({
    status: issue.status,
    resolution: issue.resolution,
    refundAmount: issue.refundAmount,
    exchangeOrderID: issue.exchangeOrderID,
    note: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { pending, run } = useAction();
  const update = (patch: Partial<IssueUpdate>) => setInput((current) => ({ ...current, ...patch }));

  return (
    <Modal
      description={`${issue.type} · order #${issue.orderID} · ${issue.customerName}`}
      footer={
        <>
          <Button onClick={onClose} variant="secondary">
            Cancel
          </Button>
          <Button
            loading={pending}
            onClick={() =>
              run(
                async () => {
                  const result = await updateIssue(issue.id, input);
                  if (!result.ok) setErrors(result.fieldErrors ?? {});
                  return result;
                },
                { onSuccess: onClose },
              )
            }
          >
            Save
          </Button>
        </>
      }
      onClose={onClose}
      open
      size="lg"
      title="Update issue"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field htmlFor="issue-status" label="Status">
          <Select id="issue-status" onChange={(event) => update({ status: event.target.value as IssueStatus })} value={input.status}>
            {statuses.map((status) => (
              <option key={status} value={status}>
                {issueStatusMeta[status].label}
              </option>
            ))}
          </Select>
        </Field>
        <Field error={errors.resolution} htmlFor="issue-resolution" label="Resolution" optional={input.status !== "resolved"}>
          <Select id="issue-resolution" onChange={(event) => update({ resolution: event.target.value })} value={input.resolution}>
            <option value="">Not yet</option>
            {resolutions.map((resolution) => (
              <option key={resolution} value={resolution}>
                {resolution}
              </option>
            ))}
          </Select>
        </Field>
        <Field error={errors.refundAmount} htmlFor="issue-refund" label="Refunded" optional>
          <PrefixInput id="issue-refund" min={0} onChange={(event) => update({ refundAmount: Number(event.target.value) })} prefix="৳" type="number" value={input.refundAmount || ""} />
        </Field>
        <Field hint="Create it from the original order (Create exchange)." htmlFor="issue-exchange" label="Exchange order #" optional>
          <Input
            id="issue-exchange"
            inputMode="numeric"
            onChange={(event) => update({ exchangeOrderID: event.target.value ? Number(event.target.value.replace(/\D/g, "")) || null : null })}
            value={input.exchangeOrderID ?? ""}
          />
        </Field>
        <Field className="sm:col-span-2" htmlFor="issue-note" label="Add a note" optional>
          <Textarea className="min-h-16" id="issue-note" onChange={(event) => update({ note: event.target.value })} placeholder="e.g. Courier picked up the old item today" value={input.note} />
        </Field>
        {issue.history.length > 0 && (
          <ol className="grid gap-2 border-t border-line pt-3 text-xs sm:col-span-2">
            {[...issue.history].reverse().map((entry, index) => (
              <li className="flex gap-2" key={index}>
                <Badge tone={issueStatusMeta[entry.status].tone}>{issueStatusMeta[entry.status].label}</Badge>
                <span className="text-muted">
                  {entry.note && <span className="text-brand-ink">{entry.note} · </span>}
                  {entry.by} · {formatDate(entry.at, true)}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Modal>
  );
}
