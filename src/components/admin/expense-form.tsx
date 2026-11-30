"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { compressImageToMaxBytes } from "@/lib/image-compress";
import { CameraIcon, FileIcon } from "@/components/admin/icons";
import {
  AmountInput,
  ChoiceChips,
  DatePicker,
  Field,
  Sheet,
  formatMoney,
  localISO,
  useFmt,
} from "@/components/admin/simple-ui";
import { useI18n } from "@/lib/i18n/client";

export type Expense = {
  id: string;
  description: string;
  amount: number;
  mode: string;
  proof_path: string | null;
  proof_url: string | null;
  expense_at: string;
  created_at: string;
};

export function isPdfPath(path: string | null): boolean {
  return Boolean(path && path.toLowerCase().endsWith(".pdf"));
}

/**
 * "Add / change expense" sheet. Used on the Expenses page and on Home,
 * so adding works the same everywhere without leaving the page.
 */
export function ExpenseFormSheet({
  open,
  editing,
  descriptionSuggestions = [],
  onClose,
  onSaved,
}: {
  open: boolean;
  editing: Expense | null;
  descriptionSuggestions?: string[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const { t } = useI18n();
  const [busy, setBusy] = useState<"idle" | "saving" | "photo">("idle");
  const formId = "expense-form";

  return (
    <Sheet
      footer={
        <button className="s-btn s-btn-out s-btn-big s-btn-block" disabled={busy !== "idle"} form={formId} type="submit">
          {busy === "saving" ? t("saving") : busy === "photo" ? t("preparingPhoto") : editing ? t("saveChanges") : t("saveExpense")}
        </button>
      }
      onClose={onClose}
      open={open}
      title={editing ? t("changeExpense") : t("addExpense")}
    >
      <ExpenseFields
        descriptionSuggestions={descriptionSuggestions}
        editing={editing}
        formId={formId}
        key={editing?.id ?? "new"}
        onSaved={onSaved}
        setBusy={setBusy}
      />
    </Sheet>
  );
}

function ExpenseFields({
  editing,
  formId,
  descriptionSuggestions,
  onSaved,
  setBusy,
}: {
  editing: Expense | null;
  formId: string;
  descriptionSuggestions: string[];
  onSaved: (message: string) => void;
  setBusy: (v: "idle" | "saving" | "photo") => void;
}) {
  const [description, setDescription] = useState(editing?.description ?? "");
  const [amount, setAmount] = useState(editing ? String(editing.amount) : "");
  const [mode, setMode] = useState(editing?.mode || "offline");
  const [expenseAt, setExpenseAt] = useState(editing ? editing.expense_at.slice(0, 10) : localISO());
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(editing?.proof_url ?? null);
  const [existingProofPath, setExistingProofPath] = useState<string | null>(editing?.proof_path ?? null);
  const [existingProofUrl, setExistingProofUrl] = useState<string | null>(editing?.proof_url ?? null);
  const [proofIsPdf, setProofIsPdf] = useState(isPdfPath(editing?.proof_path ?? null));
  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const { t } = useI18n();
  const fmt = useFmt();

  // Free the temporary preview when it changes or the form closes.
  useEffect(() => () => {
    if (proofPreviewUrl?.startsWith("blob:")) URL.revokeObjectURL(proofPreviewUrl);
  }, [proofPreviewUrl]);

  function clearProof() {
    setProofFile(null);
    setProofPreviewUrl(null);
    setExistingProofPath(null);
    setExistingProofUrl(null);
    setProofIsPdf(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setCompressing(true);
    setBusy("photo");
    try {
      const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      const prepared = isPdf ? file : await compressImageToMaxBytes(file, 50 * 1024);
      setProofFile(prepared);
      setProofPreviewUrl(URL.createObjectURL(prepared));
      setExistingProofPath(null);
      setExistingProofUrl(null);
      setProofIsPdf(isPdf);
    } catch (err) {
      setError(err instanceof Error ? err.message : t("photoFailed"));
    } finally {
      setCompressing(false);
      setBusy("idle");
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const value = parseFloat(amount);
    if (!value || value <= 0) { setError(t("enterAmount")); return; }
    if (!description.trim()) { setError(t("enterSpentOn")); return; }

    setError("");
    setSubmitting(true);
    setBusy("saving");
    try {
      let uploadedPath = existingProofPath;
      let uploadedUrl = existingProofUrl;

      if (proofFile) {
        const formData = new FormData();
        formData.append("file", proofFile);
        const uploadRes = await fetch("/api/admin/expenses/upload", { method: "POST", body: formData });
        const uploadJson = (await uploadRes.json()) as { path?: string; url?: string; error?: string };
        if (!uploadRes.ok || !uploadJson.path || !uploadJson.url) {
          setError(uploadJson.error ?? t("uploadFailed"));
          return;
        }
        uploadedPath = uploadJson.path;
        uploadedUrl = uploadJson.url;
      }

      const res = await fetch(editing ? `/api/admin/expenses/${editing.id}` : "/api/admin/expenses", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description,
          amount: value,
          mode,
          expense_at: expenseAt,
          proof_path: uploadedPath,
          proof_url: uploadedUrl,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) { setError(json.error ?? t("couldNotSave")); return; }
      onSaved(editing ? t("expenseUpdated") : t("savedExpense", { amount: formatMoney(value) }));
    } catch {
      setError(t("noInternet"));
    } finally {
      setSubmitting(false);
      setBusy("idle");
    }
  }

  return (
    <form className="s-stack" id={formId} noValidate onSubmit={handleSubmit}>
      <Field label={t("howMuch")}>
        <AmountInput autoFocus={!editing} onChange={setAmount} value={amount} />
      </Field>
      <Field label={t("spentOn")}>
        <input
          autoComplete="off"
          className="s-input"
          list="expense-names"
          onChange={(e) => setDescription(e.target.value)}
          placeholder={t("spentPlaceholder")}
          value={description}
        />
        <datalist id="expense-names">
          {descriptionSuggestions.map((n) => <option key={n} value={n} />)}
        </datalist>
      </Field>
      <Field label={t("howPaid")}>
        <ChoiceChips name={t("howPaid")} onChange={setMode} options={fmt.modeOptions} value={mode} />
      </Field>
      <Field label={t("when")}>
        <DatePicker onChange={setExpenseAt} value={expenseAt} />
      </Field>

      <Field hint={t("optional")} label={t("billPhoto")}>
        <input
          accept="image/*,application/pdf"
          className="s-hidden-input"
          disabled={compressing || submitting}
          id="expense-proof"
          onChange={handleFileChange}
          ref={fileInputRef}
          type="file"
        />
        {proofPreviewUrl ? (
          <div className="s-proof">
            <a aria-label={t("billPhotoAlt")} href={proofPreviewUrl} rel="noreferrer" target="_blank">
              {proofIsPdf ? (
                <span className="s-proof-pdf"><FileIcon size={28} /> PDF</span>
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img alt={t("billPhotoAlt")} className="s-proof-thumb" src={proofPreviewUrl} />
              )}
            </a>
            <span className="s-grow">{t("billAdded")} <small className="s-muted">{t("tapToOpen")}</small></span>
            <button className="s-btn s-btn-ghost" disabled={submitting} onClick={clearProof} type="button">
              {t("remove")}
            </button>
          </div>
        ) : (
          <label className="s-upload" htmlFor="expense-proof">
            <CameraIcon size={28} />
            {compressing ? t("preparingPhoto") : t("takePhoto")}
          </label>
        )}
      </Field>

      {error && <p className="s-alert s-alert-error">{error}</p>}
    </form>
  );
}
