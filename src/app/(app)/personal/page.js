import Link from "next/link";
import { PiggyBank, Plus, Receipt } from "lucide-react";
import Card from "@/components/ui/Card";
import MoneyText from "@/components/ui/MoneyText";
import EmptyState from "@/components/ui/EmptyState";
import StatusBadge from "@/components/ui/StatusBadge";
import { requirePageRole } from "@/lib/auth-helpers";
import connectDB from "@/lib/db";
import { formatDate } from "@/lib/dates";
import { personalTotals } from "@/lib/personal";
import { resolvePeriod } from "@/lib/period";
import { btnGhost, btnPrimary, inputClass } from "@/lib/ui";
import { PERSONAL_ENTRY_TYPES } from "@/lib/validation/personal";
import PersonalEntry from "@/models/PersonalEntry";

export const metadata = { title: "Personal Account" };

const PAGE_SIZE = 25;
const one = (v) => (Array.isArray(v) ? v[0] : v);

const TYPE = {
  expense: { icon: Receipt, bg: "bg-red-50 text-red-600", money: "out" },
  income: { icon: PiggyBank, bg: "bg-green-50 text-green-600", money: "in" },
};

// The owner's private sheet: admin only (everyone else is sent back to the dashboard, and every action checks again).
export default async function PersonalPage({ searchParams }) {
  const sp = await searchParams;
  await requirePageRole(["admin"]);
  await connectDB();

  const rng = resolvePeriod(sp);
  const type = PERSONAL_ENTRY_TYPES.includes(one(sp.type)) ? one(sp.type) : "";
  const page = Math.max(1, parseInt(one(sp.page), 10) || 1);
  const filter = { ...rng.match };
  if (type) filter.type = type;

  const [now, period, count, docs] = await Promise.all([
    personalTotals({}), // the balance right now is always everything so far
    rng.range === "all" ? null : personalTotals(rng.match),
    PersonalEntry.countDocuments(filter),
    PersonalEntry.find(filter).sort({ date: -1, createdAt: -1 }).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).lean(),
  ]);
  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));
  const shown = period ?? now;

  const rangeQuery = (r) => (r === "all" ? "" : `?range=${r}`);
  const href = (p) => {
    const q = new URLSearchParams();
    if (rng.range !== "all") q.set("range", rng.range);
    if (rng.range === "custom") {
      q.set("from", rng.from);
      q.set("to", rng.to);
    }
    if (type) q.set("type", type);
    if (p > 1) q.set("page", String(p));
    return q.toString() ? `?${q}` : "?";
  };

  return (
    <div className="space-y-4">
      <Card className={now.net >= 0 ? "bg-green-50" : "bg-red-50"}>
        <p className="text-sm font-medium text-slate-600">Balance in my personal account</p>
        <p className="mt-1 text-4xl">
          <MoneyText amount={now.net} type={now.net >= 0 ? "in" : "out"} />
        </p>
        <p className="mt-2 text-sm text-slate-600">
          Money added <MoneyText amount={now.received} type="in" className="text-sm" /> minus money spent{" "}
          <MoneyText amount={now.spent} type="out" className="text-sm" />, everything so far.
        </p>
        {now.net < 0 && <p className="mt-1 text-xs text-red-700">The balance is below zero: more was spent than was added. Add the missing money (for example an opening balance) as &quot;Money added&quot;.</p>}
      </Card>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Link href="/personal/new?type=expense" className={`${btnPrimary} min-h-12 !bg-red-600 hover:!bg-red-700`}>
          <Plus size={18} />
          Money spent
        </Link>
        <Link href="/personal/new?type=income" className={`${btnPrimary} min-h-12`}>
          <Plus size={18} />
          Money added
        </Link>
      </div>

      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Period">
        {[
          ["all", "All time"],
          ["month", "This month"],
          ["last", "Last month"],
        ].map(([r, label]) => (
          <Link
            key={r}
            href={`/personal${rangeQuery(r)}`}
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

      <Card title={rng.range === "all" ? "Totals" : `In ${rng.label}`}>
        <div className="grid grid-cols-3 gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Money added</p>
            <p className="mt-0.5 text-lg"><MoneyText amount={shown.received} type="in" /></p>
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">Money spent</p>
            <p className="mt-0.5 text-lg"><MoneyText amount={shown.spent} type="out" /></p>
          </div>
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">{shown.net >= 0 ? "Left over" : "Short by"}</p>
            <p className="mt-0.5 text-lg"><MoneyText amount={Math.abs(shown.net)} type={shown.net >= 0 ? "in" : "out"} /></p>
          </div>
        </div>
      </Card>

      <Card title="Entries">
        <form method="get" className="mb-3 grid grid-cols-2 gap-3">
          {rng.range !== "all" && <input type="hidden" name="range" value={rng.range} />}
          {rng.range === "custom" && (
            <>
              <input type="hidden" name="from" value={rng.from} />
              <input type="hidden" name="to" value={rng.to} />
            </>
          )}
          <div className="col-span-2 min-w-0 sm:col-span-1">
            <label htmlFor="f-type" className="mb-1 block text-xs font-medium text-slate-600">Type</label>
            <select id="f-type" name="type" defaultValue={type} className={inputClass}>
              <option value="">All entries</option>
              <option value="expense">Money spent</option>
              <option value="income">Money added</option>
            </select>
          </div>
          <button type="submit" className={`${btnGhost} col-span-2 sm:col-span-1 sm:self-end`}>Apply filter</button>
        </form>

        {docs.length === 0 ? (
          <EmptyState
            title="No entries yet"
            description='Start with the money you have now: add it as "Money added" (for example titled Opening balance). Then record what you spend.'
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {docs.map((e) => {
              const t = TYPE[e.type];
              const Icon = t.icon;
              return (
                <li key={String(e._id)}>
                  <Link href={`/personal/${e._id}`} className={`flex min-h-16 items-center gap-3 py-3 ${e.isVoided ? "opacity-60" : ""}`}>
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${t.bg}`}>
                      <Icon size={20} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-slate-900">{e.title}</span>
                      <span className="block truncate text-xs text-slate-500">
                        {e.type === "expense" ? "Spent" : "Added"} · {formatDate(e.date)}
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
      <p className="text-center text-xs text-slate-500">Only you (the owner) can see this page.</p>
    </div>
  );
}
