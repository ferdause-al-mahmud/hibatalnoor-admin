import type { Metadata } from "next";
import { InquiryList, type InquiryRow } from "@/components/store/InquiryList";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/Page";
import { LinkTabs } from "@/components/ui/Tabs";
import { requireStaffPage } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db";
import { Inquiry } from "@/lib/models/Inquiry";
import { INQUIRY_TYPES, type InquiryType } from "@/lib/store-definitions";

export const metadata: Metadata = { title: "Inquiries" };

const TABS: { value: "open" | InquiryType | "closed"; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "partner", label: "Partner / invest" },
  { value: "contact", label: "Contact" },
  { value: "wholesale", label: "Wholesale" },
  { value: "newsletter", label: "Email sign-ups" },
  { value: "closed", label: "Closed" },
];

export default async function InquiriesPage({ searchParams }: PageProps<"/inquiries">) {
  const user = await requireStaffPage();
  const { tab: tabParam } = await searchParams;
  const tab = TABS.find((item) => item.value === tabParam)?.value ?? "open";
  const filter: Record<string, unknown> =
    tab === "open"
      ? { status: { $ne: "closed" }, type: { $ne: "newsletter" } }
      : tab === "closed"
        ? { status: "closed" }
        : { type: tab, status: { $ne: "closed" } };

  await connectToDatabase();
  const [inquiries, newCount] = await Promise.all([
    Inquiry.find(filter).sort({ createdAt: -1 }).limit(200).lean(),
    Inquiry.countDocuments({ status: "new", type: { $ne: "newsletter" } }),
  ]);
  const rows: InquiryRow[] = inquiries.map((inquiry) => ({
    id: String(inquiry._id),
    type: (INQUIRY_TYPES as readonly string[]).includes(inquiry.type) ? (inquiry.type as InquiryType) : "contact",
    name: inquiry.name,
    phone: inquiry.phone,
    email: inquiry.email ?? "",
    amount: inquiry.amount ?? null,
    occupation: inquiry.occupation ?? "",
    city: inquiry.city ?? "",
    message: inquiry.message ?? "",
    status: inquiry.status,
    staffNote: inquiry.staffNote ?? "",
    createdAt: inquiry.createdAt.toISOString(),
  }));

  return (
    <>
      <PageHeader
        description={`Messages from the storefront's Partner with us (investment) and Contact forms, and footer email sign-ups. ${newCount} new.`}
        title="Inquiries"
      />
      <Card className="mb-4">
        <div className="px-5 pt-1">
          <LinkTabs active={tab} tabs={TABS.map((item) => ({ ...item, href: item.value === "open" ? "/inquiries" : `/inquiries?tab=${item.value}` }))} />
        </div>
      </Card>
      <InquiryList inquiries={rows} isAdmin={user.role === "admin"} />
    </>
  );
}
