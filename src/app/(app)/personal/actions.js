"use server";

import mongoose from "mongoose";
import { revalidatePath } from "next/cache";
import connectDB from "@/lib/db";
import PersonalEntry from "@/models/PersonalEntry";
import { AppError, requireRole } from "@/lib/auth-helpers";
import { createWithAudit, updateWithAudit, voidWithAudit } from "@/lib/audit";
import { dayKey, entryDateFromKey } from "@/lib/dates";
import { uploadExists } from "@/lib/uploads";
import { fieldErrors } from "@/lib/validation/expense";
import { personalEntrySchema } from "@/lib/validation/personal";

// Personal Account: the OWNER's private sheet. EVERY action here is admin-only (requireRole(["admin"])), so the manager and
// viewers can neither read nor change it, whatever they send. Writes go through the audit helpers; entries are never deleted.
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

async function parse(input, existingReceipt = "") {
  const parsed = personalEntrySchema.safeParse(input);
  if (!parsed.success) {
    const errors = fieldErrors(parsed.error);
    return { fail: { ok: false, error: Object.values(errors)[0], fieldErrors: errors } };
  }
  const v = parsed.data;
  if (v.receiptUrl && v.receiptUrl !== existingReceipt && !(await uploadExists(v.receiptUrl))) {
    return { fail: { ok: false, error: "The photo was not found. Please upload it again.", fieldErrors: { receiptUrl: "Please upload the photo again" } } };
  }
  return { v };
}

export async function createPersonalEntry(input) {
  return run(async () => {
    const user = await requireRole(["admin"]);
    await connectDB();
    const { v, fail } = await parse(input);
    if (fail) return fail;

    const doc = await createWithAudit(
      PersonalEntry,
      {
        type: v.type,
        amount: v.amount,
        date: entryDateFromKey(v.date),
        title: v.title,
        note: v.note || undefined,
        receiptUrl: v.receiptUrl || undefined,
      },
      user
    );
    revalidatePath("/personal");
    return { ok: true, id: doc.id };
  });
}

export async function updatePersonalEntry(id, input) {
  return run(async () => {
    const user = await requireRole(["admin"]);
    await connectDB();
    if (!mongoose.isValidObjectId(id)) throw new AppError("Entry not found", 404);
    const existing = await PersonalEntry.findById(id).setOptions({ showVoided: true }).lean();
    if (!existing || existing.isVoided) throw new AppError("Entry not found", 404);

    const { v, fail } = await parse(input, existing.receiptUrl || "");
    if (fail) return fail;

    const updates = {
      type: v.type,
      amount: v.amount,
      title: v.title,
      note: v.note || undefined,
      receiptUrl: v.receiptUrl || undefined,
    };
    // Keep the original time of day unless the day itself was changed.
    if (dayKey(existing.date) !== v.date) updates.date = entryDateFromKey(v.date);

    await updateWithAudit(PersonalEntry, id, updates, user);
    revalidatePath("/personal");
    revalidatePath(`/personal/${id}`);
    return { ok: true, id };
  });
}

export async function voidPersonalEntry(id, reason) {
  return run(async () => {
    const user = await requireRole(["admin"]);
    await connectDB();
    if (!mongoose.isValidObjectId(id)) throw new AppError("Entry not found", 404);
    await voidWithAudit(PersonalEntry, id, reason, user);
    revalidatePath("/personal");
    revalidatePath(`/personal/${id}`);
    return { ok: true };
  });
}
