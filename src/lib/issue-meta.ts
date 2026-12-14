// Return & complaint issue options. Client-safe (no server imports), used by the model, the page
// and the issue forms.
import type { BadgeTone } from "@/components/ui/Badge";

export const ISSUE_TYPES = ["Size exchange", "Damaged", "Wrong item", "Missing item", "Quality", "Refund request", "Late delivery", "Other"] as const;
export const ISSUE_STATUSES = ["open", "in-progress", "resolved", "rejected"] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];
export const ISSUE_RESOLUTIONS = ["Exchanged", "Refunded", "Partial refund", "Replaced", "Store credit", "No action", "Other"] as const;

export const issueStatusMeta: Record<IssueStatus, { label: string; tone: BadgeTone }> = {
  open: { label: "Open", tone: "warn" },
  "in-progress": { label: "In progress", tone: "info" },
  resolved: { label: "Resolved", tone: "good" },
  rejected: { label: "Rejected", tone: "neutral" },
};
