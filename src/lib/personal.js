import connectDB from "@/lib/db";
import PersonalEntry from "@/models/PersonalEntry";

// Server-only. The owner's personal account:
//   balance = money added (income) - money spent (expense)   ("how much is in my account")
// Voided entries are never counted (the model's default guard). `match` is a Mongo filter (e.g. a date range); the balance
// "right now" is always the all-time figure, whatever period is being looked at.
export async function personalTotals(match = {}) {
  await connectDB();
  const rows = await PersonalEntry.aggregate([
    { $match: match },
    { $group: { _id: "$type", total: { $sum: "$amount" }, n: { $sum: 1 } } },
  ]);
  const pick = (t) => rows.find((r) => r._id === t) ?? { total: 0, n: 0 };
  const received = pick("income").total;
  const spent = pick("expense").total;
  return { received, spent, net: received - spent, entries: pick("income").n + pick("expense").n };
}
