import type { Metadata } from "next";
import { ProductForm } from "@/components/products/ProductForm";
import { PageHeader } from "@/components/ui/Page";
import { requireStaffPage } from "@/lib/auth/session";
import { getAttributePresets, getCategoryOptions } from "@/lib/data/catalog";
import { emptyProduct } from "@/lib/product-input";
import { toProductType } from "@/lib/store-definitions";

export const metadata: Metadata = { title: "Add product" };

export default async function NewProductPage({ searchParams }: PageProps<"/products/new">) {
  await requireStaffPage();
  const { type } = await searchParams;
  const [categories, presets] = await Promise.all([getCategoryOptions(), getAttributePresets()]);
  const initial = emptyProduct(toProductType(type));

  return (
    <>
      <PageHeader
        back={{ href: "/products", label: "All products" }}
        description="Choose clothing, attar or accessories; the form suggests the right details and options for each."
        title="Add product"
      />
      <ProductForm categories={categories} initial={initial} originalId={null} presets={presets} />
    </>
  );
}
