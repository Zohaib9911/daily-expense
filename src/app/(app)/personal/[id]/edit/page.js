import mongoose from "mongoose";
import { notFound, redirect } from "next/navigation";
import { requirePageRole } from "@/lib/auth-helpers";
import connectDB from "@/lib/db";
import { dayKey, todayKarachi } from "@/lib/dates";
import PersonalEntry from "@/models/PersonalEntry";
import FreshOnVisit from "@/components/FreshOnVisit";
import PersonalEntryForm from "../../PersonalEntryForm";

export const metadata = { title: "Edit personal entry" };

export default async function EditPersonalEntryPage({ params }) {
  const { id } = await params;
  await requirePageRole(["admin"]); // owner only
  if (!mongoose.isValidObjectId(id)) notFound();

  await connectDB();
  const e = await PersonalEntry.findById(id).setOptions({ showVoided: true }).lean();
  if (!e) notFound();
  if (e.isVoided) redirect(`/personal/${id}`); // a voided entry can't be edited

  const initial = {
    type: e.type,
    amount: String(e.amount),
    date: dayKey(e.date),
    title: e.title,
    note: e.note || "",
    receiptUrl: e.receiptUrl || "",
  };
  return (
    <FreshOnVisit resetKey={id}>
      <PersonalEntryForm mode="edit" entryId={id} initial={initial} today={todayKarachi()} />
    </FreshOnVisit>
  );
}
