import { z } from "zod";
import { todayKarachi } from "@/lib/dates";
import { RECEIPT_URL_RE } from "@/lib/validation/expense";
import { rupeeField } from "@/lib/validation/order";

// Used by BOTH the browser form and the server action. The two partners are "a" and "b" (names live in Settings).
export const PARTNER_KEYS = ["a", "b"];
export const PARTNER_ENTRY_TYPES = ["expense", "income", "transfer"];

export const partnerEntrySchema = z
  .object({
    type: z.enum(PARTNER_ENTRY_TYPES, { error: "Choose what you are recording" }),
    partner: z.enum(PARTNER_KEYS, { error: "Choose the partner" }),
    amount: rupeeField({ min: 1, minMessage: "Amount must be at least Rs 1" }),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date")
      .refine((d) => d <= todayKarachi(), "The date can't be in the future"),
    title: z.string().trim().min(2, "Write what it is for (at least 2 letters)").max(120, "Keep this under 120 characters"),
    note: z.string().trim().max(500, "Keep the note under 500 characters").default(""),
    receiptUrl: z.union([z.literal(""), z.string().regex(RECEIPT_URL_RE, "Invalid receipt")]).default(""),
  });

/** The other partner of a transfer. */
export const otherPartner = (key) => (key === "a" ? "b" : "a");
