import type { AdminSession } from "@/lib/auth/admin";
import { DATE_RE, UUID_RE, cleanText } from "@/lib/api";
import { NO_FOLDER } from "@/lib/folder-name";
import { createDatabaseClient, getDb, type MongoQuery, type MongoRow } from "@/lib/mongodb";

/** Rules shared by donations and expenses ("entries") in the API routes. */

export type EntryKind = "donations" | "expenses";

const DATE_FIELD = { donations: "donated_at", expenses: "expense_at" } as const;
const SEARCH_FIELDS = { donations: ["donor_name", "receipt_no", "notes"], expenses: ["description"] };
const PAYMENT_MODES = ["offline", "online", "upi", "cheque", "bank_transfer"];

/** People without "view_all" only see and change the entries they recorded. */
export function scopeEntries(query: MongoQuery, session: AdminSession, kind: EntryKind) {
  const seesAll = session.role === "super_admin" || session.permissions.includes(`${kind}.view_all`);
  return seesAll ? query : query.eq("created_by", session.userId);
}

/** Newest first. */
export function sortEntries(query: MongoQuery, kind: EntryKind) {
  return query.order(DATE_FIELD[kind], { ascending: false }).order("created_at", { ascending: false });
}

/** Ids of the existing folders, needed only to find entries without one. Null when loading fails. */
export async function loadFolderIds(folder: string | null): Promise<string[] | null> {
  if (cleanText(folder) !== NO_FOLDER) return [];
  const { data, error } = await createDatabaseClient().from("folders").select("id");
  return error ? null : data.map((row: MongoRow) => row.id);
}

/** Entries of one folder. NO_FOLDER: those without a folder, or whose folder no longer exists. */
export function inFolder(query: MongoQuery, folder: string, folderIds: string[]) {
  return folder === NO_FOLDER ? query.notIn("folder_id", folderIds) : query.eq("folder_id", folder);
}

/** Optional filters from the address: from, to (YYYY-MM-DD), mode, folder (id or "none"), q (search). Invalid ones are ignored. */
export function filterEntries(query: MongoQuery, kind: EntryKind, params: URLSearchParams, folderIds: string[]) {
  const from = cleanText(params.get("from"));
  const to = cleanText(params.get("to"));
  const mode = cleanText(params.get("mode"));
  const folder = cleanText(params.get("folder"));
  const q = cleanText(params.get("q")).slice(0, 100);

  if (DATE_RE.test(from)) query.gte(DATE_FIELD[kind], from);
  if (DATE_RE.test(to)) query.lte(DATE_FIELD[kind], to);
  if (PAYMENT_MODES.includes(mode)) query.eq("mode", mode);
  if (folder === NO_FOLDER || UUID_RE.test(folder)) inFolder(query, folder, folderIds);
  if (q) query.search(SEARCH_FIELDS[kind], q);
  return query;
}

/* ─── Reading a submitted form ───────────────────────────────── */

const isPositive = (amount: unknown): amount is number => typeof amount === "number" && Number.isFinite(amount) && amount > 0;
const dateOrToday = (value: unknown) => (typeof value === "string" && value ? value : new Date().toISOString().slice(0, 10));
const modeOrOffline = (value: unknown) => (typeof value === "string" && value ? value : "offline");

/** The donation's fields, or null when the donor name, amount or receipt number is missing. */
export function readDonation(body: Record<string, unknown>) {
  const donor_name = cleanText(body.donor_name);
  const receipt_no = cleanText(body.receipt_no);
  if (!donor_name || !receipt_no || !isPositive(body.amount)) return null;
  return {
    donor_name,
    amount: body.amount,
    mode: modeOrOffline(body.mode),
    receipt_no,
    notes: cleanText(body.notes) || null,
    donated_at: dateOrToday(body.donated_at),
  };
}

/** The expense's fields, or null when the description or amount is missing. */
export function readExpense(body: Record<string, unknown>) {
  const description = cleanText(body.description);
  if (!description || !isPositive(body.amount)) return null;
  return {
    description,
    amount: body.amount,
    mode: modeOrOffline(body.mode),
    proof_path: cleanText(body.proof_path) || null,
    proof_url: cleanText(body.proof_url) || null,
    expense_at: dateOrToday(body.expense_at),
  };
}

const folderOrNull = (value: unknown) => (typeof value === "string" && UUID_RE.test(value) ? value : null);

/** Folder and "who recorded it", saved when an entry is added. */
export function newEntryFields(body: Record<string, unknown>, session: AdminSession) {
  return {
    folder_id: folderOrNull(body.folder_id),
    created_by: session.userId,
    created_by_name: session.userName || session.mobile,
    updated_by: null,
    updated_by_name: null,
  };
}

/** "Who changed it", saved on every edit, and the new folder when one was sent. */
export function editedEntryFields(body: Record<string, unknown>, session: AdminSession) {
  return {
    ...("folder_id" in body && { folder_id: folderOrNull(body.folder_id) }),
    updated_by: session.userId,
    updated_by_name: session.userName || session.mobile,
  };
}

/* ─── Names of the people behind an entry ────────────────────── */

export async function attachEntryAuditNames<T extends MongoRow>(entries: T[]): Promise<(T & { created_by_name: string; updated_by_name: string | null })[]> {
  // Most entries already carry the names; only look up the ones that do not.
  const missing = new Set<string>();
  for (const entry of entries) {
    if (entry.created_by && !entry.created_by_name) missing.add(entry.created_by);
    if (entry.updated_by && !entry.updated_by_name) missing.add(entry.updated_by);
  }

  const nameById = new Map<string, string>();
  if (missing.size) {
    const db = await getDb();
    const users = db.collection("users").find({ id: { $in: [...missing] } }, { projection: { id: 1, username: 1, mobile: 1 } });
    for await (const user of users) nameById.set(user.id, user.username || user.mobile);
  }

  return entries.map((entry) => ({
    ...entry,
    created_by_name: entry.created_by_name || nameById.get(entry.created_by) || "Unknown",
    updated_by_name: entry.updated_by ? entry.updated_by_name || nameById.get(entry.updated_by) || "Unknown" : null,
  }));
}
