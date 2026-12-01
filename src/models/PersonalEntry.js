import {
  Schema,
  rupees,
  addAuditFields,
  addVoidFields,
  addBackdatedFlag,
  getModel,
} from "./_shared.js";

// The OWNER's private personal account sheet. Completely separate from the shop's books and from Partner Accounts: only the
// admin can see or change it. One record is either
//   income  - money added to the personal account (opening balance, salary taken from the shop, gifts...)
//   expense - money spent from the personal account
const PersonalEntrySchema = new Schema(
  {
    type: { type: String, enum: ["expense", "income"], required: true, index: true },
    amount: rupees({ required: true, min: 1 }),
    date: { type: Date, required: true, default: Date.now, index: true },
    title: { type: String, required: true, trim: true }, // what it was for / where it came from
    note: { type: String, trim: true },
    receiptUrl: { type: String, trim: true },
  },
  { timestamps: true }
);
addAuditFields(PersonalEntrySchema);
addVoidFields(PersonalEntrySchema);
addBackdatedFlag(PersonalEntrySchema, "date");

export default getModel("PersonalEntry", PersonalEntrySchema);
