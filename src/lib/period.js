import { dayRange, formatDate } from "@/lib/dates";
import { addMonths, currentMonth, monthRange } from "@/lib/salary";

// Period tabs used by the Partner Accounts and Personal Account pages (plain links + a GET form, no JavaScript needed).
//   ?range=all (default, no filter) | month | last | custom&from=yyyy-MM-dd&to=yyyy-MM-dd
const KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const one = (v) => (Array.isArray(v) ? v[0] : v);

/** -> { range, from?, to?, match, label }; `match` is a Mongo filter on `date` ({} for all time). */
export function resolvePeriod(sp) {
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
    return {
      range: "custom",
      from: a,
      to: b,
      match: { date: { $gte: dayRange(a).start, $lt: dayRange(b).end } },
      label: `${formatDate(dayRange(a).start)} to ${formatDate(dayRange(b).start)}`,
    };
  }
  return { range: "all", match: {}, label: "All time" };
}
