"use client";

import Link from "next/link";
import { useCallback, useState, type FormEvent } from "react";
import { ChevronRightIcon, FileIcon, PlusIcon } from "@/components/admin/icons";
import {
  EmptyState,
  Field,
  ListSkeleton,
  Sheet,
  focusFirstError,
  formatMoney,
  useToast,
} from "@/components/admin/simple-ui";
import { pickFolderName } from "@/lib/folder-name";
import { useI18n } from "@/lib/i18n/client";
import { LoadingAction } from "@/components/admin/loader";
import { revalidateMatching, useCachedJson } from "@/lib/use-cached-json";

type FolderRow = {
  id: string;
  name: string;
  name_en?: string | null;
  name_gu?: string | null;
  name_hi?: string | null;
  description: string | null;
  totalIncome: number;
  incomeCount: number;
  totalExpense: number;
  expenseCount: number;
  netBalance: number;
};

type Perms = {
  manageFolders: boolean;
};

export function HomeBoard({ perms }: { perms: Perms }) {
  const { t, lang } = useI18n();
  const [toast, showToast] = useToast();
  const foldersQ = useCachedJson<{ folders?: FolderRow[] }>("/api/admin/folders");
  const folders = foldersQ.data?.folders ?? [];

  const [showCreate, setShowCreate] = useState(false);
  const [nameEn, setNameEn] = useState("");
  const [nameGu, setNameGu] = useState("");
  const [nameHi, setNameHi] = useState("");
  const [description, setDescription] = useState("");
  const [nameError, setNameError] = useState<string | undefined>(undefined);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const openCreate = useCallback(() => {
    setNameEn("");
    setNameGu("");
    setNameHi("");
    setDescription("");
    setNameError(undefined);
    setFormError("");
    setShowCreate(true);
  }, []);

  const closeCreate = useCallback(() => setShowCreate(false), []);

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!nameEn.trim() && !nameGu.trim() && !nameHi.trim()) {
      setNameError(t("enterFolderName"));
      const form = e.currentTarget;
      requestAnimationFrame(() => focusFirstError(form));
      return;
    }

    setFormError("");
    setSaving(true);
    try {
      const res = await fetch("/api/admin/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name_en: nameEn.trim(),
          name_gu: nameGu.trim(),
          name_hi: nameHi.trim(),
          description: description.trim() || null,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFormError(json.error ?? t("couldNotSave"));
        return;
      }
      setShowCreate(false);
      showToast(t("folderCreated"));
      revalidateMatching("/api/admin/folders");
      await foldersQ.reload();
    } catch {
      setFormError(t("noInternet"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="s-stack">
      <section className="s-stack-sm">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <h2 className="s-section-title" style={{ margin: 0 }}>{t("foldersTitle")}</h2>
          {perms.manageFolders && (
            <button className="s-btn s-btn-primary" onClick={openCreate} type="button">
              <PlusIcon size={20} /> {t("newFolder")}
            </button>
          )}
        </div>

        {foldersQ.error && (
          <p className="s-alert s-alert-error">{foldersQ.error === "!" ? t("noInternet") : foldersQ.error}</p>
        )}

        {foldersQ.loading ? (
          <ListSkeleton rows={3} />
        ) : folders.length === 0 ? (
          <EmptyState text={t("noFoldersHint")} title={t("noFoldersYet")} />
        ) : (
          <div className="s-list">
            {folders.map((f) => (
              <Link className="s-entry" href={`/admin/folders/${f.id}`} key={f.id}>
                <span className="s-entry-avatar">
                  <FileIcon size={22} />
                </span>
                <span className="s-entry-text">
                  <span className="s-entry-title">{pickFolderName(f, lang)}</span>
                  <span className="s-entry-sub">
                    {t("received")}: {formatMoney(f.totalIncome)} · {t("spent")}: {formatMoney(f.totalExpense)} · {t("balance")}: {formatMoney(f.netBalance)}
                  </span>
                </span>
                <ChevronRightIcon size={22} />
              </Link>
            ))}
          </div>
        )}
      </section>

      <Sheet
        footer={
          <button className="s-btn s-btn-primary s-btn-big s-btn-block" disabled={saving} form="folder-create-form" type="submit">
            <LoadingAction loading={saving}>{saving ? t("saving") : t("createFolder")}</LoadingAction>
          </button>
        }
        onClose={closeCreate}
        open={showCreate}
        title={t("newFolder")}
      >
        <form className="s-stack" id="folder-create-form" noValidate onSubmit={handleCreate}>
          <Field error={nameError} label={t("folderNameEn")}>
            <input
              autoFocus
              className="s-input"
              maxLength={120}
              onChange={(e) => {
                setNameEn(e.target.value);
                setNameError(undefined);
                setFormError("");
              }}
              placeholder="e.g. Mandir Utara Bhavan"
              value={nameEn}
            />
          </Field>
          <Field label={t("folderNameGu")}>
            <input
              className="s-input"
              maxLength={120}
              onChange={(e) => {
                setNameGu(e.target.value);
                setNameError(undefined);
                setFormError("");
              }}
              placeholder="દા.ત. મંદિર ઉતારા ભવન બાંધકામ"
              value={nameGu}
            />
          </Field>
          <Field label={t("folderNameHi")}>
            <input
              className="s-input"
              maxLength={120}
              onChange={(e) => {
                setNameHi(e.target.value);
                setNameError(undefined);
                setFormError("");
              }}
              placeholder="जैसे मंदिर उतारा भवन निर्माण"
              value={nameHi}
            />
          </Field>
          <Field label={t("folderDesc")}>
            <input
              className="s-input"
              maxLength={200}
              onChange={(e) => setDescription(e.target.value)}
              value={description}
            />
          </Field>
          {formError && <p className="s-form-error" role="alert">{formError}</p>}
        </form>
      </Sheet>

      {toast}
    </div>
  );
}
