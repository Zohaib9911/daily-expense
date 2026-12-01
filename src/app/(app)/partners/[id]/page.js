import mongoose from "mongoose";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowRightLeft, HandCoins, Pencil, Receipt } from "lucide-react";
import Card from "@/components/ui/Card";
import MoneyText from "@/components/ui/MoneyText";
import StatusBadge from "@/components/ui/StatusBadge";
import AuditHistory from "@/components/AuditHistory";
import VoidRecordButton from "@/components/VoidRecordButton";
import { requirePageRole } from "@/lib/auth-helpers";
import { btnGhost } from "@/lib/ui";
import connectDB from "@/lib/db";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatPKR } from "@/lib/format";
import { WRITER_ROLES } from "@/lib/nav";
import { getPartnerNames } from "@/lib/partners";
import AuditLog from "@/models/AuditLog";
import PartnerEntry from "@/models/PartnerEntry";
import { voidPartnerEntry } from "../actions";

export const metadata = { title: "Partner entry" };

const TYPE = {
  expense: { label: "Money spent", icon: Receipt, bg: "bg-red-50 text-red-600", money: "out" },
  income: { label: "Payment received", icon: HandCoins, bg: "bg-green-50 text-green-600", money: "in" },
  transfer: { label: "Transfer between partners", icon: ArrowRightLeft, bg: "bg-blue-50 text-blue-900", money: "neutral" },
};

function Row({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <dt className="shrink-0 text-sm text-slate-500">{label}</dt>
      <dd className="min-w-0 break-words text-right text-sm font-medium text-slate-900">{children}</dd>
    </div>
  );
}

export default async function PartnerEntryPage({ params }) {
  const { id } = await params;
  const user = await requirePageRole(WRITER_ROLES);
  if (!mongoose.isValidObjectId(id)) notFound();

  await connectDB();
  const [e, names] = await Promise.all([
    PartnerEntry.findById(id).setOptions({ showVoided: true }).populate("createdBy voidedBy", "name").lean(),
    getPartnerNames(),
  ]);
  if (!e) notFound();

  const logs = await AuditLog.find({ collectionName: "partnerentries", recordId: e._id }).sort({ timestamp: -1, _id: -1 }).lean();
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
  const who =
    e.type === "expense"
      ? `Paid by ${names[e.partner]}`
      : e.type === "income"
        ? `Received in ${names[e.partner]}'s account`
        : `${names[e.partner]} sent to ${names[e.toPartner]}`;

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
        <p className="mt-1 text-sm font-medium text-slate-700">{who}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {e.isVoided && <StatusBadge status="voided" />}
          {e.isBackdated && <StatusBadge status="backdated" label="Backdated" />}
        </div>
      </Card>

      <Card title="Details">
        <dl className="divide-y divide-slate-100">
          <Row label="Type">{t.label}</Row>
          <Row label={e.type === "transfer" ? "From" : e.type === "income" ? "Account" : "Paid by"}>{names[e.partner]}</Row>
          {e.type === "transfer" && <Row label="To">{names[e.toPartner]}</Row>}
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
            <img src={e.receiptUrl} alt="Receipt" className="max-h-[70dvh] w-full rounded-xl bg-slate-100 object-contain" />
          </a>
        </Card>
      )}

      {user.role === "admin" && !e.isVoided && (
        <Link href={`/partners/${id}/edit`} className={`${btnGhost} min-h-12 w-full`}>
          <Pencil size={18} />
          Edit this entry
        </Link>
      )}
      {user.role !== "admin" && !e.isVoided && (
        <p className="rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-700">Only the owner can change an entry after it is saved. Ask the owner if something needs correcting.</p>
      )}

      {!e.isVoided && (
        <VoidRecordButton
          action={voidPartnerEntry}
          id={id}
          title="Void this entry?"
          description={`${t.label}, ${formatPKR(e.amount)} (${who}). It stays in the history, marked as voided, and is no longer counted in the totals.`}
          successMessage="Entry voided"
          label="Void this entry"
          className="w-full justify-center"
        />
      )}

      <Card title="History">
        <AuditHistory entries={history} />
      </Card>
    </div>
  );
}
