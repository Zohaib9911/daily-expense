import { BarChart3, Banknote, ClipboardList, Handshake, PackageCheck, PiggyBank, Receipt, ScrollText, Truck, Users } from "lucide-react";
import { buildActivityReport } from "@/lib/reports/activity";
import { buildCashBook } from "@/lib/reports/cash-book";
import { buildExpenseReport } from "@/lib/reports/expenses";
import { buildOrderProfit } from "@/lib/reports/order-profit";
import { buildOrderReport } from "@/lib/reports/orders";
import { buildPartnerReport } from "@/lib/reports/partners";
import { buildPersonalReport } from "@/lib/reports/personal";
import { buildProfitLoss } from "@/lib/reports/profit-loss";
import { buildStaffReport } from "@/lib/reports/staff";
import { buildSupplierReport } from "@/lib/reports/suppliers";

/** Every report: URL slug -> title, blurb, who may open it, and the function that builds it. */
export const REPORTS = {
  "profit-loss": { title: "Profit & Loss", blurb: "Sales received, expenses by category, net profit and the last 6 months.", icon: BarChart3, build: buildProfitLoss },
  expenses: { title: "Expense report", blurb: "Spending by category, then payee, with every transaction.", icon: Receipt, build: buildExpenseReport },
  "cash-book": { title: "Cash book", blurb: "Every cash in and out by date with a running balance.", icon: Banknote, build: buildCashBook },
  orders: { title: "Order report", blurb: "Orders created and delivered, value, received and balances by customer.", icon: ClipboardList, build: buildOrderReport },
  "order-profit": { title: "Order profit", blurb: "Profit or loss of each order: value minus the expenses entered for it.", icon: PackageCheck, build: buildOrderProfit },
  staff: { title: "Staff report", blurb: "Salary paid, advances given and recovered per person.", icon: Users, build: buildStaffReport },
  suppliers: { title: "Supplier report", blurb: "Purchases, payments and dues per supplier.", icon: Truck, build: buildSupplierReport },
  partners: { title: "Partner accounts", blurb: "What each partner spent and received, transfers between you, balances and the company total.", icon: Handshake, build: buildPartnerReport, roles: ["admin", "manager"] },
  personal: { title: "Personal account", blurb: "Your own sheet: money added, money spent and the balance in your personal account.", icon: PiggyBank, build: buildPersonalReport, adminOnly: true },
  activity: { title: "Partner activity", blurb: "Entries, edits, voids and backdated entries per person.", icon: ScrollText, build: buildActivityReport, adminOnly: true },
};

/** May this role open the report? (`adminOnly`: owner only; `roles`: only those roles; otherwise everyone.) */
export const canOpenReport = (def, role) => !(def.adminOnly && role !== "admin") && (!def.roles || def.roles.includes(role));

export const reportsFor = (role) => Object.entries(REPORTS).filter(([, r]) => canOpenReport(r, role));
