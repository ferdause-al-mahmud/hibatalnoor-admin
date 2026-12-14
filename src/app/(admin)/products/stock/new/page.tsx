import type { Metadata } from "next";
import { StockEntryForm } from "@/components/stock/StockEntryForm";
import { PageHeader } from "@/components/ui/Page";
import { requireStaffPage } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db";
import { Product, type ProductDocument } from "@/lib/models/Product";
import type { StockProduct } from "@/lib/stock-entry";
import { STOCK_ENTRY_TYPES, variantLabel } from "@/lib/store-definitions";

export const metadata: Metadata = { title: "Stock entry" };

export default async function StockEntryPage({ searchParams }: PageProps<"/products/stock/new">) {
  await requireStaffPage();
  const params = await searchParams;
  const productId = typeof params.product === "string" ? params.product : null;
  const type = STOCK_ENTRY_TYPES.find((value) => value === params.type) ?? "stock-in";

  await connectToDatabase();
  // Hidden products too: stock often arrives before a product goes on sale.
  const stored = await Product.find({}).sort({ name: 1 }).lean<(ProductDocument & { _id: string })[]>();
  const products: StockProduct[] = stored.map((product) => ({
    id: product._id,
    name: product.name,
    image: product.images[0] ?? null,
    costPrice: product.costPrice ?? null,
    stock: product.stock,
    isActive: product.isActive ?? true,
    variants: product.variants.map((variant) => ({
      id: String((variant as { _id?: unknown })._id),
      label: variantLabel(variant.options),
      sku: variant.sku ?? "",
      stock: variant.stock,
      isActive: variant.isActive ?? true,
    })),
  }));

  return (
    <>
      <PageHeader
        back={{ href: "/products/stock", label: "Stock" }}
        description="Receive stock from a supplier, take out damaged or lost stock, or correct the numbers after a count. Each entry is saved as a numbered receipt and in the stock history."
        title="Stock entry"
      />
      <StockEntryForm initialProductId={productId} initialType={type} products={products} />
    </>
  );
}
