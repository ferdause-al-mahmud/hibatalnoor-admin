import type { Metadata } from "next";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { ExpenseManager, type ExpenseRow } from "@/components/finance/ExpenseManager";
import { ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/Page";
import { requireStaffPage } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db";
import { formatTaka } from "@/lib/format";
import { EXPENSE_CATEGORIES, EXPENSE_METHODS, Expense } from "@/lib/models/Expense";
import { dhakaDate, dhakaMonth, monthRange, shiftMonth } from "@/lib/period";

export const metadata: Metadata = { title: "Expenses" };

export default async function ExpensesPage({ searchParams }: PageProps<"/expenses">) {
  const user = await requireStaffPage();
  const { month: monthParam } = await searchParams;
  const { month, from, to, label } = monthRange(typeof monthParam === "string" ? monthParam : undefined);

  await connectToDatabase();
  const [expenses, byCategory, previous] = await Promise.all([
    Expense.find({ date: { $gte: from, $lt: to } }).sort({ date: -1, createdAt: -1 }).lean(),
    Expense.aggregate<{ _id: string; total: number }>([
      { $match: { date: { $gte: from, $lt: to } } },
      { $group: { _id: "$category", total: { $sum: "$amount" } } },
      { $sort: { total: -1 } },
    ]),
    (() => {
      const prev = monthRange(shiftMonth(month, -1));
      return Expense.aggregate<{ total: number }>([
        { $match: { date: { $gte: prev.from, $lt: prev.to } } },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]);
    })(),
  ]);
  const total = byCategory.reduce((sum, row) => sum + row.total, 0);
  const previousTotal = previous[0]?.total ?? 0;
  const rows: ExpenseRow[] = expenses.map((expense) => ({
    id: String(expense._id),
    date: dhakaDate(expense.date),
    category: expense.category,
    amount: expense.amount,
    paidTo: expense.paidTo,
    method: expense.method,
    note: expense.note,
    createdBy: expense.createdBy,
  }));
  const isCurrent = month === dhakaMonth();

  return (
    <>
      <PageHeader
        actions={
          <div className="flex items-center gap-1">
            <ButtonLink aria-label="Previous month" href={`/expenses?month=${shiftMonth(month, -1)}`} size="icon" variant="ghost">
              <ChevronLeft />
            </ButtonLink>
            <span className="min-w-32 text-center text-sm font-semibold text-brand-ink">{label}</span>
            <ButtonLink aria-label="Next month" className={isCurrent ? "pointer-events-none opacity-40" : ""} href={`/expenses?month=${shiftMonth(month, 1)}`} size="icon" variant="ghost">
              <ChevronRight />
            </ButtonLink>
          </div>
        }
        description="Money spent running the shop. Reports subtract it from gross profit to show what you actually earned."
        title="Expenses"
      />

      <div className="mb-6 grid gap-4 md:grid-cols-[260px_minmax(0,1fr)]">
        <Card className="p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Spent in {label}</p>
          <p className="mt-2 text-3xl font-bold tracking-tight text-brand-ink tabular-nums">{formatTaka(total)}</p>
          <p className="mt-1 text-xs text-muted">
            {previousTotal ? `${formatTaka(previousTotal)} the month before` : "Nothing recorded the month before"}
          </p>
        </Card>
        <Card className="p-5">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.08em] text-muted">By category</p>
          {byCategory.length === 0 ? (
            <p className="text-sm text-muted">No expenses yet.</p>
          ) : (
            <ul className="grid gap-2">
              {byCategory.map((row) => (
                <li className="grid grid-cols-[160px_minmax(0,1fr)_90px] items-center gap-3 text-sm" key={row._id}>
                  <span className="truncate font-semibold text-brand-ink">{row._id}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-surface-muted">
                    <span className="block h-full rounded-full bg-brand-primary" style={{ width: `${Math.max(3, (row.total / total) * 100)}%` }} />
                  </span>
                  <span className="text-right tabular-nums">{formatTaka(row.total)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <ExpenseManager
        categories={EXPENSE_CATEGORIES}
        expenses={rows}
        isAdmin={user.role === "admin"}
        methods={EXPENSE_METHODS}
        today={isCurrent ? dhakaDate() : `${month}-01`}
      />
    </>
  );
}
