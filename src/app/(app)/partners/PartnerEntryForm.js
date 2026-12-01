"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { ArrowRightLeft, HandCoins, Loader2, Receipt } from "lucide-react";
import Card from "@/components/ui/Card";
import ReceiptInput from "@/components/ReceiptInput";
import { useToast } from "@/components/ui/Toast";
import { useResetWhenHidden, useSubmitGuard } from "@/lib/use-submit-guard";
import { createPartnerEntry, updatePartnerEntry } from "./actions";
import { formatPKR } from "@/lib/format";
import { btnPrimary, inputClass } from "@/lib/ui";
import { otherPartner, partnerEntrySchema } from "@/lib/validation/partner";
import { zodResolver } from "@/lib/zod-resolver";

const TYPES = [
  { value: "expense", label: "Money spent", hint: "A partner paid for the company", icon: Receipt, on: "border-red-500 bg-red-50 text-red-700" },
  { value: "income", label: "Payment received", hint: "A customer's money came in", icon: HandCoins, on: "border-green-600 bg-green-50 text-green-700" },
  { value: "transfer", label: "Transfer", hint: "One partner sends money to the other", icon: ArrowRightLeft, on: "border-blue-900 bg-blue-50 text-blue-900" },
];

function FieldError({ message }) {
  return message ? (
    <p role="alert" className="mt-1.5 text-sm text-red-600">
      {message}
    </p>
  ) : null;
}

/**
 * Add one entry to the partners' books (mode "create"), or change one (mode "edit", OWNER only: pass entryId and `initial`).
 * `names` = { a, b }.
 */
export default function PartnerEntryForm({ names, initialType = "expense", defaultPartner = "", today, mode = "create", entryId, initial }) {
  const editing = mode === "edit";
  const router = useRouter();
  const toast = useToast();
  const guard = useSubmitGuard();
  const [serverError, setServerError] = useState("");

  const defaults = editing ? initial : { type: initialType, partner: defaultPartner, amount: "", date: today, title: "", note: "", receiptUrl: "" };
  const {
    register,
    handleSubmit,
    control,
    setValue,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(partnerEntrySchema), defaultValues: defaults });

  const [type, partner, amountText, receiptUrl] = useWatch({ control, name: ["type", "partner", "amount", "receiptUrl"] });
  const amount = Number(String(amountText || "").replace(/\D/g, "")) || 0;

  // Hidden after a successful save (browser Back / Next keeps pages alive): start clean next time.
  useResetWhenHidden(guard, () => {
    setServerError("");
    if (!editing) reset();
  });

  const whoLabel = type === "expense" ? "Who paid?" : type === "income" ? "Whose account received it?" : "Who is sending the money?";
  const titleLabel = type === "expense" ? "What was it for?" : type === "income" ? "Which customer or order?" : "What is this transfer for?";
  const titlePlaceholder = type === "expense" ? "e.g. Wood and polish for the sofa order" : type === "income" ? "e.g. Ahsan Raza, ORD-0012 advance" : "e.g. Sending half of the weekly collection";

  async function onSubmit(values) {
    setServerError("");
    const res = await guard.run(() => (editing ? updatePartnerEntry(entryId, values) : createPartnerEntry(values)));
    if (!res) return; // a second tap while the first save is still running
    if (res?.ok) {
      toast.success(editing ? "Entry updated" : "Entry saved");
      router.push(editing ? `/partners/${entryId}` : "/partners");
      router.refresh();
      return;
    }
    if (res?.fieldErrors) {
      for (const [k, message] of Object.entries(res.fieldErrors)) setError(k, { type: "server", message });
    }
    const message = res?.error || "Something went wrong. Please try again.";
    setServerError(message);
    toast.error(message);
  }

  return (
    <form onSubmit={handleSubmit(onSubmit, () => toast.error("Please check the highlighted fields"))} className="space-y-4" noValidate>
      <Card>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-slate-700">What are you recording?</legend>
          <div className="grid grid-cols-3 gap-2">
            {TYPES.map(({ value, label, icon: Icon, on }) => (
              <label key={value} className="min-w-0">
                <input type="radio" value={value} {...register("type")} className="peer sr-only" />
                <span
                  className={`flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border px-1 text-center text-xs font-semibold leading-tight peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 ${
                    type === value ? on : "border-slate-200 text-slate-700"
                  }`}
                >
                  <Icon size={24} />
                  {label}
                </span>
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-500">{TYPES.find((t) => t.value === type)?.hint}.</p>
          <FieldError message={errors.type?.message} />
        </fieldset>
      </Card>

      <Card className="space-y-4">
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-slate-700">{whoLabel}</legend>
          <div className="grid grid-cols-2 gap-2">
            {["a", "b"].map((k) => (
              <label key={k} className="min-w-0">
                <input type="radio" value={k} {...register("partner")} className="peer sr-only" />
                <span
                  className={`flex min-h-14 cursor-pointer items-center justify-center truncate rounded-xl border px-2 text-base font-semibold peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 ${
                    partner === k ? "border-blue-900 bg-blue-50 text-blue-900" : "border-slate-200 text-slate-700"
                  }`}
                >
                  {names[k]}
                </span>
              </label>
            ))}
          </div>
          {type === "transfer" && partner && (
            <p className="mt-2 text-sm text-slate-600">
              {names[partner]} sends to <span className="font-semibold text-slate-900">{names[otherPartner(partner)]}</span>. The money leaves {names[partner]}&apos;s balance and is added to {names[otherPartner(partner)]}&apos;s.
            </p>
          )}
          <FieldError message={errors.partner?.message} />
        </fieldset>

        <div>
          <label htmlFor="amount" className="mb-1.5 block text-sm font-medium text-slate-700">
            Amount (PKR)
          </label>
          <input
            id="amount"
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete="off"
            placeholder="0"
            className={`${inputClass} min-h-14 text-2xl font-bold tabular-nums`}
            {...register("amount", { onChange: (e) => (e.target.value = e.target.value.replace(/\D/g, "")) })}
          />
          {amount > 0 && <p className={`mt-1 text-sm font-semibold ${type === "expense" ? "text-red-600" : type === "income" ? "text-green-600" : "text-blue-900"}`}>{formatPKR(amount)}</p>}
          <FieldError message={errors.amount?.message} />
        </div>

        <div>
          <label htmlFor="title" className="mb-1.5 block text-sm font-medium text-slate-700">
            {titleLabel}
          </label>
          <input id="title" type="text" autoComplete="off" placeholder={titlePlaceholder} className={inputClass} {...register("title")} />
          <FieldError message={errors.title?.message} />
        </div>

        <div>
          <label htmlFor="date" className="mb-1.5 block text-sm font-medium text-slate-700">
            Date
          </label>
          <input id="date" type="date" max={today} className={inputClass} {...register("date")} />
          <FieldError message={errors.date?.message} />
        </div>

        <div>
          <label htmlFor="note" className="mb-1.5 block text-sm font-medium text-slate-700">
            Note (optional)
          </label>
          <textarea id="note" rows={2} className={`${inputClass} py-3`} {...register("note")} />
          <FieldError message={errors.note?.message} />
        </div>

        <ReceiptInput
          value={receiptUrl}
          onChange={(url) => setValue("receiptUrl", url, { shouldValidate: true, shouldDirty: true })}
          required={false}
          label={type === "expense" ? "Bill / receipt photo" : "Photo (screenshot of the payment, optional)"}
          error={errors.receiptUrl?.message}
        />
      </Card>

      {serverError && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {serverError}
        </p>
      )}

      <button type="submit" disabled={isSubmitting || guard.busy} className={`${btnPrimary} min-h-14 w-full text-base`}>
        {(isSubmitting || guard.busy) && <Loader2 size={18} className="animate-spin" />}
        {isSubmitting || guard.busy ? "Saving..." : editing ? "Save changes" : "Save entry"}
      </button>
    </form>
  );
}
