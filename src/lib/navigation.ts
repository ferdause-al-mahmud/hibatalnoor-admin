// Sidebar structure and who may open each section. proxy.ts reads ADMIN_ONLY_PATHS for a fast
// redirect; pages and actions still check the role themselves (requireStaffPage / requireStaff).

export type NavItem = {
  label: string;
  href: string;
  icon: NavIcon;
  adminOnly?: boolean;
  /** Key of a live count shown as a badge (see the admin layout). */
  badge?: "pendingOrders" | "pendingReviews" | "lowStock" | "bkashToVerify" | "incomplete" | "newInquiries" | "openIssues";
  /** Only highlight on an exact path match (for items whose path prefixes others). */
  exact?: boolean;
};

export type NavGroup = { label: string | null; items: NavItem[] };

export type NavIcon =
  | "dashboard"
  | "orders"
  | "newOrder"
  | "incomplete"
  | "bkash"
  | "returns"
  | "products"
  | "add"
  | "variations"
  | "categories"
  | "collections"
  | "stock"
  | "stockEntry"
  | "stockHistory"
  | "customers"
  | "reviews"
  | "inquiries"
  | "reports"
  | "expenses"
  | "coupons"
  | "content"
  | "outlets"
  | "media"
  | "settings"
  | "payments"
  | "staff";

export const NAVIGATION: NavGroup[] = [
  {
    label: null,
    items: [
      { label: "Dashboard", href: "/dashboard", icon: "dashboard" },
      { label: "Orders", href: "/orders", icon: "orders", badge: "pendingOrders" },
      { label: "New order", href: "/orders/new", icon: "newOrder" },
      { label: "bKash to verify", href: "/orders?method=bkash-verify", icon: "bkash", badge: "bkashToVerify", exact: true },
      { label: "Incomplete checkouts", href: "/orders/incomplete", icon: "incomplete", badge: "incomplete" },
      { label: "Returns & issues", href: "/returns", icon: "returns", badge: "openIssues" },
    ],
  },
  {
    label: "Catalog",
    items: [
      { label: "All products", href: "/products", icon: "products", exact: true },
      { label: "Add product", href: "/products/new", icon: "add" },
      { label: "Variations", href: "/products/variations", icon: "variations" },
      { label: "Categories", href: "/products/categories", icon: "categories" },
      { label: "Collections", href: "/collections", icon: "collections" },
      { label: "Stock", href: "/products/stock", icon: "stock", badge: "lowStock" },
      { label: "Stock entry", href: "/products/stock/new", icon: "stockEntry" },
      { label: "Stock history", href: "/products/stock/history", icon: "stockHistory" },
    ],
  },
  {
    label: "Customers",
    items: [
      { label: "Customers", href: "/customers", icon: "customers" },
      { label: "Reviews", href: "/reviews", icon: "reviews", badge: "pendingReviews" },
      { label: "Inquiries", href: "/inquiries", icon: "inquiries", badge: "newInquiries" },
    ],
  },
  {
    label: "Finance",
    items: [
      { label: "Reports", href: "/reports", icon: "reports", adminOnly: true },
      { label: "Expenses", href: "/expenses", icon: "expenses" },
    ],
  },
  {
    label: "Store",
    items: [
      { label: "Coupons", href: "/coupons", icon: "coupons", adminOnly: true },
      { label: "Store content", href: "/content", icon: "content", adminOnly: true },
      { label: "Outlets", href: "/outlets", icon: "outlets", adminOnly: true },
      { label: "Media library", href: "/media-library", icon: "media" },
      { label: "Payments", href: "/settings?tab=payments", icon: "payments", adminOnly: true, exact: true },
      { label: "Settings", href: "/settings", icon: "settings", adminOnly: true, exact: true },
      { label: "Staff", href: "/settings/staff", icon: "staff", adminOnly: true },
    ],
  },
];

export const ADMIN_ONLY_PATHS = NAVIGATION.flatMap((group) => group.items)
  .filter((item) => item.adminOnly)
  .map((item) => item.href.split("?")[0]);
