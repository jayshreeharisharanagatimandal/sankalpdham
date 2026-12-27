"use client";

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { compressImageToMaxBytes } from "@/lib/image-compress";
import { AlertIcon, CameraIcon, PdfIcon } from "@/components/admin/icons";
import {
  AmountInput,
  ChoiceChips,
  DatePicker,
  Field,
  Sheet,
  checkAmount,
  checkDate,
  checkText,
  focusFirstError,
  formatMoney,
  localISO,
  useFmt,
} from "@/components/admin/simple-ui";
import { FolderSelect } from "@/components/admin/folder-select";
import { useI18n } from "@/lib/i18n/client";

export type Expense = {
  id: string;
  description: string;
  amount: number;
  mode: string;
  proof_path: string | null;
  proof_url: string | null;
  expense_at: string;
  folder_id?: string | null;
  created_at: string;
  created_by?: string | null;
  created_by_name?: string;
  updated_by?: string | null;
  updated_by_name?: string | null;
  updated_at?: string | null;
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
  folderId = null,
  descriptionSuggestions = [],
  onClose,
  onSaved,
  onSaveFailed,
}: {
  open: boolean;
  editing: Expense | null;
  /** Folder chosen beforehand when adding a new entry. */
  folderId?: string | null;
  descriptionSuggestions?: string[];
  onClose: () => void;
  onSaved: (message: string) => void;
  onSaveFailed: (message: string) => void;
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
        folderId={folderId}
        formId={formId}
        key={editing?.id ?? "new"}
        onSaveFailed={onSaveFailed}
        onSaved={onSaved}
        setBusy={setBusy}
      />
    </Sheet>
  );
}

function ExpenseFields({
  editing,
  folderId,
  formId,
  descriptionSuggestions,
  onSaved,
  onSaveFailed,
  setBusy,
}: {
  editing: Expense | null;
  folderId: string | null;
  formId: string;
  descriptionSuggestions: string[];
  onSaved: (message: string) => void;
  onSaveFailed: (message: string) => void;
  setBusy: (v: "idle" | "saving" | "photo") => void;
}) {
  const [description, setDescription] = useState(editing?.description ?? "");
  const [amount, setAmount] = useState(editing ? String(editing.amount) : "");
  const [mode, setMode] = useState(editing?.mode || "offline");
  const [folder, setFolder] = useState(editing ? editing.folder_id ?? null : folderId);
  const [expenseAt, setExpenseAt] = useState(editing ? editing.expense_at.slice(0, 10) : localISO());
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(editing?.proof_url ?? null);
  const [existingProofPath, setExistingProofPath] = useState<string | null>(editing?.proof_path ?? null);
  const [existingProofUrl, setExistingProofUrl] = useState<string | null>(editing?.proof_url ?? null);
  const [proofIsPdf, setProofIsPdf] = useState(isPdfPath(editing?.proof_path ?? null));
  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<"amount" | "description" | "date" | "photo", string>>>({});
  const [formError, setFormError] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const formRef = useRef<HTMLFormElement | null>(null);
  const { t } = useI18n();
  const fmt = useFmt();

  // Free the temporary preview when it changes or the form closes.
  useEffect(() => () => {
    if (proofPreviewUrl?.startsWith("blob:")) URL.revokeObjectURL(proofPreviewUrl);
  }, [proofPreviewUrl]);

  /** Change a value and clear that field's error as soon as the person fixes it. */
  const edit = <V,>(field: "amount" | "description" | "date", set: (v: V) => void) => (v: V) => {
    set(v);
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
    if (formError) setFormError("");
  };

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
    setErrors((prev) => ({ ...prev, photo: undefined }));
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
      setErrors((prev) => ({ ...prev, photo: t("photoFailed") }));
      console.error(err);
    } finally {
      setCompressing(false);
      setBusy("idle");
    }
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const found = {
      amount: checkAmount(amount, t),
      description: checkText(description, t, { required: true, max: 200, requiredKey: "enterSpentOn" }),
      date: checkDate(expenseAt, t),
    };
    const problems = Object.fromEntries(Object.entries(found).filter(([, v]) => v));
    setErrors(problems);
    if (Object.keys(problems).length) {
      requestAnimationFrame(() => focusFirstError(formRef.current));
      return;
    }

    const value = Number(amount);
    setFormError("");
    setSubmitting(true);
    setBusy("saving");
    try {
      let uploadedPath = existingProofPath;
      let uploadedUrl = existingProofUrl;

      if (proofFile) {
        const formData = new FormData();
        formData.append("file", proofFile);
        const uploadRes = await fetch("/api/admin/expenses/upload", { method: "POST", body: formData });
        const uploadJson = (await uploadRes.json().catch(() => ({}))) as { path?: string; url?: string; error?: string };
        if (!uploadRes.ok || !uploadJson.path || !uploadJson.url) {
          const uploadError = uploadJson.error || (uploadRes.status === 413
            ? "File is too large for this deployment. Use a smaller file (under 4 MB)."
            : t("uploadFailed"));
          setErrors((prev) => ({ ...prev, photo: uploadError }));
          requestAnimationFrame(() => focusFirstError(formRef.current));
          return;
        }
        uploadedPath = uploadJson.path;
        uploadedUrl = uploadJson.url;
      }

      const res = await fetch(editing ? `/api/admin/expenses/${editing.id}` : "/api/admin/expenses", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: description.trim(),
          amount: value,
          mode,
          expense_at: expenseAt,
          proof_path: uploadedPath,
          proof_url: uploadedUrl,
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
      onSaved(editing ? t("expenseUpdated") : t("savedExpense", { amount: formatMoney(value) }));
    } catch {
      setFormError(t("noInternet"));
      onSaveFailed(t("noInternet"));
    } finally {
      setSubmitting(false);
      setBusy("idle");
    }
  }

  return (
    <form className="s-stack" id={formId} noValidate onSubmit={handleSubmit} ref={formRef}>
      {formError && (
        <p className="s-form-error" role="alert"><AlertIcon size={20} /> {formError}</p>
      )}
      <Field error={errors.amount} label={t("howMuch")}>
        <AmountInput autoFocus={!editing} invalid={Boolean(errors.amount)} onChange={edit("amount", setAmount)} value={amount} />
      </Field>
      <Field error={errors.description} label={t("spentOn")}>
        <input
          aria-invalid={Boolean(errors.description) || undefined}
          autoComplete="off"
          className="s-input"
          enterKeyHint="next"
          list="expense-names"
          maxLength={220}
          onChange={(e) => edit("description", setDescription)(e.target.value)}
          placeholder={t("spentPlaceholder")}
          value={description}
        />
        <datalist id="expense-names">
          {descriptionSuggestions.map((n) => <option key={n} value={n} />)}
        </datalist>
      </Field>
      <Field hint={t("optional")} label={t("folderLabel")}>
        <FolderSelect onChange={setFolder} value={folder} />
      </Field>
      <Field label={t("howPaid")}>
        <ChoiceChips name={t("howPaid")} onChange={setMode} options={fmt.modeOptions} value={mode} />
      </Field>
      <Field error={errors.date} label={t("when")}>
        <DatePicker onChange={edit("date", setExpenseAt)} value={expenseAt} />
      </Field>

      <Field error={errors.photo} hint={t("optional")} label={t("billPhoto")}>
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
                <span className="s-proof-pdf"><PdfIcon size={28} /> PDF</span>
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
            {compressing ? t("preparingPhoto") : <><CameraIcon size={28} />{t("takePhoto")}</>}
          </label>
        )}
      </Field>

    </form>
  );
}
