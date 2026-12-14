"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowDownToLine, ArrowUpFromLine, ClipboardCheck, PackagePlus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Field, Input, PrefixInput, Select, Textarea } from "@/components/ui/Field";
import { EmptyState } from "@/components/ui/Page";
import { StockChange } from "@/components/stock/StockChange";
import { createStockReceipt } from "@/lib/actions/stock";
import { cn } from "@/lib/cn";
import { formatTaka } from "@/lib/format";
import { stockEntryLabels, todayInDhaka, type StockProduct } from "@/lib/stock-entry";
import { STOCK_ENTRY_TYPES, STOCK_OUT_REASONS, type StockEntryType } from "@/lib/store-definitions";

const TYPE_ICONS = { "stock-in": ArrowDownToLine, "stock-out": ArrowUpFromLine, count: ClipboardCheck };
const TYPE_HINTS: Record<StockEntryType, string> = {
  "stock-in": "New stock arrived. The quantities are added.",
  "stock-out": "Damaged, lost or given away. The quantities are taken out.",
  count: "You counted the shelf. Each option is set to the number counted.",
};

const lineKey = (productId: string, variantId: string | null) => `${productId}:${variantId ?? ""}`;

/** Rows to fill for a product: one per option, or one for a product without options. */
function rowsOf(product: StockProduct) {
  return product.variants.length
    ? product.variants.map((variant) => ({ variantId: variant.id, label: variant.label, sku: variant.sku, stock: variant.stock, isActive: variant.isActive }))
    : [{ variantId: null, label: "No options", sku: product.id, stock: product.stock, isActive: true }];
}

export function StockEntryForm({
  products,
  initialProductId,
  initialType,
}: {
  products: StockProduct[];
  initialProductId: string | null;
  initialType: StockEntryType;
}) {
  const router = useRouter();
  const [saving, startSaving] = useTransition();
  const [type, setType] = useState<StockEntryType>(initialType);
  const [date, setDate] = useState(todayInDhaka);
  const [supplier, setSupplier] = useState("");
  const [reference, setReference] = useState("");
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [picked, setPicked] = useState<string[]>(() =>
    initialProductId && products.some((product) => product.id === initialProductId) ? [initialProductId] : [],
  );
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [unitCosts, setUnitCosts] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const byId = new Map(products.map((product) => [product.id, product]));
  const results = query.trim()
    ? products
        .filter((product) => !picked.includes(product.id))
        .filter((product) => `${product.name} ${product.id} ${product.variants.map((variant) => variant.sku).join(" ")}`.toLowerCase().includes(query.trim().toLowerCase()))
        .slice(0, 8)
    : [];
  const labels = stockEntryLabels[type];

  /** The change a row's input makes, or null when it's left empty. */
  const changeOf = (key: string, stock: number) => {
    const raw = quantities[key];
    if (raw === undefined || raw === "") return null;
    const value = Number(raw);
    if (!Number.isInteger(value) || value < 0) return null;
    return type === "stock-in" ? value : type === "stock-out" ? -value : value - stock;
  };

  const filled = picked.flatMap((productId) => {
    const product = byId.get(productId);
    if (!product) return [];
    return rowsOf(product)
      .map((row) => ({ productId, row, key: lineKey(productId, row.variantId) }))
      .filter(({ key }) => quantities[key] !== undefined && quantities[key] !== "");
  });
  const netChange = filled.reduce((sum, { key, row }) => sum + (changeOf(key, row.stock) ?? 0), 0);
  const totalCost =
    type === "stock-in"
      ? filled.reduce((sum, { key, productId, row }) => {
          const cost = unitCosts[productId] === undefined ? byId.get(productId)?.costPrice : Number(unitCosts[productId]);
          return sum + (Number.isFinite(cost) ? (cost as number) : 0) * Math.max(0, changeOf(key, row.stock) ?? 0);
        }, 0)
      : 0;

  const addProduct = (product: StockProduct) => {
    setPicked((current) => [...current, product.id]);
    setQuery("");
  };

  const removeProduct = (productId: string) => {
    setPicked((current) => current.filter((id) => id !== productId));
    setQuantities((current) => Object.fromEntries(Object.entries(current).filter(([key]) => !key.startsWith(`${productId}:`))));
  };

  const fillAll = (product: StockProduct, value: string) =>
    setQuantities((current) => ({
      ...current,
      ...Object.fromEntries(rowsOf(product).map((row) => [lineKey(product.id, row.variantId), value])),
    }));

  const save = () =>
    startSaving(async () => {
      const lines = filled.map(({ productId, row, key }) => ({ productId, variantId: row.variantId, quantity: Number(quantities[key]) }));
      const result = await createStockReceipt({
        type,
        date,
        supplier,
        reference,
        reason,
        note,
        lines,
        unitCosts: Object.fromEntries(
          Object.entries(unitCosts)
            .filter(([productId]) => picked.includes(productId))
            .map(([productId, value]) => [productId, value === "" ? null : Number(value)]),
        ),
      });
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        toast.error(result.error);
        return;
      }
      toast.success(`Saved as receipt SR-${result.data}`);
      router.push(`/products/stock/receipts/${result.data}`);
    });

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="grid min-w-0 gap-6">
        <Card>
          <CardHeader title="1. What happened" />
          <CardBody className="grid gap-4">
            <div className="grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Kind of entry">
              {STOCK_ENTRY_TYPES.map((value) => {
                const Icon = TYPE_ICONS[value];
                const selected = value === type;
                return (
                  <button
                    aria-checked={selected}
                    className={cn(
                      "flex items-start gap-3 rounded-xl border p-3 text-left transition-colors",
                      selected ? "border-brand-primary bg-brand-primary/5" : "border-line hover:border-brand-primary/50",
                    )}
                    key={value}
                    onClick={() => {
                      setType(value);
                      setErrors({});
                    }}
                    role="radio"
                    type="button"
                  >
                    <Icon aria-hidden="true" className={cn("mt-0.5 size-5 shrink-0", selected ? "text-brand-primary" : "text-muted")} />
                    <span>
                      <span className="block text-sm font-semibold text-brand-ink">{stockEntryLabels[value].verb}</span>
                      <span className="block text-xs text-muted">{TYPE_HINTS[value]}</span>
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field error={errors.date} htmlFor="entry-date" label="Date">
                <Input id="entry-date" max={todayInDhaka()} onChange={(event) => setDate(event.target.value)} type="date" value={date} />
              </Field>
              {type === "stock-in" && (
                <Field htmlFor="entry-supplier" label="Supplier" optional>
                  <Input id="entry-supplier" maxLength={200} onChange={(event) => setSupplier(event.target.value)} placeholder="e.g. Al-Noor Textiles, Narayanganj" value={supplier} />
                </Field>
              )}
              {type === "stock-in" && (
                <Field hint="The supplier's invoice or challan number." htmlFor="entry-reference" label="Reference no." optional>
                  <Input id="entry-reference" maxLength={100} onChange={(event) => setReference(event.target.value)} placeholder="e.g. INV-2207" value={reference} />
                </Field>
              )}
              {type === "stock-out" && (
                <Field error={errors.reason} htmlFor="entry-reason" label="Reason">
                  <Select id="entry-reason" onChange={(event) => setReason(event.target.value)} value={reason}>
                    <option value="">Choose a reason</option>
                    {STOCK_OUT_REASONS.map((value) => (
                      <option key={value} value={value}>
                        {value}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
            </div>
            <Field error={errors.note} htmlFor="entry-note" label="Note" optional={!(type === "stock-out" && reason === "Other")}>
              <Textarea className="min-h-20" id="entry-note" maxLength={1000} onChange={(event) => setNote(event.target.value)} placeholder="Anything worth keeping with this receipt" value={note} />
            </Field>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            description={type === "count" ? "Enter the number counted for each option. Leave an option empty to skip it." : `Enter how many to ${labels.quantity.toLowerCase()} for each option. Leave an option empty to skip it.`}
            title="2. Products"
          />
          <CardBody className="grid gap-4">
            <div className="relative">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" />
              <Input aria-label="Search products" className="pl-9" onChange={(event) => setQuery(event.target.value)} placeholder="Search by name, code or SKU to add" value={query} />
              {results.length > 0 && (
                <ul className="absolute inset-x-0 top-11 z-10 max-h-80 overflow-y-auto rounded-lg border border-line bg-surface shadow-pop">
                  {results.map((product) => (
                    <li key={product.id}>
                      <button className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-surface-muted" onClick={() => addProduct(product)} type="button">
                        <span className="relative size-9 shrink-0 overflow-hidden rounded-md border border-line bg-surface-muted">
                          {product.image && <Image alt="" className="object-cover" fill sizes="36px" src={product.image} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{product.name}</span>
                          <span className="text-xs text-muted">
                            {product.id} · {product.variants.length ? `${product.variants.length} options` : "no options"}
                            {!product.isActive && " · hidden"}
                          </span>
                        </span>
                        <span className="text-xs text-muted">{product.stock} in stock</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {errors.lines && <p className="text-xs text-bad">{errors.lines}</p>}

            {picked.length === 0 ? (
              <EmptyState className="py-8" description="Search above to add the products on this receipt." icon={<PackagePlus />} title="No products yet" />
            ) : (
              picked.map((productId) => {
                const product = byId.get(productId);
                if (!product) return null;
                return (
                  <div className="overflow-hidden rounded-xl border border-line" key={productId}>
                    <div className="flex flex-wrap items-center gap-3 border-b border-line bg-surface-muted px-3 py-2.5">
                      <span className="relative size-10 shrink-0 overflow-hidden rounded-md border border-line bg-surface">
                        {product.image && <Image alt="" className="object-cover" fill sizes="40px" src={product.image} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-brand-ink">{product.name}</span>
                        <span className="text-xs text-muted">
                          {product.id}
                          {!product.isActive && " · hidden from the store"}
                        </span>
                      </span>
                      {type === "stock-in" && (
                        <label className="flex items-center gap-2 text-xs text-muted">
                          Unit cost
                          <span className="w-28">
                            <PrefixInput
                              aria-invalid={Boolean(errors[`cost.${productId}`])}
                              className="h-8 text-xs"
                              min={0}
                              onChange={(event) => setUnitCosts((current) => ({ ...current, [productId]: event.target.value }))}
                              placeholder={product.costPrice === null ? "—" : String(product.costPrice)}
                              prefix="৳"
                              type="number"
                              value={unitCosts[productId] ?? (product.costPrice === null ? "" : String(product.costPrice))}
                            />
                          </span>
                        </label>
                      )}
                      <Button aria-label={`Remove ${product.name}`} onClick={() => removeProduct(productId)} size="icon" variant="danger-ghost">
                        <Trash2 />
                      </Button>
                    </div>

                    <table className="w-full text-sm">
                      <thead>
                        <tr className="text-left text-[11px] font-bold uppercase tracking-[0.06em] text-muted">
                          <th className="px-3 py-2">Option</th>
                          <th className="px-3 py-2 text-right">In stock</th>
                          <th className="px-3 py-2 text-right">{labels.quantity}</th>
                          <th className="px-3 py-2 text-right">After</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rowsOf(product).map((row) => {
                          const key = lineKey(productId, row.variantId);
                          const change = changeOf(key, row.stock);
                          const error = errors[`line.${key}`];
                          const after = change === null ? null : row.stock + change;
                          return (
                            <tr className="border-t border-line" key={key}>
                              <td className="px-3 py-2">
                                <span className="font-semibold text-brand-ink">{row.label}</span>
                                <span className="block text-xs text-muted">
                                  {row.sku || "—"}
                                  {!row.isActive && " · hidden"}
                                </span>
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums text-muted">{row.stock}</td>
                              <td className="px-3 py-2 text-right">
                                <input
                                  aria-invalid={Boolean(error) || (after !== null && after < 0)}
                                  aria-label={`${labels.quantity} ${product.name} ${row.label}`}
                                  className="h-8 w-20 rounded-md border border-line-strong bg-surface px-2 text-right text-sm tabular-nums outline-none focus:border-brand-primary aria-invalid:border-bad"
                                  min={0}
                                  onChange={(event) => setQuantities((current) => ({ ...current, [key]: event.target.value }))}
                                  placeholder={type === "count" ? String(row.stock) : "0"}
                                  step={1}
                                  title={error}
                                  type="number"
                                  value={quantities[key] ?? ""}
                                />
                              </td>
                              <td className="px-3 py-2 text-right tabular-nums">
                                {after === null ? (
                                  <span className="text-subtle">—</span>
                                ) : after < 0 ? (
                                  <span className="text-xs font-semibold text-bad">Only {row.stock} in stock</span>
                                ) : (
                                  <span>
                                    <span className="font-semibold text-brand-ink">{after}</span>{" "}
                                    <span className="text-xs">
                                      (<StockChange value={change ?? 0} />)
                                    </span>
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    {product.variants.length > 1 && (
                      <div className="flex items-center justify-end gap-2 border-t border-line px-3 py-2 text-xs text-muted">
                        Same for every option
                        <input
                          aria-label={`Same quantity for every option of ${product.name}`}
                          className="h-7 w-20 rounded-md border border-line-strong bg-surface px-2 text-right text-xs outline-none focus:border-brand-primary"
                          min={0}
                          onChange={(event) => fillAll(product, event.target.value)}
                          placeholder="—"
                          type="number"
                        />
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </CardBody>
        </Card>
      </div>

      <aside className="xl:sticky xl:top-6">
        <Card>
          <CardHeader title="Receipt" />
          <CardBody className="grid gap-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted">Type</span>
              <Badge tone={type === "stock-in" ? "good" : type === "stock-out" ? "bad" : "info"}>{labels.title}</Badge>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Lines</span>
              <span className="font-semibold">{filled.length}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted">Units</span>
              <StockChange value={netChange} />
            </div>
            {type === "stock-in" && totalCost > 0 && (
              <div className="flex items-center justify-between">
                <span className="text-muted">Total cost</span>
                <span className="font-semibold">{formatTaka(totalCost)}</span>
              </div>
            )}
            <Button className="mt-2 w-full" disabled={filled.length === 0} loading={saving} onClick={save}>
              Save receipt
            </Button>
            <p className="text-xs text-muted">Saved with a receipt number, your name and the time. It shows in the stock history and can be printed.</p>
          </CardBody>
        </Card>
      </aside>
    </div>
  );
}
