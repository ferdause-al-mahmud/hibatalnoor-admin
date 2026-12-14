import type { Metadata } from "next";
import { IssueManager, type IssueRow } from "@/components/issues/IssueManager";
import { Card } from "@/components/ui/Card";
import { PageHeader, withParams } from "@/components/ui/Page";
import { LinkTabs } from "@/components/ui/Tabs";
import { requireStaffPage } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db";
import { ISSUE_RESOLUTIONS, ISSUE_STATUSES, ISSUE_TYPES, issueStatusMeta, type IssueStatus } from "@/lib/issue-meta";
import { ReturnIssue } from "@/lib/models/ReturnIssue";

export const metadata: Metadata = { title: "Returns & issues" };

export default async function ReturnsPage({ searchParams }: PageProps<"/returns">) {
  const user = await requireStaffPage();
  const params = await searchParams;
  const statusParam = typeof params.status === "string" ? params.status : undefined;
  const status = statusParam === "all" ? null : (ISSUE_STATUSES.find((value) => value === statusParam) ?? "open");
  const orderParam = typeof params.order === "string" ? Number(params.order) : NaN;

  await connectToDatabase();
  const filter: Record<string, unknown> = {};
  if (status) filter.status = status;
  if (Number.isInteger(orderParam)) filter.orderID = orderParam;
  const [issues, counts] = await Promise.all([
    ReturnIssue.find(filter).sort({ createdAt: -1 }).limit(200).lean(),
    ReturnIssue.aggregate<{ _id: IssueStatus; count: number }>([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
  ]);
  const countOf = Object.fromEntries(counts.map(({ _id, count }) => [_id, count])) as Partial<Record<IssueStatus, number>>;
  const rows: IssueRow[] = issues.map((issue) => ({
    id: String(issue._id),
    orderID: issue.orderID,
    customerName: issue.customerName,
    phone: issue.phone,
    type: issue.type,
    description: issue.description,
    status: issue.status,
    resolution: issue.resolution,
    refundAmount: issue.refundAmount,
    exchangeOrderID: issue.exchangeOrderID ?? null,
    createdBy: issue.createdBy,
    createdAt: issue.createdAt.toISOString(),
    history: issue.history.map((entry) => ({ status: entry.status, note: entry.note ?? "", by: entry.by ?? "", at: entry.at.toISOString() })),
  }));

  return (
    <>
      <PageHeader
        description="Customer complaints after delivery — wrong size, damaged or wrong items, refund requests — tracked until they're resolved. Size exchanges are created from the order."
        title="Returns & issues"
      />
      <Card className="mb-4">
        <div className="px-5 pt-1">
          <LinkTabs
            active={status ?? "all"}
            tabs={[
              ...ISSUE_STATUSES.map((value) => ({
                value,
                label: issueStatusMeta[value].label,
                count: countOf[value] ?? 0,
                href: withParams("/returns", {}, { status: value === "open" ? undefined : value }),
              })),
              { value: "all", label: "All", href: "/returns?status=all" },
            ]}
          />
        </div>
      </Card>
      <IssueManager isAdmin={user.role === "admin"} issues={rows} resolutions={ISSUE_RESOLUTIONS} statuses={ISSUE_STATUSES} types={ISSUE_TYPES} />
    </>
  );
}
