"use client";

import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { DonationFormSheet, type Donation } from "@/components/admin/donation-form";
import { ExpenseFormSheet, type Expense } from "@/components/admin/expense-form";
import { FolderFormSheet, type Folder } from "@/components/admin/folder-form";
import { ChevronRightIcon, FolderIcon, PlusIcon } from "@/components/admin/icons";
import { EmptyState, ListSkeleton, ResultDialog, formatMoney, uniqueRecent, useToast } from "@/components/admin/simple-ui";
import { pickFolderName } from "@/lib/folder-name";
import { useI18n } from "@/lib/i18n/client";
import { revalidateMatching, useCachedJson } from "@/lib/use-cached-json";

export type FolderRow = Folder & {
  totalIncome: number;
  incomeCount: number;
  totalExpense: number;
  expenseCount: number;
  netBalance: number;
};

type Adding = { kind: "donation" | "expense"; folderId: string };

/** The Folders page: every folder with its totals, and buttons to add entries straight into it. */
export function FoldersBoard({
  canAddDonation,
  canAddExpense,
  canManageFolders,
}: {
  canAddDonation: boolean;
  canAddExpense: boolean;
  canManageFolders: boolean;
}) {
  const { t, lang } = useI18n();
  const [toast, showToast] = useToast();
  const foldersQ = useCachedJson<{ folders?: FolderRow[] }>("/api/admin/folders");
  const folders = foldersQ.data?.folders ?? [];

  const [creating, setCreating] = useState(false);
  const [adding, setAdding] = useState<Adding | null>(null);
  const [result, setResult] = useState<{ kind: "success" | "error"; message: string } | null>(null);
  const closeCreate = useCallback(() => setCreating(false), []);
  const closeForm = useCallback(() => setAdding(null), []);

  // Names used before, offered while typing.
  const donationsQ = useCachedJson<{ donations?: Donation[] }>(adding?.kind === "donation" ? "/api/admin/donations" : null);
  const expensesQ = useCachedJson<{ expenses?: Expense[] }>(adding?.kind === "expense" ? "/api/admin/expenses" : null);
  const donorNames = useMemo(() => uniqueRecent((donationsQ.data?.donations ?? []).map((d) => d.donor_name)), [donationsQ.data]);
  const expenseNames = useMemo(() => uniqueRecent((expensesQ.data?.expenses ?? []).map((x) => x.description)), [expensesQ.data]);

  function saved(message: string) {
    setAdding(null);
    setResult({ kind: "success", message });
    revalidateMatching("/api/admin/");
  }
  const saveFailed = (message: string) => setResult({ kind: "error", message });

  return (
    <div className="s-stack">
      {canManageFolders && (
        <button className="s-btn s-btn-primary s-folder-new" onClick={() => setCreating(true)} type="button">
          <PlusIcon size={20} /> {t("newFolder")}
        </button>
      )}

      {foldersQ.error && (
        <p className="s-alert s-alert-error">{foldersQ.error === "!" ? t("noInternet") : foldersQ.error}</p>
      )}

      {foldersQ.loading ? (
        <ListSkeleton rows={3} />
      ) : folders.length === 0 ? (
        !foldersQ.error && <EmptyState text={t("noFoldersHint")} title={t("noFoldersYet")} />
      ) : (
        <div className="s-folder-grid">
          {folders.map((f) => (
            <article className="s-card s-folder-card" key={f.id}>
              <Link className="s-folder-open" href={`/admin/folders/${f.id}`}>
                <span className="s-entry-avatar"><FolderIcon size={24} /></span>
                <span className="s-entry-text">
                  <span className="s-folder-name">{pickFolderName(f, lang)}</span>
                  <span className="s-entry-sub">
                    {t("donationsCount", { n: f.incomeCount })} · {t("expensesCount", { n: f.expenseCount })}
                  </span>
                </span>
                <ChevronRightIcon size={20} />
              </Link>
              <div className="s-folder-totals">
                <span><small>{t("received")}</small><strong className="s-in">{formatMoney(f.totalIncome)}</strong></span>
                <span><small>{t("spent")}</small><strong className="s-out">{formatMoney(f.totalExpense)}</strong></span>
                <span><small>{t("balance")}</small><strong className={f.netBalance < 0 ? "s-out" : undefined}>{formatMoney(f.netBalance)}</strong></span>
              </div>
              {(canAddDonation || canAddExpense) && (
                <div className="s-folder-add">
                  {canAddDonation && (
                    <button className="s-btn s-btn-in" onClick={() => setAdding({ kind: "donation", folderId: f.id })} type="button">
                      <PlusIcon size={18} /> {t("nav.donations")}
                    </button>
                  )}
                  {canAddExpense && (
                    <button className="s-btn s-btn-out" onClick={() => setAdding({ kind: "expense", folderId: f.id })} type="button">
                      <PlusIcon size={18} /> {t("nav.expenses")}
                    </button>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      <FolderFormSheet
        editing={null}
        onClose={closeCreate}
        onSaved={() => {
          setCreating(false);
          showToast(t("folderCreated"));
          revalidateMatching("/api/admin/folders");
        }}
        open={creating}
      />
      {canAddDonation && (
        <DonationFormSheet
          editing={null}
          folderId={adding?.folderId}
          nameSuggestions={donorNames}
          onClose={closeForm}
          onSaved={saved}
          onSaveFailed={saveFailed}
          open={adding?.kind === "donation"}
        />
      )}
      {canAddExpense && (
        <ExpenseFormSheet
          descriptionSuggestions={expenseNames}
          editing={null}
          folderId={adding?.folderId}
          onClose={closeForm}
          onSaved={saved}
          onSaveFailed={saveFailed}
          open={adding?.kind === "expense"}
        />
      )}

      {toast}
      {result && <ResultDialog kind={result.kind} message={result.message} onClose={() => setResult(null)} />}
    </div>
  );
}
