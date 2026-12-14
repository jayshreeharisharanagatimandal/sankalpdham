import type { AdminSession } from "@/lib/auth/admin";

export type EntryKind = "donations" | "expenses";

export function canViewAllEntries(session: AdminSession, kind: EntryKind) {
  return session.role === "super_admin" || session.permissions.includes(`${kind}.view_all`);
}
