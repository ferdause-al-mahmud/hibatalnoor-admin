"use client";

import { useState } from "react";
import { Pencil, Plus, ReceiptText, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Field, Input, PrefixInput, Select, Textarea } from "@/components/ui/Field";
import { ConfirmButton, Modal, useAction } from "@/components/ui/client";
import { EmptyState } from "@/components/ui/Page";
import { Table, Td, Th, Tr } from "@/components/ui/Table";
import { deleteExpense, saveExpense, type ExpenseInput } from "@/lib/actions/expenses";
import { formatDate, formatTaka } from "@/lib/format";

export type ExpenseRow = ExpenseInput & { id: string; createdBy: string };

export function ExpenseManager({
  expenses,
  categories,
  methods,
  today,
  isAdmin,
}: {
  expenses: ExpenseRow[];
  categories: readonly string[];
  methods: readonly string[];
  /** yyyy-mm-dd in Dhaka time, the default date for a new expense. */
  today: string;
  isAdmin: boolean;
}) {
  const [editing, setEditing] = useState<{ id: string | null; input: ExpenseInput } | null>(null);
  const blank: ExpenseInput = { date: today, category: categories[0], amount: 0, paidTo: "", method: "Cash", note: "" };

  return (
    <>
      <div className="mb-4 flex justify-end">
        <Button onClick={() => setEditing({ id: null, input: blank })}>
          <Plus /> Add expense
        </Button>
      </div>
      <Card>
        {expenses.length === 0 ? (
          <EmptyState description="Record ads, salaries, packaging and other costs to see your real profit." icon={<ReceiptText />} title="No expenses this month" />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Date</Th>
                <Th>Category</Th>
                <Th>Paid to</Th>
                <Th>Method</Th>
                <Th className="text-right">Amount</Th>
                <Th>Note</Th>
                <Th className="w-0" />
              </tr>
            </thead>
            <tbody>
              {expenses.map((expense) => (
                <Tr key={expense.id}>
                  <Td className="whitespace-nowrap text-xs">{formatDate(expense.date)}</Td>
                  <Td className="font-semibold">{expense.category}</Td>
                  <Td>{expense.paidTo || <span className="text-muted">—</span>}</Td>
                  <Td className="text-xs">{expense.method}</Td>
                  <Td className="text-right font-semibold tabular-nums">{formatTaka(expense.amount)}</Td>
                  <Td className="max-w-64 text-xs text-muted">
                    <span className="line-clamp-2">{expense.note}</span>
                    {expense.createdBy && <span className="block text-[11px]">by {expense.createdBy}</span>}
                  </Td>
                  <Td>
                    <div className="flex justify-end gap-1">
                      <Button aria-label="Edit" onClick={() => setEditing({ id: expense.id, input: expense })} size="icon" variant="ghost">
                        <Pencil />
                      </Button>
                      {isAdmin && (
                        <ConfirmButton action={() => deleteExpense(expense.id)} aria-label="Delete" size="icon" title={`Delete this ${formatTaka(expense.amount)} expense?`}>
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
      {editing && <ExpenseDialog categories={categories} editing={editing} methods={methods} onClose={() => setEditing(null)} />}
    </>
  );
}

function ExpenseDialog({
  editing,
  categories,
  methods,
  onClose,
}: {
  editing: { id: string | null; input: ExpenseInput };
  categories: readonly string[];
  methods: readonly string[];
  onClose: () => void;
}) {
  const [input, setInput] = useState(editing.input);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { pending, run } = useAction();
  const update = (patch: Partial<ExpenseInput>) => setInput((current) => ({ ...current, ...patch }));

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
                  const result = await saveExpense(input, editing.id);
                  if (!result.ok) setErrors(result.fieldErrors ?? {});
                  return result;
                },
                { onSuccess: onClose },
              )
            }
          >
            Save expense
          </Button>
        </>
      }
      onClose={onClose}
      open
      title={editing.id ? "Edit expense" : "Add expense"}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field error={errors.date} htmlFor="expense-date" label="Date">
          <Input id="expense-date" onChange={(event) => update({ date: event.target.value })} type="date" value={input.date} />
        </Field>
        <Field error={errors.amount} htmlFor="expense-amount" label="Amount">
          <PrefixInput autoFocus id="expense-amount" min={0} onChange={(event) => update({ amount: Number(event.target.value) })} prefix="৳" type="number" value={input.amount || ""} />
        </Field>
        <Field error={errors.category} htmlFor="expense-category" label="Category">
          <Select id="expense-category" onChange={(event) => update({ category: event.target.value })} value={input.category}>
            {[...new Set([...categories, input.category])].map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </Select>
        </Field>
        <Field htmlFor="expense-method" label="Paid with">
          <Select id="expense-method" onChange={(event) => update({ method: event.target.value })} value={input.method}>
            {[...new Set([...methods, input.method])].map((method) => (
              <option key={method} value={method}>
                {method}
              </option>
            ))}
          </Select>
        </Field>
        <Field className="sm:col-span-2" htmlFor="expense-paid-to" label="Paid to" optional>
          <Input id="expense-paid-to" onChange={(event) => update({ paidTo: event.target.value })} placeholder="Meta Ads, Steadfast, packaging supplier…" value={input.paidTo} />
        </Field>
        <Field className="sm:col-span-2" htmlFor="expense-note" label="Note" optional>
          <Textarea className="min-h-16" id="expense-note" onChange={(event) => update({ note: event.target.value })} value={input.note} />
        </Field>
      </div>
    </Modal>
  );
}
