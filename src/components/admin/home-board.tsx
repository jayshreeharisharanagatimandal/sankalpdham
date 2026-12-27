"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { FolderFormSheet } from "@/components/admin/folder-form";
import { useFolderRows } from "@/components/admin/folder-rows";
import { ChevronRightIcon, FolderIcon, PlusIcon } from "@/components/admin/icons";
import {
  EmptyState,
  ListSkeleton,
  formatMoney,
  useToast,
} from "@/components/admin/simple-ui";
import { useI18n } from "@/lib/i18n/client";
import { revalidateMatching } from "@/lib/use-cached-json";

export function HomeBoard({ canManageFolders }: { canManageFolders: boolean }) {
  const { t } = useI18n();
  const [toast, showToast] = useToast();
  const { rows, loading, error, noFoldersYet } = useFolderRows();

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

        {error && (
          <p className="s-alert s-alert-error">{error === "!" ? t("noInternet") : error}</p>
        )}

        {loading ? (
          <ListSkeleton rows={3} />
        ) : (
          <div className="s-list">
            {rows.map((f) => (
              <Link className="s-entry" href={`/admin/folders/${f.id}`} key={f.id}>
                <span className="s-entry-avatar">
                  <FolderIcon size={22} />
                </span>
                <span className="s-entry-text">
                  <span className="s-entry-title">{f.name}</span>
                  <span className="s-entry-sub">
                    {t("received")}: {formatMoney(f.totalIncome)} · {t("spent")}: {formatMoney(f.totalExpense)} · {t("balance")}: {formatMoney(f.netBalance)}
                  </span>
                </span>
                <ChevronRightIcon size={22} />
              </Link>
            ))}
          </div>
        )}
        {noFoldersYet && <EmptyState text={t("noFoldersHint")} title={t("noFoldersYet")} />}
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
