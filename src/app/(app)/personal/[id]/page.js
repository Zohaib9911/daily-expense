import mongoose from "mongoose";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Pencil, PiggyBank, Receipt } from "lucide-react";
import Card from "@/components/ui/Card";
import MoneyText from "@/components/ui/MoneyText";
import StatusBadge from "@/components/ui/StatusBadge";
import AuditHistory from "@/components/AuditHistory";
import VoidRecordButton from "@/components/VoidRecordButton";
import { requirePageRole } from "@/lib/auth-helpers";
import connectDB from "@/lib/db";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatPKR } from "@/lib/format";
import { btnGhost } from "@/lib/ui";
import AuditLog from "@/models/AuditLog";
import PersonalEntry from "@/models/PersonalEntry";
import { voidPersonalEntry } from "../actions";

export const metadata = { title: "Personal entry" };

const TYPE = {
  expense: { label: "Money spent", icon: Receipt, bg: "bg-red-50 text-red-600", money: "out" },
  income: { label: "Money added", icon: PiggyBank, bg: "bg-green-50 text-green-600", money: "in" },
};

function Row({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-sm text-slate-500">{label}</dt>
      <dd className="min-w-0 break-words text-right text-sm font-medium text-slate-900">{children}</dd>
    </div>
  );
}

export default async function PersonalEntryPage({ params }) {
  const { id } = await params;
  await requirePageRole(["admin"]); // owner only
  if (!mongoose.isValidObjectId(id)) notFound();

  await connectDB();
  const e = await PersonalEntry.findById(id).setOptions({ showVoided: true }).populate("createdBy voidedBy", "name").lean();
  if (!e) notFound();

  const logs = await AuditLog.find({ collectionName: "personalentries", recordId: e._id }).sort({ timestamp: -1, _id: -1 }).lean();
  const history = logs.map((l) => ({
    id: String(l._id),
    action: l.action,
    userName: l.userName || "",
    timestamp: l.timestamp.toISOString(),
    oldValue: l.oldValue ?? null,
    newValue: l.newValue ?? null,
  }));

  const t = TYPE[e.type];
  const Icon = t.icon;

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex items-center gap-3">
          <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${t.bg}`}>
            <Icon size={24} />
          </span>
          <div className="min-w-0">
            <p className="truncate text-base font-semibold text-slate-900">{e.title}</p>
            <p className="text-sm text-slate-500">
              {t.label} · {formatDate(e.date)}
            </p>
          </div>
        </div>
        <p className="mt-3 text-3xl">
          <MoneyText amount={e.amount} type={t.money} className={e.isVoided ? "line-through opacity-60" : ""} />
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {e.isVoided && <StatusBadge status="voided" />}
          {e.isBackdated && <StatusBadge status="backdated" label="Backdated" />}
        </div>
      </Card>

      <Card title="Details">
        <dl className="divide-y divide-slate-100">
          <Row label="Type">{t.label}</Row>
          <Row label="Amount">{formatPKR(e.amount)}</Row>
          <Row label="Note">{e.note || "—"}</Row>
          <Row label="Entered by">
            {e.createdBy?.name || "Unknown"}
            <span className="block text-xs font-normal text-slate-500">{formatDateTime(e.createdAt)}</span>
          </Row>
        </dl>
      </Card>

      {e.isVoided && (
        <Card title="Voided" className="border border-red-200 bg-red-50">
          <p className="text-sm text-red-800">{e.voidReason}</p>
          <p className="mt-1 text-xs text-red-700">
            by {e.voidedBy?.name || "Unknown"}
            {e.voidedAt && `, ${formatDateTime(e.voidedAt)}`}
          </p>
        </Card>
      )}

      {e.receiptUrl && (
        <Card title="Photo">
          <a href={e.receiptUrl} target="_blank" rel="noopener" aria-label="Open the photo full size">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={e.receiptUrl} alt="Bill" className="max-h-[70dvh] w-full rounded-xl bg-slate-100 object-contain" />
          </a>
        </Card>
      )}

      {!e.isVoided && (
        <>
          <Link href={`/personal/${id}/edit`} className={`${btnGhost} min-h-12 w-full`}>
            <Pencil size={18} />
            Edit this entry
          </Link>
          <VoidRecordButton
            action={voidPersonalEntry}
            id={id}
            title="Void this entry?"
            description={`${t.label}, ${formatPKR(e.amount)}. It stays in the history, marked as voided, and is no longer counted in your balance.`}
            successMessage="Entry voided"
            label="Void this entry"
            className="w-full justify-center"
          />
        </>
      )}

      <Card title="History">
        <AuditHistory entries={history} />
      </Card>
    </div>
  );
}
