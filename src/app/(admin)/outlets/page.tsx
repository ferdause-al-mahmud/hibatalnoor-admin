import type { Metadata } from "next";
import { OutletManager, type OutletRow } from "@/components/store/OutletManager";
import { PageHeader } from "@/components/ui/Page";
import { requireStaffPage } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db";
import { Outlet } from "@/lib/models/Outlet";

export const metadata: Metadata = { title: "Outlets" };

export default async function OutletsPage() {
  await requireStaffPage({ adminOnly: true });
  await connectToDatabase();
  const outlets = await Outlet.find().sort({ sortOrder: 1, createdAt: 1 }).lean();
  const rows: OutletRow[] = outlets.map((outlet) => ({
    id: String(outlet._id),
    name: outlet.name,
    address: outlet.address,
    city: outlet.city,
    phone: outlet.phone,
    hours: outlet.hours,
    mapUrl: outlet.mapUrl,
    image: outlet.image || null,
    isActive: outlet.isActive,
  }));

  return (
    <>
      <PageHeader description="Your physical shops, listed on the storefront's Store locator page in this order." title="Outlets" />
      <OutletManager outlets={rows} />
    </>
  );
}
