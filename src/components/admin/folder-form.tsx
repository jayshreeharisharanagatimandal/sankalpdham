"use client";

import { useState, type FormEvent } from "react";
import { GujaratiInput } from "@/components/admin/gujarati-input";
import { AlertIcon } from "@/components/admin/icons";
import { Field, Sheet, focusFirstError } from "@/components/admin/simple-ui";
import type { MultilingualFolder } from "@/lib/folder-name";
import { useI18n } from "@/lib/i18n/client";

export type Folder = MultilingualFolder & { id: string; description: string | null };

const FORM_ID = "folder-form";

/** "New folder" / "Rename folder" sheet. */
export function FolderFormSheet({
  open,
  editing,
  onClose,
  onSaved,
}: {
  open: boolean;
  /** The folder being renamed, or null to create a new one. */
  editing: Folder | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useI18n();
  const [saving, setSaving] = useState(false);

  return (
    <Sheet
      footer={
        <button className="s-btn s-btn-primary s-btn-big s-btn-block" disabled={saving} form={FORM_ID} type="submit">
          {saving ? t("saving") : editing ? t("saveChanges") : t("createFolder")}
        </button>
      }
      onClose={onClose}
      open={open}
      title={editing ? t("renameFolder") : t("newFolder")}
    >
      <FolderFields editing={editing} onSaved={onSaved} setSaving={setSaving} />
    </Sheet>
  );
}

const NAME_FIELDS = [
  { key: "name_en", label: "folderNameEn", placeholder: "e.g. Mandir Utara Bhavan" },
  { key: "name_gu", label: "folderNameGu", placeholder: "દા.ત. મંદિર ઉતારા ભવન બાંધકામ" },
  { key: "name_hi", label: "folderNameHi", placeholder: "जैसे मंदिर उतारा भवन निर्माण" },
] as const;

/** Mounted only while the sheet is open, so every opening starts with fresh values. */
function FolderFields({ editing, onSaved, setSaving }: { editing: Folder | null; onSaved: () => void; setSaving: (v: boolean) => void }) {
  const { t } = useI18n();
  const [names, setNames] = useState({
    name_en: editing?.name_en ?? editing?.name ?? "",
    name_gu: editing?.name_gu ?? "",
    name_hi: editing?.name_hi ?? "",
  });
  const [description, setDescription] = useState(editing?.description ?? "");
  const [nameError, setNameError] = useState("");
  const [formError, setFormError] = useState("");

  function changeName(key: keyof typeof names, value: string) {
    setNames((prev) => ({ ...prev, [key]: value }));
    setNameError("");
    setFormError("");
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!Object.values(names).some((name) => name.trim())) {
      setNameError(t("enterFolderName"));
      const form = e.currentTarget;
      requestAnimationFrame(() => focusFirstError(form));
      return;
    }

    setFormError("");
    setSaving(true);
    try {
      const res = await fetch(editing ? `/api/admin/folders/${editing.id}` : "/api/admin/folders", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...names, description }),
      });
      if (!res.ok) {
        const json = (await res.json().catch(() => ({}))) as { error?: string };
        setFormError(json.error ?? t("couldNotSave"));
        return;
      }
      onSaved();
    } catch {
      setFormError(t("noInternet"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="s-stack" id={FORM_ID} noValidate onSubmit={handleSubmit}>
      {NAME_FIELDS.map(({ key, label, placeholder }, i) => (
        <Field error={i === 0 ? nameError : undefined} key={key} label={t(label)}>
          {key === "name_gu" ? (
            <GujaratiInput className="s-input" maxLength={120} onChange={(value) => changeName(key, value)} placeholder={placeholder} value={names[key]} />
          ) : (
            <input
              autoFocus={i === 0}
              className="s-input"
              maxLength={120}
              onChange={(e) => changeName(key, e.target.value)}
              placeholder={placeholder}
              value={names[key]}
            />
          )}
        </Field>
      ))}
      <Field label={t("folderDesc")}>
        <GujaratiInput className="s-input" maxLength={200} onChange={setDescription} value={description} />
      </Field>
      {formError && <p className="s-form-error" role="alert"><AlertIcon size={20} /> {formError}</p>}
    </form>
  );
}
