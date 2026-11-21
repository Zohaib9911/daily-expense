import {
  Schema,
  rupees,
  addAuditFields,
  addVoidFields,
  addBackdatedFlag,
  getModel,
} from "./_shared.js";

// The partners' own books, separate from the shop's Expenses / Cash In. There are two partners, "a" and "b"
// (their names are in Settings). One record is one of:
//   expense  - `partner` paid `amount` out of his own pocket/account for the company
//   income   - money from a customer landed in `partner`'s account
//   transfer - `partner` sent `amount` to `toPartner` (moves money between the two, not income or expense)
const PartnerEntrySchema = new Schema(
  {
    type: { type: String, enum: ["expense", "income", "transfer"], required: true, index: true },
    partner: { type: String, enum: ["a", "b"], required: true, index: true },
    toPartner: { type: String, enum: ["a", "b"] }, // transfers only: who received it
    amount: rupees({ required: true, min: 1 }),
    date: { type: Date, required: true, default: Date.now, index: true },
    title: { type: String, required: true, trim: true }, // what it was for / where it came from
    note: { type: String, trim: true },
    receiptUrl: { type: String, trim: true },
  },
  { timestamps: true }
);
addAuditFields(PartnerEntrySchema);
addVoidFields(PartnerEntrySchema);
addBackdatedFlag(PartnerEntrySchema, "date");

PartnerEntrySchema.pre("validate", function () {
  if (this.type === "transfer") {
    if (!this.toPartner || this.toPartner === this.partner) this.invalidate("toPartner", "A transfer needs the other partner");
  } else {
    this.toPartner = undefined;
  }
});

export default getModel("PartnerEntry", PartnerEntrySchema);
