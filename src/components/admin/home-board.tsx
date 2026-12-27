"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { FolderFormSheet, type Folder } from "@/components/admin/folder-form";
import { ChevronRightIcon, FileIcon, PlusIcon } from "@/components/admin/icons";
import {
  EmptyState,
  ListSkeleton,
  formatMoney,
  useToast,
} from "@/components/admin/simple-ui";
import { pickFolderName } from "@/lib/folder-name";
import { useI18n } from "@/lib/i18n/client";
import { revalidateMatching, useCachedJson } from "@/lib/use-cached-json";

type FolderRow = Folder & { totalIncome: number; totalExpense: number; netBalance: number };

export function HomeBoard({ canManageFolders }: { canManageFolders: boolean }) {
  const { t, lang } = useI18n();
  const [toast, showToast] = useToast();
  const foldersQ = useCachedJson<{ folders?: FolderRow[] }>("/api/admin/folders");
  const folders = foldersQ.data?.folders ?? [];

  const [showCreate, setShowCreate] = useState(false);
  const closeCreate = useCallback(() => setShowCreate(false), []);

  return (
    <div className="s-stack">
      <section className="s-stack-sm">
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <h2 className="s-section-title" style={{ margin: 0 }}>{t("foldersTitle")}</h2>
          {canManageFolders && (
            <button className="s-btn s-btn-primary" onClick={() => setShowCreate(true)} type="button">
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

      <FolderFormSheet
        editing={null}
        onClose={closeCreate}
        onSaved={() => {
          setShowCreate(false);
          showToast(t("folderCreated"));
          revalidateMatching("/api/admin/folders");
        }}
        open={showCreate}
      />

      {toast}
    </div>
  );
}
