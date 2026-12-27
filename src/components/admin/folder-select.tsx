"use client";

import type { Folder } from "@/components/admin/folder-form";
import { NO_FOLDER, pickFolderName } from "@/lib/folder-name";
import { useI18n } from "@/lib/i18n/client";
import { useCachedJson } from "@/lib/use-cached-json";

/** All folders with their name in the current language. */
export function useFolders() {
  const { t, lang } = useI18n();
  const { data } = useCachedJson<{ folders?: Folder[] }>("/api/admin/folders");
  const folders = (data?.folders ?? []).map((f) => ({ id: f.id, name: pickFolderName(f, lang) }));
  /** "General" for entries without a folder; nothing until the folders have loaded. */
  const folderName = (id?: string | null) => (data ? folders.find((f) => f.id === id)?.name ?? t("noFolder") : undefined);
  return { folders, folderName };
}

/** Folder choice in the donation and expense forms. */
export function FolderSelect({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const { t } = useI18n();
  const { folders } = useFolders();
  return (
    <select aria-label={t("folderLabel")} className="s-input" onChange={(e) => onChange(e.target.value || null)} value={value ?? ""}>
      <option value="">{t("noFolder")}</option>
      {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
    </select>
  );
}

/** Folder filter above the lists. Hidden until there is a folder to choose. */
export function FolderFilter({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { t } = useI18n();
  const { folders } = useFolders();
  if (!folders.length) return null;
  return (
    <select aria-label={t("folderLabel")} className="s-input" onChange={(e) => onChange(e.target.value)} value={value}>
      <option value="">{t("allFolders")}</option>
      {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
      <option value={NO_FOLDER}>{t("noFolder")}</option>
    </select>
  );
}
