import PartnerEntry from "@/models/PartnerEntry";
import { getPartnerNames, partnerTotals } from "@/lib/partners";
import { inRange, sumBy } from "@/lib/reports/common";

const TYPE_LABEL = { expense: "Spent", income: "Received", transfer: "Transfer" };

// Partner accounts: what each partner spent for the company, what landed in each partner's account, transfers between them,
// the balance of each and the company total. Same numbers as the Partner Accounts tab (voided entries never count).
export async function buildPartnerReport(r) {
  const [names, t, docs] = await Promise.all([
    getPartnerNames(),
    partnerTotals(inRange(r)),
    PartnerEntry.find(inRange(r)).sort({ date: 1, createdAt: 1 }).populate("createdBy", "name").lean(),
  ]);

  const rows = ["a", "b"].map((k) => ({ partner: names[k], spent: t[k].spent, received: t[k].received, sent: t[k].sent, got: t[k].got, balance: t[k].holding }));
  const settle = t.settlement ? `${names[t.settlement.from]} sends ${names[t.settlement.to]} Rs ${t.settlement.amount.toLocaleString("en-US")}` : "Nobody owes anything";

  const entries = docs.map((e) => ({
    date: e.date,
    type: TYPE_LABEL[e.type],
    partner: names[e.partner],
    to: e.type === "transfer" ? names[e.toPartner] : "",
    title: e.title,
    spent: e.type === "expense" ? e.amount : null,
    received: e.type === "income" ? e.amount : null,
    transfer: e.type === "transfer" ? e.amount : null,
    by: e.createdBy?.name || "",
    note: e.note || "",
    _href: `/partners/${e._id}`,
  }));

  return {
    key: "partners",
    title: "Partner accounts",
    filename: "partner-accounts",
    range: r,
    summary: [
      { label: "Total spent (both partners)", value: t.totalSpent, kind: "money", tone: "out" },
      { label: "Total received (both accounts)", value: t.totalReceived, kind: "money", tone: "in" },
      { label: t.net >= 0 ? "Company in profit" : "Company in loss", value: t.net, kind: "money", tone: "auto" },
      { label: `${names.a}: balance`, value: t.a.holding, kind: "money", tone: "auto" },
      { label: `${names.b}: balance`, value: t.b.holding, kind: "money", tone: "auto" },
      { label: "To make both equal (50/50)", value: settle, kind: "text" },
    ],
    tables: [
      {
        id: "partners",
        title: "By partner",
        note: "Balance = received in his account - spent for the company - sent to the other partner + got from the other partner. Positive: he holds company money. Negative: he paid more than he received back.",
        columns: [
          { key: "partner", label: "Partner", type: "text", w: 2 },
          { key: "spent", label: "Spent", type: "money", tone: "out" },
          { key: "received", label: "Received", type: "money", tone: "in" },
          { key: "sent", label: "Sent to other", type: "money" },
          { key: "got", label: "Got from other", type: "money" },
          { key: "balance", label: "Balance", type: "money", tone: "auto" },
        ],
        rows,
        totals: { partner: "Both", spent: t.totalSpent, received: t.totalReceived, sent: sumBy(rows, "sent"), got: sumBy(rows, "got"), balance: t.net },
      },
      {
        id: "entries",
        title: "All entries",
        columns: [
          { key: "date", label: "Date", type: "date", link: true },
          { key: "type", label: "Type", type: "text" },
          { key: "partner", label: "Partner", type: "text", w: 2 },
          { key: "to", label: "To", type: "text", w: 2 },
          { key: "title", label: "What for", type: "text", w: 4 },
          { key: "spent", label: "Spent", type: "money", tone: "out" },
          { key: "received", label: "Received", type: "money", tone: "in" },
          { key: "transfer", label: "Transfer", type: "money" },
          { key: "by", label: "Entered by", type: "text", w: 2 },
          { key: "note", label: "Note", type: "text", w: 4 },
        ],
        rows: entries,
        totals: { date: "Total", spent: t.totalSpent, received: t.totalReceived, transfer: sumBy(entries, "transfer") },
      },
    ],
  };
}
