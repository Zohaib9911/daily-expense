import PersonalEntry from "@/models/PersonalEntry";
import { personalTotals } from "@/lib/personal";
import { inRange } from "@/lib/reports/common";

// The owner's personal account (OWNER ONLY report): money added, money spent, what is left, and every entry in the period.
// "Balance right now" is always the all-time balance; the other figures follow the chosen period. Voided entries never count.
export async function buildPersonalReport(r) {
  const [period, now, docs] = await Promise.all([
    personalTotals(inRange(r)),
    personalTotals({}),
    PersonalEntry.find(inRange(r)).sort({ date: 1, createdAt: 1 }).lean(),
  ]);

  const rows = docs.map((e) => ({
    date: e.date,
    type: e.type === "expense" ? "Spent" : "Added",
    title: e.title,
    added: e.type === "income" ? e.amount : null,
    spent: e.type === "expense" ? e.amount : null,
    note: e.note || "",
    _href: `/personal/${e._id}`,
  }));

  return {
    key: "personal",
    title: "Personal account",
    filename: "personal-account",
    range: r,
    summary: [
      { label: "Money added (this period)", value: period.received, kind: "money", tone: "in" },
      { label: "Money spent (this period)", value: period.spent, kind: "money", tone: "out" },
      { label: period.net >= 0 ? "Left over (this period)" : "Short by (this period)", value: period.net, kind: "money", tone: "auto" },
      { label: "Balance in the account right now", value: now.net, kind: "money", tone: "auto" },
    ],
    tables: [
      {
        id: "entries",
        title: "All entries",
        note: "Balance = money added minus money spent, everything so far. Voided entries are not included.",
        columns: [
          { key: "date", label: "Date", type: "date", link: true },
          { key: "type", label: "Type", type: "text" },
          { key: "title", label: "What for / from", type: "text", w: 4 },
          { key: "added", label: "Added", type: "money", tone: "in" },
          { key: "spent", label: "Spent", type: "money", tone: "out" },
          { key: "note", label: "Note", type: "text", w: 4 },
        ],
        rows,
        totals: { date: "Total", added: period.received, spent: period.spent },
      },
    ],
  };
}
