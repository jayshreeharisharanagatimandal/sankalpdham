"use client";

import { useRef, useState, type FormEvent } from "react";
import {
  AmountInput,
  ChoiceChips,
  DatePicker,
  Field,
  QuickAmounts,
  checkAmount,
  checkDate,
  checkText,
  focusFirstError,
  Sheet,
  formatMoney,
  localISO,
  useFmt,
} from "@/components/admin/simple-ui";
import { AlertIcon } from "@/components/admin/icons";
import { FolderSelect } from "@/components/admin/folder-select";
import { useI18n } from "@/lib/i18n/client";

export type Donation = {
  id: string;
  donor_name: string;
  amount: number;
  mode: string;
  receipt_no: string | null;
  notes: string | null;
  donated_at: string;
  folder_id?: string | null;
  created_at: string;
  created_by?: string | null;
  created_by_name?: string;
  updated_by?: string | null;
  updated_by_name?: string | null;
  updated_at?: string | null;
};

/**
 * "Add / change donation" sheet. Used on the Donations page and on Home,
 * so adding works the same everywhere without leaving the page.
 */
export function DonationFormSheet({
  open,
  editing,
  folderId = null,
  nameSuggestions = [],
  onClose,
  onSaved,
  onSaveFailed,
}: {
  open: boolean;
  /** The donation being changed, or null to add a new one. */
  editing: Donation | null;
  /** Folder chosen beforehand when adding a new entry. */
  folderId?: string | null;
  nameSuggestions?: string[];
  onClose: () => void;
  /** Called after a successful save with a short message to show. */
  onSaved: (message: string) => void;
  onSaveFailed: (message: string) => void;
}) {
  const { t } = useI18n();
  const [submitting, setSubmitting] = useState(false);
  const formId = "donation-form";

  return (
    <Sheet
      footer={
        <button className="s-btn s-btn-in s-btn-big s-btn-block" disabled={submitting} form={formId} type="submit">
          {submitting ? t("saving") : editing ? t("saveChanges") : t("saveDonation")}
        </button>
      }
      onClose={onClose}
      open={open}
      title={editing ? t("changeDonation") : t("addDonation")}
    >
      {/* key: start with fresh fields each time the sheet opens for a different entry */}
      <DonationFields
        editing={editing}
        folderId={folderId}
        formId={formId}
        key={editing?.id ?? "new"}
        nameSuggestions={nameSuggestions}
        onSaveFailed={onSaveFailed}
        onSaved={onSaved}
        setSubmitting={setSubmitting}
      />
    </Sheet>
  );
}

type DonationErrors = Partial<Record<"amount" | "donor" | "date" | "receipt" | "notes", string>>;

function DonationFields({
  editing,
  folderId,
  formId,
  nameSuggestions,
  onSaved,
  onSaveFailed,
  setSubmitting,
}: {
  editing: Donation | null;
  folderId: string | null;
  formId: string;
  nameSuggestions: string[];
  onSaved: (message: string) => void;
  onSaveFailed: (message: string) => void;
  setSubmitting: (v: boolean) => void;
}) {
  const [donorName, setDonorName] = useState(editing?.donor_name ?? "");
  const [amount, setAmount] = useState(editing ? String(editing.amount) : "");
  const [mode, setMode] = useState(editing?.mode || "offline");
  const [receiptNo, setReceiptNo] = useState(editing?.receipt_no ?? "");
  const [folder, setFolder] = useState(editing ? editing.folder_id ?? null : folderId);
  const [notes, setNotes] = useState(editing?.notes ?? "");
  const [donatedAt, setDonatedAt] = useState(editing ? editing.donated_at.slice(0, 10) : localISO());
  const [errors, setErrors] = useState<DonationErrors>({});
  const [formError, setFormError] = useState("");
  const formRef = useRef<HTMLFormElement | null>(null);
  const { t } = useI18n();
  const fmt = useFmt();

  /** Change a value and clear that field's error as soon as the person fixes it. */
  const edit = <V,>(field: keyof DonationErrors, set: (v: V) => void) => (v: V) => {
    set(v);
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
    if (formError) setFormError("");
  };

  function validate(): DonationErrors {
    const next: DonationErrors = {
      amount: checkAmount(amount, t),
      donor: checkText(donorName, t, { required: true, max: 120, requiredKey: "enterDonor" }),
      date: checkDate(donatedAt, t),
      receipt: checkText(receiptNo, t, { required: true, max: 50, requiredKey: "enterReceipt" }),
      notes: checkText(notes, t, { max: 500 }),
    };
    for (const k of Object.keys(next) as (keyof DonationErrors)[]) if (!next[k]) delete next[k];
    return next;
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) {
      requestAnimationFrame(() => focusFirstError(formRef.current));
      return;
    }

    const value = Number(amount);
    setFormError("");
    setSubmitting(true);
    try {
      const res = await fetch(editing ? `/api/admin/donations/${editing.id}` : "/api/admin/donations", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          donor_name: donorName.trim(),
          amount: value,
          mode,
          receipt_no: receiptNo.trim(),
          notes: notes.trim() || null,
          donated_at: donatedAt,
          folder_id: folder,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setFormError(res.status >= 500 || !json.error ? t("couldNotSave") : json.error);
        onSaveFailed(t("couldNotSave"));
        formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      onSaved(editing ? t("donationUpdated") : t("savedDonation", { amount: formatMoney(value), name: donorName.trim() }));
    } catch {
      setFormError(t("noInternet"));
      onSaveFailed(t("noInternet"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="s-stack" id={formId} noValidate onSubmit={handleSubmit} ref={formRef}>
      {formError && (
        <p className="s-form-error" role="alert"><AlertIcon size={20} /> {formError}</p>
      )}
      <Field error={errors.amount} label={t("howMuch")}>
        <AmountInput autoFocus={!editing} invalid={Boolean(errors.amount)} onChange={edit("amount", setAmount)} value={amount} />
        <QuickAmounts amounts={[101, 251, 501, 1100, 2100, 5100]} onPick={edit("amount", setAmount)} />
      </Field>
      <Field error={errors.donor} label={t("whoGave")}>
        <input
          aria-invalid={Boolean(errors.donor) || undefined}
          autoCapitalize="words"
          autoComplete="off"
          className="s-input"
          enterKeyHint="next"
          list="donor-names"
          maxLength={140}
          onChange={(e) => edit("donor", setDonorName)(e.target.value)}
          placeholder={t("donorPlaceholder")}
          value={donorName}
        />
        <datalist id="donor-names">
          {nameSuggestions.map((n) => <option key={n} value={n} />)}
        </datalist>
      </Field>
      <Field hint={t("optional")} label={t("folderLabel")}>
        <FolderSelect onChange={setFolder} value={folder} />
      </Field>
      <Field label={t("howPaid")}>
        <ChoiceChips name={t("howPaid")} onChange={setMode} options={fmt.modeOptions} value={mode} />
      </Field>
      <Field error={errors.date} label={t("when")}>
        <DatePicker onChange={edit("date", setDonatedAt)} value={donatedAt} />
      </Field>

      <Field error={errors.receipt} label={t("receiptNumber")}>
        <input
          aria-invalid={Boolean(errors.receipt) || undefined}
          className="s-input"
          maxLength={60}
          onChange={(e) => edit("receipt", setReceiptNo)(e.target.value)}
          placeholder={t("receiptPlaceholder")}
          value={receiptNo}
        />
      </Field>
      <Field error={errors.notes} hint={t("optional")} label={t("note")}>
        <input
          aria-invalid={Boolean(errors.notes) || undefined}
          className="s-input"
          maxLength={520}
          onChange={(e) => edit("notes", setNotes)(e.target.value)}
          placeholder={t("notePlaceholder")}
          value={notes}
        />
      </Field>
    </form>
  );
}
