"use client";

import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Banknote, CircleCheck, CirclePause, Plus, RotateCcw, Smartphone, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { SingleImagePicker } from "@/components/media/ImagePicker";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardBody, CardHeader } from "@/components/ui/Card";
import { Field, Input, Select, Switch, Textarea } from "@/components/ui/Field";
import {
  saveHomepageSettings,
  saveMenuSettings,
  savePaymentSettings,
  savePopupSettings,
  setBkashEnabled,
  type HomepageSettings,
  type MenuSettings,
  type PaymentSettings,
  type PopupSettings,
} from "@/lib/actions/storefront-settings";
import { cn } from "@/lib/cn";
import { BKASH_ACCOUNT_TYPES, bkashActionLabels, DEFAULT_FAQS, type BkashAccountType } from "@/lib/store-definitions";
import { move, SaveBar, useSettingsForm } from "./SettingsForms";

const accountTypeLabels: Record<BkashAccountType, string> = {
  personal: "Personal (Send Money)",
  agent: "Agent (Cash Out)",
  merchant: "Merchant (Payment)",
};

/** Settings → Payments: cash on delivery is always on; bKash can be switched on and off any time. */
export function PaymentSettingsForm({ initial }: { initial: PaymentSettings }) {
  const router = useRouter();
  const { value, update, errors, saving, save, dirty } = useSettingsForm(initial, savePaymentSettings);
  const [switching, startSwitching] = useTransition();
  const live = initial.bkash.enabled;
  const setBkash = (patch: Partial<PaymentSettings["bkash"]>) => update({ bkash: { ...value.bkash, ...patch } });

  const toggle = () =>
    startSwitching(async () => {
      const result = await setBkashEnabled(!live);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.message);
      router.refresh();
    });

  return (
    <div className="grid gap-6">
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="flex items-start gap-4 p-5">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-good-soft text-good">
            <Banknote className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-bold text-brand-ink">Cash on delivery</h2>
              <Badge dot tone="good">
                Always on
              </Badge>
            </div>
            <p className="mt-1 text-xs leading-5 text-muted">
              The default payment method. Customers pay the courier when the parcel arrives, all over Bangladesh.
            </p>
          </div>
        </Card>

        <Card className={cn("flex items-start gap-4 p-5", live && "border-[#e2136e]/40 ring-2 ring-[#e2136e]/10")}>
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#e2136e]/10 text-[#e2136e]">
            <Smartphone className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[15px] font-bold text-brand-ink">bKash</h2>
              {live ? (
                <Badge dot tone="good">
                  On at checkout
                </Badge>
              ) : (
                <Badge dot>Off</Badge>
              )}
            </div>
            <p className="mt-1 text-xs leading-5 text-muted">
              {live
                ? `Customers can pay to ${initial.bkash.number} and enter the transaction ID. Turn it off any time; cash on delivery stays.`
                : "Turn on when you want to accept bKash (e.g. advance payment campaigns). Add the number below first."}
            </p>
            <Button
              className="mt-3"
              loading={switching}
              onClick={toggle}
              size="sm"
              variant={live ? "secondary" : "primary"}
            >
              {live ? <CirclePause /> : <CircleCheck />}
              {live ? "Turn bKash off" : "Turn bKash on"}
            </Button>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader description="Shown to customers at checkout when they choose bKash." title="bKash details" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field error={errors["bkash.number"]} hint="The number customers send money to." htmlFor="bkash-number" label="bKash number">
            <Input
              id="bkash-number"
              inputMode="tel"
              onChange={(event) => setBkash({ number: event.target.value })}
              placeholder="01XXXXXXXXX"
              value={value.bkash.number}
            />
          </Field>
          <Field
            error={errors["bkash.accountType"]}
            hint={`Customers will be told to use “${bkashActionLabels[value.bkash.accountType]}” in the bKash app.`}
            htmlFor="bkash-type"
            label="Account type"
          >
            <Select id="bkash-type" onChange={(event) => setBkash({ accountType: event.target.value as BkashAccountType })} value={value.bkash.accountType}>
              {BKASH_ACCOUNT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {accountTypeLabels[type]}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            className="sm:col-span-2"
            hint="Extra steps or notes, in Bangla or English. Leave empty for the standard steps."
            htmlFor="bkash-instructions"
            label="Instructions"
            optional
          >
            <Textarea
              id="bkash-instructions"
              onChange={(event) => setBkash({ instructions: event.target.value })}
              placeholder="Please add your order phone number in the reference."
              value={value.bkash.instructions}
            />
          </Field>
          <div className="sm:col-span-2">
            <Switch
              checked={value.bkash.enabled}
              className="rounded-lg border border-line p-3"
              description="You can also use the quick switch above."
              label="Show bKash at checkout"
              onChange={(event) => setBkash({ enabled: event.target.checked })}
            />
          </div>
          <Field className="sm:col-span-2" hint="Shown under cash on delivery at checkout." htmlFor="cod-note" label="Cash on delivery note" optional>
            <Input
              id="cod-note"
              onChange={(event) => update({ codNote: event.target.value })}
              placeholder="Check your parcel with the delivery person before paying."
              value={value.codNote}
            />
          </Field>
        </CardBody>
        <SaveBar dirty={dirty} label="Save payments" onSave={save} saving={saving} />
      </Card>
    </div>
  );
}

/** Store content → Main menu: the links in the storefront header. */
export function MenuSettingsForm({ categories, initial }: { categories: { name: string; slug: string }[]; initial: MenuSettings }) {
  const { value, update, errors, saving, save, dirty } = useSettingsForm(initial, saveMenuSettings);
  const custom = value.menuLinks !== null;
  const links = value.menuLinks ?? [];
  const setLink = (index: number, patch: Partial<(typeof links)[number]>) =>
    update({ menuLinks: links.map((link, i) => (i === index ? { ...link, ...patch } : link)) });

  const startCustom = () =>
    update({
      menuLinks: [
        { label: "Home", href: "/", isActive: true },
        ...categories.slice(0, 4).map((category) => ({ label: category.name, href: `/collections/${category.slug}`, isActive: true })),
        { label: "All products", href: "/product", isActive: true },
      ],
    });

  return (
    <Card>
      <CardHeader
        actions={
          custom ? (
            <Button onClick={() => update({ menuLinks: null })} size="sm" variant="ghost">
              <RotateCcw /> Use categories
            </Button>
          ) : undefined
        }
        description="The links in the storefront header (Home, Men, Accessories, Winter…)."
        title="Main menu"
      />
      <CardBody className="grid gap-3">
        {!custom ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-muted px-4 py-3">
            <p className="text-sm text-muted">The menu shows one link per category (Categories → “Show in menu”).</p>
            <Button onClick={startCustom} size="sm" variant="secondary">
              Customise the menu
            </Button>
          </div>
        ) : (
          <>
            {links.map((link, index) => (
              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto]" key={index}>
                <Input
                  aria-invalid={Boolean(errors[`menuLinks.${index}.label`])}
                  aria-label="Label"
                  onChange={(event) => setLink(index, { label: event.target.value })}
                  placeholder="Winter 26/27"
                  value={link.label}
                />
                <Input
                  aria-invalid={Boolean(errors[`menuLinks.${index}.href`])}
                  aria-label="Link"
                  list="menu-link-options"
                  onChange={(event) => setLink(index, { href: event.target.value })}
                  placeholder="/collections/winter"
                  title={errors[`menuLinks.${index}.href`]}
                  value={link.href}
                />
                <div className="flex items-center gap-1">
                  <label className="mr-1 inline-flex items-center gap-1.5 text-xs font-semibold">
                    <input checked={link.isActive} className="size-4 accent-brand-primary" onChange={(event) => setLink(index, { isActive: event.target.checked })} type="checkbox" />
                    On
                  </label>
                  <Button aria-label="Move up" disabled={index === 0} onClick={() => update({ menuLinks: move(links, index, -1) })} size="icon" variant="ghost">
                    <ArrowUp />
                  </Button>
                  <Button aria-label="Move down" disabled={index === links.length - 1} onClick={() => update({ menuLinks: move(links, index, 1) })} size="icon" variant="ghost">
                    <ArrowDown />
                  </Button>
                  <Button aria-label="Remove" onClick={() => update({ menuLinks: links.filter((_, i) => i !== index) })} size="icon" variant="danger-ghost">
                    <Trash2 />
                  </Button>
                </div>
              </div>
            ))}
            <datalist id="menu-link-options">
              <option value="/">Home</option>
              <option value="/product">All products</option>
              <option value="/store-locator">Store locator</option>
              <option value="/partner">Partner with us</option>
              {categories.map((category) => (
                <option key={category.slug} value={`/collections/${category.slug}`}>
                  {category.name}
                </option>
              ))}
            </datalist>
            <div>
              <Button onClick={() => update({ menuLinks: [...links, { label: "", href: "", isActive: true }] })} size="sm" variant="secondary">
                <Plus /> Add link
              </Button>
            </div>
          </>
        )}
      </CardBody>
      <SaveBar dirty={dirty} label="Save menu" onSave={save} saving={saving} />
    </Card>
  );
}

/** Store content → Popup campaign. */
export function PopupSettingsForm({ initial }: { initial: PopupSettings }) {
  const { value, update, errors, saving, save, dirty } = useSettingsForm(initial, savePopupSettings);

  return (
    <Card>
      <CardHeader description="A popup shown on the storefront, e.g. for a sale, a new drop or a coupon code." title="Popup campaign" />
      <CardBody className="grid gap-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <Field label="Image" optional>
          <SingleImagePicker aspect="aspect-[4/5]" onChange={(image) => update({ image: image ?? "" })} value={value.image || null} />
        </Field>
        <div className="grid content-start gap-4 sm:grid-cols-2">
          <Switch
            checked={value.enabled}
            className="rounded-lg border border-line p-3 sm:col-span-2"
            description="Customers see it after the delay below."
            label="Show the popup"
            onChange={(event) => update({ enabled: event.target.checked })}
          />
          <Field className="sm:col-span-2" error={errors.title} htmlFor="popup-title" label="Headline" optional>
            <Input id="popup-title" onChange={(event) => update({ title: event.target.value })} placeholder="Barakah Friday — up to 30% off" value={value.title} />
          </Field>
          <Field className="sm:col-span-2" htmlFor="popup-text" label="Text" optional>
            <Textarea id="popup-text" onChange={(event) => update({ text: event.target.value })} placeholder="Use code BARAKAH at checkout." value={value.text} />
          </Field>
          <Field htmlFor="popup-cta" label="Button label" optional>
            <Input id="popup-cta" onChange={(event) => update({ ctaLabel: event.target.value })} placeholder="Shop the sale" value={value.ctaLabel} />
          </Field>
          <Field error={errors.ctaHref} htmlFor="popup-link" label="Button link" optional>
            <Input id="popup-link" onChange={(event) => update({ ctaHref: event.target.value })} placeholder="/collections/barakah-friday" value={value.ctaHref} />
          </Field>
          <Field hint="0–60 seconds after the page opens." htmlFor="popup-delay" label="Delay">
            <Input id="popup-delay" max={60} min={0} onChange={(event) => update({ delaySeconds: Number(event.target.value) })} type="number" value={value.delaySeconds} />
          </Field>
          <Field error={errors.frequency} htmlFor="popup-frequency" label="How often">
            <Select id="popup-frequency" onChange={(event) => update({ frequency: event.target.value as PopupSettings["frequency"] })} value={value.frequency}>
              <option value="session">Once per visit</option>
              <option value="once">Only once per customer</option>
              <option value="always">On every page load</option>
            </Select>
          </Field>
        </div>
      </CardBody>
      <SaveBar dirty={dirty} label="Save popup" onSave={save} saving={saving} />
    </Card>
  );
}

/** Store content → FAQ, mission and partner blocks on the homepage. */
export function HomepageSettingsForm({ initial }: { initial: HomepageSettings }) {
  const { value, update, errors, saving, save, dirty } = useSettingsForm(initial, saveHomepageSettings);
  const [showBuiltIn] = useState(initial.faqs === null);
  const faqs = value.faqs ?? DEFAULT_FAQS.map((faq) => ({ ...faq, isActive: true }));
  const setFaq = (index: number, patch: Partial<(typeof faqs)[number]>) =>
    update({ faqs: faqs.map((faq, i) => (i === index ? { ...faq, ...patch } : faq)) });

  return (
    <Card>
      <CardHeader description="The FAQ accordion and the “Our mission / Our vision” block on the homepage, and the “Partner with us” text in the footer." title="Homepage sections" />
      <CardBody className="grid gap-6">
        <section className="grid gap-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-brand-ink">FAQ</h3>
            {showBuiltIn && value.faqs === null && <Badge tone="info">Showing the built-in questions</Badge>}
          </div>
          {faqs.map((faq, index) => (
            <div className="grid gap-2 rounded-xl border border-line p-3" key={index}>
              <Input
                aria-invalid={Boolean(errors[`faqs.${index}.question`])}
                aria-label="Question"
                onChange={(event) => setFaq(index, { question: event.target.value })}
                placeholder="Question"
                value={faq.question}
              />
              <Textarea
                aria-invalid={Boolean(errors[`faqs.${index}.answer`])}
                aria-label="Answer"
                className="min-h-16"
                onChange={(event) => setFaq(index, { answer: event.target.value })}
                placeholder="Answer"
                value={faq.answer}
              />
              <div className="flex items-center justify-end gap-1">
                <label className="mr-1 inline-flex items-center gap-1.5 text-xs font-semibold">
                  <input checked={faq.isActive} className="size-4 accent-brand-primary" onChange={(event) => setFaq(index, { isActive: event.target.checked })} type="checkbox" />
                  On
                </label>
                <Button aria-label="Move up" disabled={index === 0} onClick={() => update({ faqs: move(faqs, index, -1) })} size="icon" variant="ghost">
                  <ArrowUp />
                </Button>
                <Button aria-label="Remove" onClick={() => update({ faqs: faqs.filter((_, i) => i !== index) })} size="icon" variant="danger-ghost">
                  <Trash2 />
                </Button>
              </div>
            </div>
          ))}
          <div>
            <Button onClick={() => update({ faqs: [...faqs, { question: "", answer: "", isActive: true }] })} size="sm" variant="secondary">
              <Plus /> Add question
            </Button>
          </div>
        </section>

        <section className="grid gap-3 border-t border-line pt-5 sm:grid-cols-2">
          <h3 className="text-sm font-bold text-brand-ink sm:col-span-2">Our mission</h3>
          <Field hint="Leave empty to hide the block." htmlFor="mission-title" label="Title" optional>
            <Input id="mission-title" onChange={(event) => update({ mission: { ...value.mission, title: event.target.value } })} value={value.mission.title} />
          </Field>
          <Field className="sm:col-span-2" htmlFor="mission-body" label="Text">
            <Textarea id="mission-body" onChange={(event) => update({ mission: { ...value.mission, body: event.target.value } })} value={value.mission.body} />
          </Field>
          <Field className="sm:col-span-2" hint="Shown in the “Our vision” tab." htmlFor="mission-vision" label="Our vision" optional>
            <Textarea id="mission-vision" onChange={(event) => update({ mission: { ...value.mission, vision: event.target.value } })} value={value.mission.vision} />
          </Field>
        </section>

        <section className="grid gap-3 border-t border-line pt-5 sm:grid-cols-2">
          <div className="flex items-center justify-between sm:col-span-2">
            <h3 className="text-sm font-bold text-brand-ink">Partner with us</h3>
            <Switch
              checked={value.partnerBlock.enabled}
              label="Show"
              onChange={(event) => update({ partnerBlock: { ...value.partnerBlock, enabled: event.target.checked } })}
            />
          </div>
          <Field htmlFor="partner-title" label="Title">
            <Input id="partner-title" onChange={(event) => update({ partnerBlock: { ...value.partnerBlock, title: event.target.value } })} value={value.partnerBlock.title} />
          </Field>
          <Field className="sm:col-span-2" hint="Links to the /partner form; submissions arrive in Inquiries." htmlFor="partner-text" label="Text">
            <Textarea id="partner-text" onChange={(event) => update({ partnerBlock: { ...value.partnerBlock, text: event.target.value } })} value={value.partnerBlock.text} />
          </Field>
        </section>
      </CardBody>
      <SaveBar dirty={dirty} label="Save homepage sections" onSave={save} saving={saving} />
    </Card>
  );
}
