import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, FolderTree, Layers, MessageSquareText } from "lucide-react";
import { ContentSettingsForm, type SpotlightCollection } from "@/components/settings/SettingsForms";
import { HomepageSettingsForm, MenuSettingsForm, PopupSettingsForm } from "@/components/settings/StorefrontForms";
import { Card } from "@/components/ui/Card";
import { PageHeader } from "@/components/ui/Page";
import { LinkTabs } from "@/components/ui/Tabs";
import { requireStaffPage } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db";
import { getSettings, getStorefrontSettings } from "@/lib/data/settings";
import { Category } from "@/lib/models/Category";
import { Collection } from "@/lib/models/Collection";
import { Review } from "@/lib/models/Review";
import { isWithinWindow } from "@/lib/store-definitions";

export const metadata: Metadata = { title: "Store content" };

const TABS = [
  { value: "banners", label: "Banners & announcements" },
  { value: "menu", label: "Main menu" },
  { value: "popup", label: "Popup campaign" },
  { value: "homepage", label: "Homepage sections" },
] as const;

export default async function ContentPage({ searchParams }: PageProps<"/content">) {
  await requireStaffPage({ adminOnly: true });
  const { tab: tabParam } = await searchParams;
  const tab = TABS.find((item) => item.value === tabParam)?.value ?? "banners";
  await connectToDatabase();
  const [storefront, menuCategories, settings, homeCategories, homeCollections, featuredReviews, collections] = await Promise.all([
    getStorefrontSettings(),
    Category.find({ isActive: true, parent: null }, { name: 1, slug: 1 }).sort({ sortOrder: 1, name: 1 }).lean(),
    getSettings(),
    Category.countDocuments({ showOnHome: true, isActive: true }),
    Collection.countDocuments({ showOnHome: true, isActive: true }),
    Review.countDocuments({ featured: true, status: "approved" }),
    Collection.find({}, { name: 1, slug: 1, isActive: 1, startsAt: 1, endsAt: 1 })
      .sort({ sortOrder: 1, name: 1 })
      .lean<{ name: string; slug: string; isActive?: boolean; startsAt?: Date | null; endsAt?: Date | null }[]>(),
  ]);
  // The menu highlight links to one of these; ones that aren't live are flagged in the picker.
  const spotlightCollections: SpotlightCollection[] = collections.map((collection) => ({
    name: collection.name,
    slug: collection.slug,
    live: collection.isActive !== false && isWithinWindow(collection),
  }));

  const homepage = [
    { href: "/products/categories", icon: FolderTree, title: "Category tiles", text: `${homeCategories} categor${homeCategories === 1 ? "y" : "ies"} shown`, hint: "Turn on “Show on homepage” for a category" },
    { href: "/collections", icon: Layers, title: "Product rows", text: `${homeCollections} collection${homeCollections === 1 ? "" : "s"} shown`, hint: "Rows follow the collection order" },
    { href: "/reviews?status=approved", icon: MessageSquareText, title: "Testimonials", text: `${featuredReviews} review${featuredReviews === 1 ? "" : "s"} featured`, hint: "Feature published reviews" },
  ];

  return (
    <>
      <PageHeader
        description="What customers see around the products: announcements, banners, the main menu, the popup and the homepage sections."
        title="Store content"
      />

      <section className="mb-6">
        <h2 className="mb-3 text-sm font-bold text-brand-ink">Homepage sections</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {homepage.map(({ href, icon: Icon, title, text, hint }) => (
            <Link className="group" href={href} key={href}>
              <Card className="flex h-full items-start gap-3 p-4 transition-colors group-hover:border-brand-primary/40">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-primary/8 text-brand-primary">
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold text-brand-ink">{title}</span>
                  <span className="block text-sm text-brand-ink/80">{text}</span>
                  <span className="mt-0.5 block text-xs text-muted">{hint}</span>
                </span>
                <ArrowRight className="mt-1 size-4 text-subtle transition-transform group-hover:translate-x-0.5 group-hover:text-brand-primary" />
              </Card>
            </Link>
          ))}
        </div>
      </section>

      <div className="mb-6 border-b border-line">
        <LinkTabs active={tab} tabs={TABS.map((item) => ({ ...item, href: item.value === "banners" ? "/content" : `/content?tab=${item.value}` }))} />
      </div>

      {tab === "banners" && (
        <ContentSettingsForm
          collections={spotlightCollections}
          initial={{ announcements: settings.announcements, heroSlides: settings.heroSlides, navSpotlight: settings.navSpotlight }}
        />
      )}
      {tab === "menu" && (
        <MenuSettingsForm
          categories={menuCategories.map((category) => ({ name: category.name, slug: category.slug }))}
          initial={{ menuLinks: storefront.menuLinks }}
        />
      )}
      {tab === "popup" && <PopupSettingsForm initial={storefront.popup} />}
      {tab === "homepage" && (
        <HomepageSettingsForm initial={{ faqs: storefront.faqs, mission: storefront.mission, partnerBlock: storefront.partnerBlock }} />
      )}
    </>
  );
}
