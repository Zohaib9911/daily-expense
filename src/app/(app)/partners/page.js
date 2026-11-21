import Link from "next/link";
import { ArrowRightLeft, HandCoins, Plus, Receipt, Scale } from "lucide-react";
import Card from "@/components/ui/Card";
import MoneyText from "@/components/ui/MoneyText";
import EmptyState from "@/components/ui/EmptyState";
import StatusBadge from "@/components/ui/StatusBadge";
import { requirePageRole } from "@/lib/auth-helpers";
import connectDB from "@/lib/db";
import { dayRange, formatDate } from "@/lib/dates";
import { formatPKR } from "@/lib/format";
import { WRITER_ROLES } from "@/lib/nav";
import { getPartnerNames, partnerTotals } from "@/lib/partners";
import { addMonths, currentMonth, monthRange } from "@/lib/salary";
import { btnGhost, btnPrimary, inputClass } from "@/lib/ui";
import { PARTNER_ENTRY_TYPES } from "@/lib/validation/partner";
import PartnerEntry from "@/models/PartnerEntry";

export const metadata = { title: "Partner Accounts" };

const PAGE_SIZE = 25;
const one = (v) => (Array.isArray(v) ? v[0] : v);
const KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

const TYPE = {
  expense: { label: "Spent", icon: Receipt, bg: "bg-red-50 text-red-600", money: "out" },
  income: { label: "Received", icon: HandCoins, bg: "bg-green-50 text-green-600", money: "in" },
  transfer: { label: "Transfer", icon: ArrowRightLeft, bg: "bg-blue-50 text-blue-900", money: "neutral" },
};

/** ?range=all (default) | month | last | custom&from&to  ->  { range, match, label } */
function resolveRange(sp) {
  const r = one(sp.range);
  if (r === "month" || r === "last") {
    const m = r === "month" ? currentMonth() : addMonths(currentMonth(), -1);
    const { start, end } = monthRange(m);
    return { range: r, match: { date: { $gte: start, $lt: end } }, label: r === "month" ? "This month" : "Last month" };
  }
  const from = one(sp.from);
  const to = one(sp.to);
  if (r === "custom" && KEY_RE.test(from || "") && KEY_RE.test(to || "")) {
    const [a, b] = from <= to ? [from, to] : [to, from];
    return { range: "custom", from: a, to: b, match: { date: { $gte: dayRange(a).start, $lt: dayRange(b).end } }, label: `${formatDate(dayRange(a).start)} to ${formatDate(dayRange(b).start)}` };
  }
  return { range: "all", match: {}, label: "All time" };
}

function Stat({ label, children, hint }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-0.5 text-lg">{children}</p>
      {hint && <p className="text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function PartnerCard({ name, t }) {
  const holding = t.holding;
  return (
    <Card className="space-y-3">
      <h3 className="truncate text-base font-bold text-slate-900">{name}</h3>
      <dl className="space-y-1.5 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-slate-600">Spent for the company</dt>
          <dd><MoneyText amount={t.spent} type="out" /></dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-slate-600">Received in his account</dt>
          <dd><MoneyText amount={t.received} type="in" /></dd>
        </div>
        {(t.sent > 0 || t.got > 0) && (
          <>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-600">Sent to the other partner</dt>
              <dd><MoneyText amount={t.sent} type="out" /></dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-slate-600">Got from the other partner</dt>
              <dd><MoneyText amount={t.got} type="in" /></dd>
            </div>
          </>
        )}
      </dl>
      <div className={`rounded-xl px-3 py-3 ${holding >= 0 ? "bg-green-50" : "bg-red-50"}`}>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-semibold text-slate-900">Balance</span>
          <MoneyText amount={holding} type={holding >= 0 ? "in" : "out"} className="text-xl" />
        </div>
        <p className="mt-1 text-xs text-slate-600">
          {holding > 0
            ? `${name} is holding Rs ${holding.toLocaleString("en-US")} of company money.`
            : holding < 0
              ? `${name} has paid Rs ${Math.abs(holding).toLocaleString("en-US")} more than he has received back.`
              : "Even: received and spent are equal."}
        </p>
      </div>
    </Card>
  );
}

export default async function PartnersPage({ searchParams }) {
  const sp = await searchParams;
  await requirePageRole(WRITER_ROLES);
  await connectDB();

  const rng = resolveRange(sp);
  const type = PARTNER_ENTRY_TYPES.includes(one(sp.type)) ? one(sp.type) : "";
  const partner = ["a", "b"].includes(one(sp.partner)) ? one(sp.partner) : "";
  const page = Math.max(1, parseInt(one(sp.page), 10) || 1);

  const filter = { ...rng.match };
  if (type) filter.type = type;
  if (partner) filter.$or = [{ partner }, ...(type === "transfer" || !type ? [{ toPartner: partner }] : [])];

  const [names, totals, count, docs] = await Promise.all([
    getPartnerNames(),
    partnerTotals(rng.match),
    PartnerEntry.countDocuments(filter),
    PartnerEntry.find(filter).sort({ date: -1, createdAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).populate("createdBy", "name").lean(),
  ]);
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  const rangeQuery = (r) => {
    const q = new URLSearchParams();
    if (r !== "all") q.set("range", r);
    return q.toString() ? `?${q}` : "";
  };
  const href = (p) => {
    const q = new URLSearchParams();
    if (rng.range !== "all") q.set("range", rng.range);
    if (rng.range === "custom") {
      q.set("from", rng.from);
      q.set("to", rng.to);
    }
    if (type) q.set("type", type);
    if (partner) q.set("partner", partner);
    if (p > 1) q.set("page", String(p));
    return q.toString() ? `?${q}` : "?";
  };

  const net = totals.net;
  const settle = totals.settlement;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Period">
        {[
          ["all", "All time"],
          ["month", "This month"],
          ["last", "Last month"],
        ].map(([r, label]) => (
          <Link
            key={r}
            href={`/partners${rangeQuery(r)}`}
            aria-current={rng.range === r ? "true" : undefined}
            className={`flex min-h-11 items-center justify-center rounded-xl text-sm font-semibold ${rng.range === r ? "bg-blue-900 text-white" : "bg-white text-slate-700 shadow-sm"}`}
          >
            {label}
          </Link>
        ))}
      </div>
      <details className="rounded-2xl bg-white p-3 shadow-sm" open={rng.range === "custom"}>
        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-slate-700">Pick your own dates</summary>
        <form method="get" className="mt-2 grid grid-cols-2 gap-3">
          <input type="hidden" name="range" value="custom" />
          <div className="min-w-0">
            <label htmlFor="pf-from" className="mb-1 block text-xs font-medium text-slate-600">From</label>
            <input id="pf-from" type="date" name="from" required defaultValue={rng.from || ""} className={inputClass} />
          </div>
          <div className="min-w-0">
            <label htmlFor="pf-to" className="mb-1 block text-xs font-medium text-slate-600">To</label>
            <input id="pf-to" type="date" name="to" required defaultValue={rng.to || ""} className={inputClass} />
          </div>
          <button type="submit" className={`${btnPrimary} col-span-2`}>Show</button>
        </form>
      </details>
      <p className="text-xs text-slate-500">Showing {rng.label}</p>

      <Card title="Company total">
        <div className="grid grid-cols-3 gap-3">
          <Stat label="Total spent"><MoneyText amount={totals.totalSpent} type="out" /></Stat>
          <Stat label="Total received"><MoneyText amount={totals.totalReceived} type="in" /></Stat>
          <Stat label={net > 0 ? "In profit" : net < 0 ? "In loss" : "Even"}>
            <MoneyText amount={net} type={net >= 0 ? "in" : "out"} />
          </Stat>
        </div>
        <p className="mt-3 rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
          Total received minus total spent by both partners. Transfers between you two don&apos;t change it.
        </p>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <PartnerCard name={names.a} t={totals.a} />
        <PartnerCard name={names.b} t={totals.b} />
      </div>

      <Card>
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-900">
            <Scale size={20} />
          </span>
          <div className="min-w-0 text-sm">
            <p className="font-semibold text-slate-900">To make both partners equal (50/50)</p>
            {settle ? (
              <p className="mt-0.5 text-slate-700">
                <span className="font-semibold">{names[settle.from]}</span> should send <MoneyText amount={settle.amount} type="neutral" /> to{" "}
                <span className="font-semibold">{names[settle.to]}</span>.
              </p>
            ) : (
              <p className="mt-0.5 text-slate-700">Nobody owes anything: both balances are equal.</p>
            )}
            <p className="mt-1 text-xs text-slate-500">Worked out from the two balances above. When the money is sent, record it as a Transfer.</p>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <Link href="/partners/new?type=expense" className={`${btnPrimary} min-h-12 !bg-red-600 hover:!bg-red-700`}>
          <Plus size={18} />
          Money spent
        </Link>
        <Link href="/partners/new?type=income" className={`${btnPrimary} min-h-12`}>
          <Plus size={18} />
          Payment received
        </Link>
        <Link href="/partners/new?type=transfer" className={`${btnGhost} min-h-12`}>
          <ArrowRightLeft size={18} />
          Transfer
        </Link>
      </div>

      <Card title="Entries">
        <form method="get" className="mb-3 grid grid-cols-2 gap-3">
          {rng.range !== "all" && <input type="hidden" name="range" value={rng.range} />}
          {rng.range === "custom" && (
            <>
              <input type="hidden" name="from" value={rng.from} />
              <input type="hidden" name="to" value={rng.to} />
            </>
          )}
          <div className="min-w-0">
            <label htmlFor="f-type" className="mb-1 block text-xs font-medium text-slate-600">Type</label>
            <select id="f-type" name="type" defaultValue={type} className={inputClass}>
              <option value="">All types</option>
              <option value="expense">Spent</option>
              <option value="income">Received</option>
              <option value="transfer">Transfers</option>
            </select>
          </div>
          <div className="min-w-0">
            <label htmlFor="f-partner" className="mb-1 block text-xs font-medium text-slate-600">Partner</label>
            <select id="f-partner" name="partner" defaultValue={partner} className={inputClass}>
              <option value="">Both</option>
              <option value="a">{names.a}</option>
              <option value="b">{names.b}</option>
            </select>
          </div>
          <button type="submit" className={`${btnGhost} col-span-2`}>Apply filter</button>
        </form>

        {docs.length === 0 ? (
          <EmptyState title="No entries yet" description="Add what you spent for the company, the payments that came into your accounts, or a transfer between you two." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {docs.map((e) => {
              const t = TYPE[e.type];
              const Icon = t.icon;
              const sub =
                e.type === "expense"
                  ? `Paid by ${names[e.partner]}`
                  : e.type === "income"
                    ? `Received in ${names[e.partner]}'s account`
                    : `${names[e.partner]} → ${names[e.toPartner]}`;
              return (
                <li key={String(e._id)}>
                  <Link href={`/partners/${e._id}`} className={`flex min-h-16 items-center gap-3 py-3 ${e.isVoided ? "opacity-60" : ""}`}>
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${t.bg}`}>
                      <Icon size={20} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-slate-900">{e.title}</span>
                      <span className="block truncate text-xs text-slate-500">
                        {sub} · {formatDate(e.date)}
                      </span>
                      {(e.isVoided || e.isBackdated) && (
                        <span className="mt-1 flex gap-1.5">
                          {e.isVoided && <StatusBadge status="voided" />}
                          {e.isBackdated && !e.isVoided && <StatusBadge status="backdated" label="Backdated" />}
                        </span>
                      )}
                    </span>
                    <MoneyText amount={e.amount} type={t.money} className={e.isVoided ? "line-through" : ""} />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        {pages > 1 && (
          <div className="mt-3 flex items-center justify-between gap-3">
            {page > 1 ? <Link href={href(page - 1)} className={btnGhost}>Newer</Link> : <span />}
            <span className="text-xs text-slate-500">Page {page} of {pages}</span>
            {page < pages ? <Link href={href(page + 1)} className={btnGhost}>Older</Link> : <span />}
          </div>
        )}
      </Card>
      <p className="text-center text-xs text-slate-500">{formatPKR(totals.totalSpent)} spent and {formatPKR(totals.totalReceived)} received in {totals.entries} entries.</p>
    </div>
  );
}
