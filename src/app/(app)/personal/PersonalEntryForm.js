"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { Loader2, PiggyBank, Receipt } from "lucide-react";
import Card from "@/components/ui/Card";
import ReceiptInput from "@/components/ReceiptInput";
import { useToast } from "@/components/ui/Toast";
import { useResetWhenHidden, useSubmitGuard } from "@/lib/use-submit-guard";
import { createPersonalEntry, updatePersonalEntry } from "./actions";
import { formatPKR } from "@/lib/format";
import { btnPrimary, inputClass } from "@/lib/ui";
import { personalEntrySchema } from "@/lib/validation/personal";
import { zodResolver } from "@/lib/zod-resolver";

const TYPES = [
  { value: "expense", label: "Money spent", hint: "Spent from my personal account", icon: Receipt, on: "border-red-500 bg-red-50 text-red-700" },
  { value: "income", label: "Money added", hint: "Money that came into my personal account", icon: PiggyBank, on: "border-green-600 bg-green-50 text-green-700" },
];

function FieldError({ message }) {
  return message ? (
    <p role="alert" className="mt-1.5 text-sm text-red-600">
      {message}
    </p>
  ) : null;
}

/** Add one entry to the owner's personal account (mode "create"), or change one (mode "edit": pass entryId and `initial`). */
export default function PersonalEntryForm({ initialType = "expense", today, mode = "create", entryId, initial }) {
  const editing = mode === "edit";
  const router = useRouter();
  const toast = useToast();
  const guard = useSubmitGuard();
  const [serverError, setServerError] = useState("");

  const defaults = editing ? initial : { type: initialType, amount: "", date: today, title: "", note: "", receiptUrl: "" };
  const {
    register,
    handleSubmit,
    control,
    setValue,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(personalEntrySchema), defaultValues: defaults });

  const [type, amountText, receiptUrl] = useWatch({ control, name: ["type", "amount", "receiptUrl"] });
  const amount = Number(String(amountText || "").replace(/\D/g, "")) || 0;

  // Hidden after a successful save (browser Back / Next keeps pages alive): start clean next time.
  useResetWhenHidden(guard, () => {
    setServerError("");
    if (!editing) reset();
  });

  const titleLabel = type === "expense" ? "What was it for?" : "Where did it come from?";
  const titlePlaceholder = type === "expense" ? "e.g. Petrol, groceries, mobile bill" : "e.g. Opening balance, salary from the shop";

  async function onSubmit(values) {
    setServerError("");
    const res = await guard.run(() => (editing ? updatePersonalEntry(entryId, values) : createPersonalEntry(values)));
    if (!res) return; // a second tap while the first save is still running
    if (res?.ok) {
      toast.success(editing ? "Entry updated" : "Entry saved");
      router.push(editing ? `/personal/${entryId}` : "/personal");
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
          <div className="grid grid-cols-2 gap-2">
            {TYPES.map(({ value, label, icon: Icon, on }) => (
              <label key={value} className="min-w-0">
                <input type="radio" value={value} {...register("type")} className="peer sr-only" />
                <span
                  className={`flex min-h-20 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border px-1 text-center text-sm font-semibold leading-tight peer-focus-visible:ring-2 peer-focus-visible:ring-blue-500 ${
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
          {amount > 0 && <p className={`mt-1 text-sm font-semibold ${type === "expense" ? "text-red-600" : "text-green-600"}`}>{formatPKR(amount)}</p>}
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
          label="Bill / photo"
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
