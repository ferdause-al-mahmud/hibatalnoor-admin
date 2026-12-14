// Constants and helpers shared by the storefront, its API routes and the admin panel.
// No server imports, so client components can use them too.
// Identical in customer/lib/store-definitions.ts — change both together.

/** What kind of goods a product is. Decides which details the admin form asks for. */
export const PRODUCT_TYPES = ["clothing", "attar", "accessories"] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];
export const DEFAULT_PRODUCT_TYPE: ProductType = "clothing";

export const productTypeLabels: Record<ProductType, string> = {
  clothing: "Clothing",
  attar: "Attar & perfume oil",
  accessories: "Accessories",
};

/** A stored product type, or the default for older/unknown values. */
export function toProductType(value: unknown): ProductType {
  return (PRODUCT_TYPES as readonly string[]).includes(value as string) ? (value as ProductType) : DEFAULT_PRODUCT_TYPE;
}

/**
 * How a customer pays. Cash on delivery is always offered; bKash is switched on and off by the
 * admin (Settings → Payments). With bKash the customer sends money to the store's number and
 * enters the transaction ID; staff verify it and mark the order paid.
 */
export const PAYMENT_METHODS = ["cash", "bkash"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const paymentMethodLabels: Record<PaymentMethod, string> = {
  cash: "Cash on delivery",
  bkash: "bKash",
};

export const BKASH_ACCOUNT_TYPES = ["personal", "agent", "merchant"] as const;
export type BkashAccountType = (typeof BKASH_ACCOUNT_TYPES)[number];

/** What the customer does in the bKash app for each kind of account. */
export const bkashActionLabels: Record<BkashAccountType, string> = {
  personal: "Send Money",
  agent: "Cash Out",
  merchant: "Payment",
};

/** bKash transaction IDs are 8–12 capital letters and digits, e.g. "BGH4K7PXQ2". */
export function normalizeTrxId(value: string) {
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

export function isBkashTrxId(value: string) {
  return /^[A-Z0-9]{8,12}$/.test(value);
}

// Storefront text used until the admin saves its own (Store content). Shared so the admin can show
// what the storefront falls back to.
export const DEFAULT_FAQS: { question: string; answer: string }[] = [
  {
    question: "How long does delivery take?",
    answer: "Inside Dhaka we deliver in 1–2 working days. Outside Dhaka it takes 3–4 working days through our courier partners.",
  },
  {
    question: "Do you offer cash on delivery?",
    answer: "Yes. Cash on delivery is available all over Bangladesh. You can check the parcel in front of the delivery person before paying.",
  },
  {
    question: "Can I pay with bKash?",
    answer: "When bKash is available you'll see it at checkout. Send the amount to our bKash number, enter the transaction ID, and we'll confirm your payment.",
  },
  {
    question: "Can I exchange a product if the size doesn't fit?",
    answer: "Yes. Contact us within 3 days of delivery for a size exchange. The item must be unused, unwashed and have its tags. The customer pays the delivery charge for exchanges.",
  },
  {
    question: "How do I choose the right size?",
    answer: "Every clothing product has a size guide on its page. Not sure? Message us on WhatsApp or Messenger with your height and weight and we'll suggest a size.",
  },
  {
    question: "Are your attars alcohol-free?",
    answer: "Yes. All of our attars are concentrated perfume oils with no alcohol, suitable for salah.",
  },
];

export const DEFAULT_MISSION = {
  title: "Faith in every choice",
  body: "Hibatalnoor — “a gift of light” — makes modest, comfortable menswear and pure attar for everyday life. We source honestly, price fairly and stand behind every piece, so what you wear reflects what you believe.",
  vision:
    "To be the most trusted home for modest Muslim lifestyle in Bangladesh — clothing and fragrance that are beautiful, affordable and made the halal way, from sourcing to doorstep.",
};

export const DEFAULT_PARTNER_BLOCK = {
  title: "Grow with Hibatalnoor",
  text: "Invest in a halal, profit-sharing (mudarabah) partnership and grow with us. Tell us about yourself and our team will get back to you.",
};

/** Messages sent from the storefront's forms (Partner with us, Contact, Wholesale, footer email sign-up). */
export const INQUIRY_TYPES = ["partner", "contact", "wholesale", "newsletter"] as const;
export type InquiryType = (typeof INQUIRY_TYPES)[number];

export const INQUIRY_STATUSES = ["new", "contacted", "closed"] as const;
export type InquiryStatus = (typeof INQUIRY_STATUSES)[number];

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
  "returned",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/**
 * Statuses whose items are back on the shelf. Moving an order into one puts its items back once;
 * moving it out again (reopening) takes them out of stock again.
 */
export const RESTOCKING_STATUSES: OrderStatus[] = ["cancelled", "returned"];

/** Why a product's stock changed. Every change is recorded in the stock history (StockMovement). */
export const STOCK_REASONS = [
  "initial",
  "order",
  "exchange-out",
  "cancelled",
  "returned",
  "reopened",
  "order-deleted",
  "exchange-in",
  "stock-in",
  "stock-out",
  "count",
  "product-edit",
] as const;
export type StockReason = (typeof STOCK_REASONS)[number];

export const stockReasonLabels: Record<StockReason, string> = {
  initial: "Opening stock",
  order: "Order placed",
  "exchange-out": "Exchange sent",
  cancelled: "Order cancelled",
  returned: "Order returned",
  reopened: "Order reopened",
  "order-deleted": "Order deleted",
  "exchange-in": "Exchange item received",
  "stock-in": "Stock received",
  "stock-out": "Stock removed",
  count: "Stock count",
  "product-edit": "Product edited",
};

/** Manual stock entries in the admin (Stock → Stock entry). Each one is saved as a numbered receipt. */
export const STOCK_ENTRY_TYPES = ["stock-in", "stock-out", "count"] as const;
export type StockEntryType = (typeof STOCK_ENTRY_TYPES)[number];

export const STOCK_OUT_REASONS = ["Damaged", "Lost", "Gift or sample", "Returned to supplier", "Other"] as const;

export const PAYMENT_STATUSES = ["unpaid", "paid", "refunded"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const REVIEW_STATUSES = ["pending", "approved", "rejected"] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

/** How a collection is presented: an evergreen edit, a season ("Winter 26") or a time-boxed campaign. */
export const COLLECTION_KINDS = ["collection", "season", "campaign"] as const;
export type CollectionKind = (typeof COLLECTION_KINDS)[number];

export const COLLECTION_SORTS = ["manual", "new", "best-selling", "price-asc", "price-desc"] as const;
export type CollectionSort = (typeof COLLECTION_SORTS)[number];

export const COUPON_TYPES = ["PERCENTAGE", "FLAT"] as const;
export type CouponType = (typeof COUPON_TYPES)[number];

export type OptionValue = { name: string; value: string };

/** "Black / M". Empty for products without variants. */
export function variantLabel(options: OptionValue[] | undefined | null) {
  return (options ?? []).map((option) => option.value).join(" / ");
}

/** Price actually charged: the sale price when it's set and lower. */
export function effectivePrice({ price, salePrice }: { price: number; salePrice?: number | null }) {
  return salePrice !== null && salePrice !== undefined && salePrice < price ? salePrice : price;
}

type Priced = { price: number; salePrice?: number | null };
type VariantPriced = { price?: number | null; salePrice?: number | null };

/**
 * A variant's list and sale price. A variant with its own price uses its own sale price too;
 * one without inherits both from the product.
 */
export function variantPricing(product: Priced, variant: VariantPriced | null | undefined) {
  if (variant && variant.price !== null && variant.price !== undefined) {
    return { price: variant.price, salePrice: variant.salePrice ?? null };
  }
  return { price: product.price, salePrice: product.salePrice ?? null };
}

/** Whether a collection's date window (if any) includes `now`. */
export function isWithinWindow(
  { startsAt, endsAt }: { startsAt?: Date | string | null; endsAt?: Date | string | null },
  now = new Date(),
) {
  if (startsAt && new Date(startsAt) > now) return false;
  if (endsAt && new Date(endsAt) < now) return false;
  return true;
}

/** Icons the admin can put on the category bar's highlight button. "none" shows the label alone. */
export const NAV_SPOTLIGHT_ICONS = [
  "sparkles",
  "tag",
  "percent",
  "gift",
  "flame",
  "zap",
  "moon-star",
  "star",
  "crown",
  "truck",
  "none",
] as const;
export type NavSpotlightIcon = (typeof NAV_SPOTLIGHT_ICONS)[number];
export const DEFAULT_NAV_SPOTLIGHT_ICON: NavSpotlightIcon = "sparkles";

export function isNavSpotlightIcon(value: unknown): value is NavSpotlightIcon {
  return typeof value === "string" && (NAV_SPOTLIGHT_ICONS as readonly string[]).includes(value);
}
