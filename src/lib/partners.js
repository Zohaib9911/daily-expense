import connectDB from "@/lib/db";
import PartnerEntry from "@/models/PartnerEntry";
import Settings from "@/models/Settings";
import { otherPartner } from "@/lib/validation/partner";

// Server-only. The partners' books: who spent what for the company, whose account received the customers' money, and
// transfers between the two partners.
//
//   spent(p)     = expenses paid by p                      received(p) = income that landed in p's account
//   sent(p)      = transfers p sent to the other           got(p)      = transfers p received from the other
//   holding(p)   = received - spent - sent + got           (company money p is holding; NEGATIVE = p paid more out of his own
//                                                           pocket than he has received back)
//   company net  = total received - total spent = holding(a) + holding(b)   (transfers cancel out)
//   to be equal (50/50 partners) the one with the higher holding sends  (holding(a) - holding(b)) / 2  to the other.
// Voided entries are never counted (the model's default guard).

/** { a: "Zohaib", b: "Yousaf" } from Settings. */
export async function getPartnerNames() {
  await connectDB();
  const s = await Settings.getSingleton();
  return { a: s.partnerAName || "Zohaib", b: s.partnerBName || "Yousaf" };
}

/** Totals for the entries inside `match` (a Mongo filter, e.g. a date range). */
export async function partnerTotals(match = {}) {
  await connectDB();
  const rows = await PartnerEntry.aggregate([
    { $match: match },
    { $group: { _id: { type: "$type", partner: "$partner" }, total: { $sum: "$amount" }, n: { $sum: 1 } } },
  ]);
  const base = () => ({ spent: 0, received: 0, sent: 0, got: 0, count: 0 });
  const p = { a: base(), b: base() };
  for (const r of rows) {
    const who = p[r._id.partner];
    who.count += r.n;
    if (r._id.type === "expense") who.spent += r.total;
    else if (r._id.type === "income") who.received += r.total;
    else if (r._id.type === "transfer") {
      who.sent += r.total;
      p[otherPartner(r._id.partner)].got += r.total;
    }
  }
  for (const k of ["a", "b"]) p[k].holding = p[k].received - p[k].spent - p[k].sent + p[k].got;

  const totalSpent = p.a.spent + p.b.spent;
  const totalReceived = p.a.received + p.b.received;
  // Equal split: the partner holding more sends half of the difference to the other.
  const diff = p.a.holding - p.b.holding;
  const settle = Math.round(Math.abs(diff) / 2);
  return {
    a: p.a,
    b: p.b,
    totalSpent,
    totalReceived,
    net: totalReceived - totalSpent,
    entries: p.a.count + p.b.count,
    settlement: settle > 0 ? { from: diff > 0 ? "a" : "b", to: diff > 0 ? "b" : "a", amount: settle } : null,
  };
}
