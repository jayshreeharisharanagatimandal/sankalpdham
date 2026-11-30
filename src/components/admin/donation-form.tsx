"use client";

import { useState, type FormEvent } from "react";
import {
  AmountInput,
  ChoiceChips,
  DatePicker,
  Field,
  QuickAmounts,
  Sheet,
  formatMoney,
  localISO,
  useFmt,
} from "@/components/admin/simple-ui";
import { useI18n } from "@/lib/i18n/client";

export type Donation = {
  id: string;
  donor_name: string;
  amount: number;
  mode: string;
  receipt_no: string | null;
  notes: string | null;
  donated_at: string;
  created_at: string;
};

/**
 * "Add / change donation" sheet. Used on the Donations page and on Home,
 * so adding works the same everywhere without leaving the page.
 */
export function DonationFormSheet({
  open,
  editing,
  nameSuggestions = [],
  onClose,
  onSaved,
}: {
  open: boolean;
  /** The donation being changed, or null to add a new one. */
  editing: Donation | null;
  nameSuggestions?: string[];
  onClose: () => void;
  /** Called after a successful save with a short message to show. */
  onSaved: (message: string) => void;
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
        formId={formId}
        key={editing?.id ?? "new"}
        nameSuggestions={nameSuggestions}
        onSaved={onSaved}
        setSubmitting={setSubmitting}
      />
    </Sheet>
  );
}

function DonationFields({
  editing,
  formId,
  nameSuggestions,
  onSaved,
  setSubmitting,
}: {
  editing: Donation | null;
  formId: string;
  nameSuggestions: string[];
  onSaved: (message: string) => void;
  setSubmitting: (v: boolean) => void;
}) {
  const [donorName, setDonorName] = useState(editing?.donor_name ?? "");
  const [amount, setAmount] = useState(editing ? String(editing.amount) : "");
  const [mode, setMode] = useState(editing?.mode || "offline");
  const [receiptNo, setReceiptNo] = useState(editing?.receipt_no ?? "");
  const [notes, setNotes] = useState(editing?.notes ?? "");
  const [donatedAt, setDonatedAt] = useState(editing ? editing.donated_at.slice(0, 10) : localISO());
  const [showMore, setShowMore] = useState(Boolean(editing?.receipt_no || editing?.notes));
  const [error, setError] = useState("");
  const { t } = useI18n();
  const fmt = useFmt();

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const value = parseFloat(amount);
    if (!value || value <= 0) { setError(t("enterAmount")); return; }
    if (!donorName.trim()) { setError(t("enterDonor")); return; }

    setError("");
    setSubmitting(true);
    try {
      const res = await fetch(editing ? `/api/admin/donations/${editing.id}` : "/api/admin/donations", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          donor_name: donorName,
          amount: value,
          mode,
          receipt_no: receiptNo || null,
          notes: notes || null,
          donated_at: donatedAt,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) { setError(json.error ?? t("couldNotSave")); return; }
      onSaved(editing ? t("donationUpdated") : t("savedDonation", { amount: formatMoney(value), name: donorName.trim() }));
    } catch {
      setError(t("noInternet"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="s-stack" id={formId} noValidate onSubmit={handleSubmit}>
      <Field label={t("howMuch")}>
        <AmountInput autoFocus={!editing} onChange={setAmount} value={amount} />
        <QuickAmounts amounts={[101, 251, 501, 1100, 2100, 5100]} onPick={setAmount} />
      </Field>
      <Field label={t("whoGave")}>
        <input
          autoCapitalize="words"
          autoComplete="off"
          className="s-input"
          list="donor-names"
          onChange={(e) => setDonorName(e.target.value)}
          placeholder={t("donorPlaceholder")}
          value={donorName}
        />
        <datalist id="donor-names">
          {nameSuggestions.map((n) => <option key={n} value={n} />)}
        </datalist>
      </Field>
      <Field label={t("howPaid")}>
        <ChoiceChips name={t("howPaid")} onChange={setMode} options={fmt.modeOptions} value={mode} />
      </Field>
      <Field label={t("when")}>
        <DatePicker onChange={setDonatedAt} value={donatedAt} />
      </Field>

      {showMore ? (
        <>
          <Field hint={t("optional")} label={t("receiptNumber")}>
            <input className="s-input" onChange={(e) => setReceiptNo(e.target.value)} placeholder={t("receiptPlaceholder")} value={receiptNo} />
          </Field>
          <Field hint={t("optional")} label={t("note")}>
            <input className="s-input" onChange={(e) => setNotes(e.target.value)} placeholder={t("notePlaceholder")} value={notes} />
          </Field>
        </>
      ) : (
        <button className="s-link-btn" onClick={() => setShowMore(true)} type="button">
          {t("addReceiptNote")}
        </button>
      )}

      {error && <p className="s-alert s-alert-error">{error}</p>}
    </form>
  );
}
