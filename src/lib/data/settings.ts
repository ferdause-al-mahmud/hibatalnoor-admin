import "server-only";
import type { ContentSettings, FooterSettings, GeneralSettings, NavbarSettings, ShippingSettings } from "@/lib/actions/settings";
import { connectToDatabase } from "@/lib/db";
import { STORE_SETTINGS_ID, StoreSettings } from "@/lib/models/StoreSettings";
import type { HomepageSettings, MenuSettings, PaymentSettings, PopupSettings } from "@/lib/actions/storefront-settings";
import {
  BKASH_ACCOUNT_TYPES,
  DEFAULT_MISSION,
  DEFAULT_NAV_SPOTLIGHT_ICON,
  DEFAULT_PARTNER_BLOCK,
  isNavSpotlightIcon,
  type BkashAccountType,
} from "@/lib/store-definitions";

// Matches the storefront's defaults (customer/lib/catalog.ts) for anything not saved yet.
const DEFAULT_SHIPPING = [
  { value: "insideDhaka", label: "Inside Dhaka", eta: "Delivered in 1–2 working days", cost: 60, isActive: true },
  { value: "dhakaSubAreas", label: "Dhaka Suburbs", eta: "Tongi, Gazipur, Savar, Keraniganj, Narayanganj", cost: 100, isActive: true },
  { value: "outsideDhaka", label: "Outside Dhaka", eta: "Delivered in 3–4 working days", cost: 120, isActive: true },
];

// The storefront navbar and footer built-in texts and links (customer/lib/catalog.ts), shown
// until the admin saves the Navbar or Footer tab.
const STOREFRONT_DEFAULTS = {
  phoneLabel: "Order inquiry",
  tagline: "Modest menswear, panjabi and alcohol-free attar — made with faith, delivered across Bangladesh.",
  shopHeading: "Shop",
  helpHeading: "Help",
  policiesHeading: "Policies",
  helpLinks: [
    { label: "About us", href: "/about", isActive: true },
    { label: "Contact us", href: "/contact", isActive: true },
    { label: "Store locator", href: "/store-locator", isActive: true },
    { label: "Track your order", href: "/track", isActive: true },
    { label: "Partner with us", href: "/partner", isActive: true },
    { label: "FAQ", href: "/faq", isActive: true },
    { label: "My account", href: "/account", isActive: true },
  ],
  policyLinks: [
    { label: "Terms of service", href: "/terms", isActive: true },
    { label: "Privacy policy", href: "/privacy-policy", isActive: true },
    { label: "Shipping & delivery", href: "/shipping-policy", isActive: true },
    { label: "Exchange & return policy", href: "/return-policy", isActive: true },
  ],
  badgeText: "Delivery all over Bangladesh in 1–4 working days. Check your parcel before you pay.",
};

export async function getSettings(): Promise<GeneralSettings & ShippingSettings & ContentSettings & NavbarSettings & FooterSettings> {
  await connectToDatabase();
  const settings = await StoreSettings.findById(STORE_SETTINGS_ID).lean();

  return {
    storeName: settings?.storeName || "Hibatalnoor",
    tagline: settings?.tagline || STOREFRONT_DEFAULTS.tagline,
    headerLogo: settings?.branding?.headerLogo || null,
    footerLogo: settings?.branding?.footerLogo || null,
    phoneLabel: settings?.header?.phoneLabel ?? STOREFRONT_DEFAULTS.phoneLabel,
    shopHeading: settings?.footer?.shopHeading ?? STOREFRONT_DEFAULTS.shopHeading,
    helpHeading: settings?.footer?.helpHeading ?? STOREFRONT_DEFAULTS.helpHeading,
    policiesHeading: settings?.footer?.policiesHeading ?? STOREFRONT_DEFAULTS.policiesHeading,
    helpLinks: settings?.footer?.helpLinks
      ? settings.footer.helpLinks.map(({ label, href, isActive }) => ({ label, href, isActive: isActive ?? true }))
      : STOREFRONT_DEFAULTS.helpLinks,
    policyLinks: settings?.footer?.policyLinks
      ? settings.footer.policyLinks.map(({ label, href, isActive }) => ({ label, href, isActive: isActive ?? true }))
      : STOREFRONT_DEFAULTS.policyLinks,
    badgeText: settings?.footer?.badgeText ?? STOREFRONT_DEFAULTS.badgeText,
    copyright: settings?.footer?.copyright ?? "",
    supportPhone: settings?.supportPhone ?? "",
    supportEmail: settings?.supportEmail ?? "",
    whatsapp: settings?.whatsapp ?? "",
    address: settings?.address ?? "",
    socials: {
      facebook: settings?.socials?.facebook ?? "",
      instagram: settings?.socials?.instagram ?? "",
      tiktok: settings?.socials?.tiktok ?? "",
      youtube: settings?.socials?.youtube ?? "",
    },
    shippingPolicy: settings?.shippingPolicy ?? "",
    returnPolicy: settings?.returnPolicy ?? "",
    shippingOptions: settings?.shippingOptions?.length
      ? settings.shippingOptions.map(({ value, label, eta, cost, isActive }) => ({ value, label, eta: eta ?? "", cost, isActive: isActive ?? true }))
      : DEFAULT_SHIPPING,
    freeShippingThreshold: settings?.freeShippingThreshold ?? null,
    announcements: (settings?.announcements ?? []).map(({ text, link, isActive }) => ({ text, link: link ?? "", isActive: isActive ?? true })),
    navSpotlight: {
      label: settings?.navSpotlight?.label ?? "Flash sale",
      href: settings?.navSpotlight?.href ?? "/collections/flash-sale",
      icon: spotlightIcon(settings?.navSpotlight?.icon),
    },
    heroSlides: (settings?.heroSlides ?? []).map((slide) => ({
      image: slide.image,
      mobileImage: slide.mobileImage ?? null,
      title: slide.title ?? "",
      subtitle: slide.subtitle ?? "",
      ctaLabel: slide.ctaLabel ?? "",
      ctaHref: slide.ctaHref ?? "",
      isActive: slide.isActive ?? true,
    })),
  };
}

/** Payments, menu, popup and homepage blocks (see lib/actions/storefront-settings.ts). */
export async function getStorefrontSettings(): Promise<PaymentSettings & MenuSettings & { popup: PopupSettings } & HomepageSettings> {
  await connectToDatabase();
  const settings = await StoreSettings.findById(STORE_SETTINGS_ID).lean();
  const bkash = settings?.payments?.bkash;
  const popup = settings?.popup;
  const frequency = popup?.frequency;

  return {
    codNote: settings?.payments?.codNote ?? "",
    bkash: {
      enabled: Boolean(bkash?.enabled),
      number: bkash?.number ?? "",
      accountType: BKASH_ACCOUNT_TYPES.includes(bkash?.accountType as BkashAccountType) ? (bkash?.accountType as BkashAccountType) : "personal",
      instructions: bkash?.instructions ?? "",
    },
    menuLinks: settings?.menuLinks
      ? settings.menuLinks.map(({ label, href, isActive }) => ({ label, href, isActive: isActive ?? true }))
      : null,
    popup: {
      enabled: Boolean(popup?.enabled),
      image: popup?.image ?? "",
      title: popup?.title ?? "",
      text: popup?.text ?? "",
      ctaLabel: popup?.ctaLabel ?? "",
      ctaHref: popup?.ctaHref ?? "",
      delaySeconds: popup?.delaySeconds ?? 3,
      frequency: frequency === "once" || frequency === "always" ? frequency : "session",
    },
    faqs: settings?.faqs ? settings.faqs.map(({ question, answer, isActive }) => ({ question, answer, isActive: isActive ?? true })) : null,
    mission: {
      title: settings?.mission?.title ?? DEFAULT_MISSION.title,
      body: settings?.mission?.body ?? DEFAULT_MISSION.body,
      vision: settings?.mission?.vision ?? DEFAULT_MISSION.vision,
    },
    partnerBlock: {
      enabled: settings?.partnerBlock?.enabled ?? true,
      title: settings?.partnerBlock?.title ?? DEFAULT_PARTNER_BLOCK.title,
      text: settings?.partnerBlock?.text ?? DEFAULT_PARTNER_BLOCK.text,
    },
  };
}

function spotlightIcon(value: unknown) {
  return isNavSpotlightIcon(value) ? value : DEFAULT_NAV_SPOTLIGHT_ICON;
}
