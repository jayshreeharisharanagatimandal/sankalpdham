"use client";

import type { Folder } from "@/components/admin/folder-form";
import { NO_FOLDER, pickFolderName } from "@/lib/folder-name";
import { useI18n } from "@/lib/i18n/client";
import { useCachedJson } from "@/lib/use-cached-json";

type FolderTotals = {
  totalIncome: number;
  incomeCount: number;
  totalExpense: number;
  expenseCount: number;
  netBalance: number;
};

export type FolderRow = FolderTotals & { id: string; name: string };

/** Every folder with its totals, starting with the one that holds all entries without a folder. */
export function useFolderRows() {
  const { t, lang } = useI18n();
  const { data, loading, error } = useCachedJson<{ folders?: (Folder & FolderTotals)[]; general?: FolderTotals }>("/api/admin/folders");
  const folders = data?.folders ?? [];
  const rows: FolderRow[] = folders.map((f) => ({ ...f, name: pickFolderName(f, lang) }));
  if (data?.general) rows.unshift({ ...data.general, id: NO_FOLDER, name: t("noFolder") });
  return { rows, loading, error, noFoldersYet: Boolean(data) && folders.length === 0 };
}
