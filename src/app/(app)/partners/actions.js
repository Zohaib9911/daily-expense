"use server";

import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import connectDB from "@/lib/db";
import PartnerEntry from "@/models/PartnerEntry";
import { AppError, requireRole } from "@/lib/auth-helpers";
import { createWithAudit, voidWithAudit } from "@/lib/audit";
import { entryDateFromKey } from "@/lib/dates";
import { WRITER_ROLES } from "@/lib/nav";
import { uploadExists } from "@/lib/uploads";
import { fieldErrors } from "@/lib/validation/expense";
import { otherPartner, partnerEntrySchema } from "@/lib/validation/partner";

// Partner Accounts: the two partners' own ledger. Admin and manager only (the two partners); viewers can't see or change it.
// Every write goes through the audit helpers, entries are never deleted (voided with a reason).
async function run(fn) {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof AppError) return { ok: false, error: err.message };
    if (err?.name === "ValidationError") {
      return { ok: false, error: Object.values(err.errors)[0]?.message || "Invalid data" };
    }
    throw err;
  }
}

export async function createPartnerEntry(input) {
  return run(async () => {
    const user = await requireRole(WRITER_ROLES);
    await connectDB();

    const parsed = partnerEntrySchema.safeParse(input);
    if (!parsed.success) {
      const errors = fieldErrors(parsed.error);
      return { ok: false, error: Object.values(errors)[0], fieldErrors: errors };
    }
    const v = parsed.data;
    if (v.receiptUrl && !(await uploadExists(v.receiptUrl))) {
      return { ok: false, error: "The photo was not found. Please upload it again.", fieldErrors: { receiptUrl: "Please upload the photo again" } };
    }

    const doc = await createWithAudit(
      PartnerEntry,
      {
        type: v.type,
        partner: v.partner,
        toPartner: v.type === "transfer" ? otherPartner(v.partner) : undefined,
        amount: v.amount,
        date: entryDateFromKey(v.date),
        title: v.title,
        note: v.note || undefined,
        receiptUrl: v.receiptUrl || undefined,
      },
      user
    );
    revalidatePath("/partners");
    return { ok: true, id: doc.id };
  });
}

export async function voidPartnerEntry(id, reason) {
  return run(async () => {
    const user = await requireRole(WRITER_ROLES);
    await connectDB();
    if (!mongoose.isValidObjectId(id)) throw new AppError("Entry not found", 404);
    await voidWithAudit(PartnerEntry, id, reason, user);
    revalidatePath("/partners");
    revalidatePath(`/partners/${id}`);
    return { ok: true };
  });
}
