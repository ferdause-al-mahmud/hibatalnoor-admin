"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db";
import { STORE_SETTINGS_ID, StoreSettings } from "@/lib/models/StoreSettings";
import { revalidateStorefront } from "@/lib/revalidate";
import { BKASH_ACCOUNT_TYPES, type BkashAccountType } from "@/lib/store-definitions";
import { InputError, runAction } from "./result";

// Settings added for Hibatalnoor: payments (bKash on/off), the header menu, the popup campaign and
// the homepage's FAQ / mission / partner blocks. The older store settings live in ./settings.ts.

export type PaymentSettings = {
  codNote: string;
  bkash: { enabled: boolean; number: string; accountType: BkashAccountType; instructions: string };
};

export type MenuLink = { label: string; href: string; isActive: boolean };
export type MenuSettings = { menuLinks: MenuLink[] | null };

export type PopupSettings = {
  enabled: boolean;
  image: string;
  title: string;
  text: string;
  ctaLabel: string;
  ctaHref: string;
  delaySeconds: number;
  frequency: "once" | "session" | "always";
};

export type HomepageSettings = {
  /** null = the storefront's built-in questions. */
  faqs: { question: string; answer: string; isActive: boolean }[] | null;
  mission: { title: string; body: string; vision: string };
  partnerBlock: { enabled: boolean; title: string; text: string };
};

function checkLink(value: string, field: string, errors: Record<string, string>) {
  const link = value.trim();
  if (link && !/^(\/|https?:\/\/)/.test(link)) errors[field] = "Start with / for a store page, or https://";
  return link;
}

async function save(fields: Record<string, unknown>, userId: string) {
  await connectToDatabase();
  await StoreSettings.updateOne({ _id: STORE_SETTINGS_ID }, { $set: fields }, { upsert: true, runValidators: true });
  revalidatePath("/settings");
  revalidatePath("/content");
  await revalidateStorefront(["settings"], userId);
}

/** "01712-345678" / "+8801712345678" → "01712345678"; empty when it isn't a BD mobile number. */
function bdMobile(value: string) {
  const digits = value.replace(/\D/g, "");
  const local = digits.startsWith("880") ? `0${digits.slice(3)}` : digits;
  return /^01[3-9]\d{8}$/.test(local) ? local : "";
}

export async function savePaymentSettings(input: PaymentSettings) {
  return runAction(async () => {
    const user = await requireStaff({ adminOnly: true });
    const errors: Record<string, string> = {};
    const number = bdMobile(input.bkash.number);
    if (input.bkash.number.trim() && !number) errors["bkash.number"] = "Enter an 11-digit bKash number, e.g. 01712345678";
    if (input.bkash.enabled && !number) errors["bkash.number"] = "Add the bKash number before turning bKash on";
    if (!BKASH_ACCOUNT_TYPES.includes(input.bkash.accountType)) errors["bkash.accountType"] = "Choose the account type";
    if (Object.keys(errors).length) throw new InputError("Please fix the highlighted fields", errors);

    await save(
      {
        "payments.codNote": input.codNote.trim(),
        "payments.bkash": {
          enabled: input.bkash.enabled,
          number,
          accountType: input.bkash.accountType,
          instructions: input.bkash.instructions.trim(),
        },
      },
      user.id,
    );
  }, input.bkash.enabled ? "Payments saved · bKash is on" : "Payments saved · bKash is off");
}

/** The quick on/off switch at the top of the Payments tab. */
export async function setBkashEnabled(enabled: boolean) {
  return runAction(async () => {
    const user = await requireStaff({ adminOnly: true });
    await connectToDatabase();
    if (enabled) {
      const settings = await StoreSettings.findById(STORE_SETTINGS_ID, { "payments.bkash.number": 1 }).lean();
      if (!settings?.payments?.bkash?.number) throw new InputError("Add the bKash number and save before turning bKash on");
    }
    await save({ "payments.bkash.enabled": enabled }, user.id);
  }, enabled ? "bKash turned on — customers can pay with bKash" : "bKash turned off — cash on delivery only");
}

export async function saveMenuSettings(input: MenuSettings) {
  return runAction(async () => {
    const user = await requireStaff({ adminOnly: true });
    const errors: Record<string, string> = {};
    const links =
      input.menuLinks === null
        ? undefined
        : input.menuLinks
            .map((link, index) => {
              const label = link.label.trim();
              const href = checkLink(link.href, `menuLinks.${index}.href`, errors);
              if (label && !href) errors[`menuLinks.${index}.href`] = "Add a link";
              if (href && !label) errors[`menuLinks.${index}.label`] = "Add a label";
              return { label, href, isActive: link.isActive };
            })
            .filter((link) => link.label || link.href);
    if (Object.keys(errors).length) throw new InputError("Please fix the highlighted fields", errors);

    await connectToDatabase();
    if (links === undefined) {
      await StoreSettings.updateOne({ _id: STORE_SETTINGS_ID }, { $unset: { menuLinks: 1 } }, { upsert: true });
      revalidatePath("/content");
      await revalidateStorefront(["settings"], user.id);
    } else {
      await save({ menuLinks: links }, user.id);
    }
  }, "Menu saved");
}

export async function savePopupSettings(input: PopupSettings) {
  return runAction(async () => {
    const user = await requireStaff({ adminOnly: true });
    const errors: Record<string, string> = {};
    const ctaHref = checkLink(input.ctaHref, "ctaHref", errors);
    if (input.enabled && !input.image && !input.title.trim()) errors.title = "Add an image or a headline before turning the popup on";
    if (input.ctaLabel.trim() && !ctaHref) errors.ctaHref = "Add a link for the button";
    const delaySeconds = Math.min(60, Math.max(0, Math.round(input.delaySeconds || 0)));
    if (!["once", "session", "always"].includes(input.frequency)) errors.frequency = "Choose how often it shows";
    if (Object.keys(errors).length) throw new InputError("Please fix the highlighted fields", errors);

    await save(
      {
        popup: {
          enabled: input.enabled,
          image: input.image,
          title: input.title.trim(),
          text: input.text.trim(),
          ctaLabel: input.ctaLabel.trim(),
          ctaHref,
          delaySeconds,
          frequency: input.frequency,
        },
      },
      user.id,
    );
  }, input.enabled ? "Popup saved and live" : "Popup saved (off)");
}

export async function saveHomepageSettings(input: HomepageSettings) {
  return runAction(async () => {
    const user = await requireStaff({ adminOnly: true });
    const errors: Record<string, string> = {};
    const faqs = input.faqs
      ?.map((faq, index) => {
        const question = faq.question.trim();
        const answer = faq.answer.trim();
        if (question && !answer) errors[`faqs.${index}.answer`] = "Add the answer";
        if (answer && !question) errors[`faqs.${index}.question`] = "Add the question";
        return { question, answer, isActive: faq.isActive };
      })
      .filter((faq) => faq.question || faq.answer);
    if (Object.keys(errors).length) throw new InputError("Please fix the highlighted fields", errors);

    const fields: Record<string, unknown> = {
      "mission.title": input.mission.title.trim(),
      "mission.body": input.mission.body.trim(),
      "mission.vision": input.mission.vision.trim(),
      "partnerBlock.enabled": input.partnerBlock.enabled,
      "partnerBlock.title": input.partnerBlock.title.trim(),
      "partnerBlock.text": input.partnerBlock.text.trim(),
    };
    if (faqs) fields.faqs = faqs;
    await save(fields, user.id);
  }, "Homepage sections saved");
}
