import mongoose from "mongoose";
import { notFound, redirect } from "next/navigation";
import { requirePageRole } from "@/lib/auth-helpers";
import connectDB from "@/lib/db";
import { dayKey, todayKarachi } from "@/lib/dates";
import { getPartnerNames } from "@/lib/partners";
import PartnerEntry from "@/models/PartnerEntry";
import FreshOnVisit from "@/components/FreshOnVisit";
import PartnerEntryForm from "../../PartnerEntryForm";

export const metadata = { title: "Edit partner entry" };

// OWNER ONLY: the manager is sent away by requirePageRole (and updatePartnerEntry refuses again on the server).
export default async function EditPartnerEntryPage({ params }) {
  const { id } = await params;
  await requirePageRole(["admin"]);
  if (!mongoose.isValidObjectId(id)) notFound();

  await connectDB();
  const [e, names] = await Promise.all([PartnerEntry.findById(id).setOptions({ showVoided: true }).lean(), getPartnerNames()]);
  if (!e) notFound();
  if (e.isVoided) redirect(`/partners/${id}`); // a voided entry can't be edited

  const initial = {
    type: e.type,
    partner: e.partner,
    amount: String(e.amount),
    date: dayKey(e.date),
    title: e.title,
    note: e.note || "",
    receiptUrl: e.receiptUrl || "",
  };

  return (
    <FreshOnVisit resetKey={id}>
      <PartnerEntryForm mode="edit" entryId={id} names={names} initial={initial} today={todayKarachi()} />
    </FreshOnVisit>
  );
}
