/** Permissions the app itself relies on: they can never be deleted. */
export const CORE_PERMISSIONS = new Set([
  "dashboard.view",
  "users.read",
  "users.manage",
  "roles.manage",
  "audit.read",
  "settings.manage",
  "data_entry.view",
  "data_entry.write",
]);
