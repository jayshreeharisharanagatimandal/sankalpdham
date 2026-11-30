"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

type RoleItem = {
  code: string;
  name: string;
  description: string;
  permissions: string[];
  userCount: number;
};
type PermissionItem = { code: string; description: string };
type AuditItem = {
  id: string; action: string; actorEmail: string;
  targetEmail: string | null; details: Record<string, unknown>; createdAt: string;
};

const PROTECTED_SUPER = new Set(["dashboard.view","users.read","users.manage","roles.manage"]);
const CORE_PERMISSIONS = new Set([
  "dashboard.view","users.read","users.manage","roles.manage",
  "audit.read","settings.manage","data_entry.view","data_entry.write",
]);
const MODULE_LABELS: Record<string, string> = {
  dashboard:"Dashboard", data_entry:"Data Entry", users:"Users",
  roles:"Roles & Permissions", audit:"Audit Logs", settings:"Settings",
};

function moduleLabel(key: string) {
  return MODULE_LABELS[key] ?? key.split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

function actionLabel(code: string) {
  const action = code.split(".")[1] ?? code;
  return action.split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

function toSlug(s: string) {
  return s.trim().toLowerCase().replace(/[^a-z0-9]+/g,"_").replace(/^_+|_+$/g,"").slice(0,30);
}

function groupByModule(perms: PermissionItem[]) {
  const map = new Map<string, PermissionItem[]>();
  for (const p of perms) {
    const mod = p.code.includes(".") ? p.code.split(".")[0]! : "general";
    (map.get(mod) ?? (map.set(mod, []), map.get(mod)!)).push(p);
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
}

export function RolesManager({ canReadAudit }: { canReadAudit: boolean }) {
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [permissions, setPermissions] = useState<PermissionItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditItem[]>([]);
  const [selectedCode, setSelectedCode] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [savingCode, setSavingCode] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [panel, setPanel] = useState<"none" | "role" | "perm">("none");

  /* Create role */
  const [roleName, setRoleName] = useState("");
  const [roleDesc, setRoleDesc] = useState("");
  const [rolePerms, setRolePerms] = useState<string[]>(["dashboard.view"]);
  const [creatingRole, setCreatingRole] = useState(false);

  /* Create permission */
  const [permSection, setPermSection] = useState("Data Entry");
  const [customSection, setCustomSection] = useState("");
  const [permAction, setPermAction] = useState("");
  const [permDesc, setPermDesc] = useState("");
  const [creatingPerm, setCreatingPerm] = useState(false);

  const fetchAll = useCallback(async () => {
    const [rolesRes, auditRes] = await Promise.all([
      fetch("/api/admin/roles"),
      canReadAudit ? fetch("/api/admin/audit") : Promise.resolve(null),
    ]);
    return {
      rolesRes,
      rolesJson: (await rolesRes.json()) as { roles?: RoleItem[]; permissions?: PermissionItem[]; error?: string },
      auditJson: auditRes ? ((await auditRes.json()) as { logs?: AuditItem[] }) : { logs: [] },
    };
  }, [canReadAudit]);

  const reload = useCallback(async () => {
    setError("");
    try {
      const { rolesRes, rolesJson, auditJson } = await fetchAll();
      if (!rolesRes.ok) { setError(rolesJson.error ?? "Failed to load."); return; }
      const nextRoles = rolesJson.roles ?? [];
      setRoles(nextRoles);
      setPermissions(rolesJson.permissions ?? []);
      setAuditLogs(auditJson.logs ?? []);
      setSelectedCode((prev) => nextRoles.some((r) => r.code === prev) ? prev : (nextRoles[0]?.code ?? ""));
    } catch { setError("Network error."); }
    finally { setLoading(false); }
  }, [fetchAll]);

  useEffect(() => {
    let active = true;
    fetchAll().then(({ rolesRes, rolesJson, auditJson }) => {
      if (!active) return;
      if (!rolesRes.ok) { setError(rolesJson.error ?? "Failed to load."); return; }
      const nextRoles = rolesJson.roles ?? [];
      setRoles(nextRoles); setPermissions(rolesJson.permissions ?? []); setAuditLogs(auditJson.logs ?? []);
      setSelectedCode(nextRoles[0]?.code ?? "");
    }).catch(() => { if (active) setError("Network error."); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fetchAll]);

  const grouped = useMemo(() => groupByModule(permissions), [permissions]);
  const selectedRole = useMemo(() => roles.find((r) => r.code === selectedCode) ?? roles[0] ?? null, [roles, selectedCode]);

  function togglePerm(roleCode: string, permCode: string) {
    if (roleCode === "super_admin" && PROTECTED_SUPER.has(permCode)) return;
    setRoles((prev) => prev.map((r) => r.code !== roleCode ? r : {
      ...r, permissions: r.permissions.includes(permCode)
        ? r.permissions.filter((p) => p !== permCode)
        : [...r.permissions, permCode],
    }));
  }

  async function saveRole(role: RoleItem) {
    setError(""); setMessage(""); setSavingCode(role.code);
    try {
      const res = await fetch(`/api/admin/roles/${role.code}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ permissions: role.permissions }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) { setError(json.error ?? "Could not save."); return; }
      setMessage(`Saved permissions for "${role.name}".`);
      await reload();
    } catch { setError("Network error."); } finally { setSavingCode(null); }
  }

  async function deleteRole(role: RoleItem) {
    setError(""); setMessage(""); setSavingCode(role.code);
    try {
      const res = await fetch(`/api/admin/roles/${role.code}`, { method: "DELETE" });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) { setError(json.error ?? "Could not delete role."); return; }
      setMessage(`Deleted role "${role.name}".`);
      await reload();
    } catch { setError("Network error."); } finally { setSavingCode(null); }
  }

  async function handleCreateRole(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError(""); setMessage("");
    const code = toSlug(roleName);
    if (code.length < 2 || !/^[a-z]/.test(code)) {
      setError("Role name must start with a letter and be at least 2 characters."); return;
    }
    setCreatingRole(true);
    try {
      const res = await fetch("/api/admin/roles", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: roleName.trim(), code, description: roleDesc.trim(), permissions: rolePerms }),
      });
      const json = (await res.json()) as { error?: string; code?: string };
      if (!res.ok) { setError(json.error ?? "Could not create role."); return; }
      setRoleName(""); setRoleDesc(""); setRolePerms(["dashboard.view"]); setPanel("none");
      setMessage(`Role "${roleName.trim()}" created.`);
      await reload();
      if (json.code) setSelectedCode(json.code);
    } catch { setError("Network error."); } finally { setCreatingRole(false); }
  }

  async function handleCreatePerm(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); setError(""); setMessage("");
    const activeSection = permSection === "__custom__" ? customSection : permSection;
    const sSlug = toSlug(activeSection), aSlug = toSlug(permAction);
    if (sSlug.length < 2 || aSlug.length < 2) {
      setError("Section and action must each be at least 2 characters."); return;
    }
    const code = `${sSlug}.${aSlug}`;
    const desc = permDesc.trim() || `Allow ${permAction.trim()} in ${activeSection.trim()}`;
    setCreatingPerm(true);
    try {
      const res = await fetch("/api/admin/permissions", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, description: desc }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) { setError(json.error ?? "Could not create permission."); return; }
      setPermAction(""); setPermDesc(""); setCustomSection(""); setPanel("none");
      setMessage(`Permission "${code}" created.`);
      await reload();
    } catch { setError("Network error."); } finally { setCreatingPerm(false); }
  }

  async function deletePerm(code: string) {
    setError(""); setMessage("");
    try {
      const res = await fetch(`/api/admin/permissions/${encodeURIComponent(code)}`, { method: "DELETE" });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) { setError(json.error ?? "Could not delete."); return; }
      setMessage(`Permission "${code}" deleted.`);
      await reload();
    } catch { setError("Network error."); }
  }

  if (loading) return <p className="admin-muted">Loading roles and permissions…</p>;

  return (
    <div className="admin-stack">
      {/* Stats */}
      <div className="admin-stats-grid">
        <div className="admin-stat-card">
          <span className="admin-stat-label">Roles</span>
          <span className="admin-stat-value">{roles.length}</span>
          <span className="admin-stat-sub">Configured in this workspace</span>
        </div>
        <div className="admin-stat-card">
          <span className="admin-stat-label">Permissions</span>
          <span className="admin-stat-value">{permissions.length}</span>
          <span className="admin-stat-sub">Across {grouped.length} modules</span>
        </div>
      </div>

      {/* Banners */}
      {error && <p className="admin-banner admin-banner-error">{error}</p>}
      {message && <p className="admin-banner admin-banner-ok">{message}</p>}

      {/* Toolbar */}
      <div className="admin-toolbar">
        <div className="admin-toolbar-left">
          <button
            className={panel === "role" ? "admin-btn-primary" : "admin-btn-secondary"}
            onClick={() => setPanel((p) => (p === "role" ? "none" : "role"))}
            type="button"
          >
            {panel === "role" ? "Cancel" : "Create role"}
          </button>
          <button
            className={panel === "perm" ? "admin-btn-primary" : "admin-btn-secondary"}
            onClick={() => setPanel((p) => (p === "perm" ? "none" : "perm"))}
            type="button"
          >
            {panel === "perm" ? "Cancel" : "Create permission"}
          </button>
        </div>
      </div>

      {/* Create role panel */}
      {panel === "role" && (
        <div className="admin-drawer">
          <div className="admin-drawer-header">
            <div>
              <h2 className="admin-drawer-title">Create a new role</h2>
              <p className="admin-drawer-desc">
                Name your role (e.g. &ldquo;Data Reviewer&rdquo;) and pick its permissions. The system ID is generated automatically.
              </p>
            </div>
          </div>
          <div className="admin-drawer-body">
            <form onSubmit={handleCreateRole} className="admin-stack">
              <div className="admin-form-grid">
                <div className="admin-form-field">
                  <label>Role name <span style={{ color: "var(--danger)" }}>*</span></label>
                  <input onChange={(e) => setRoleName(e.target.value)} placeholder="e.g. Data Reviewer" required type="text" value={roleName} />
                  {roleName && <p className="admin-form-hint">System ID: <code>{toSlug(roleName)}</code></p>}
                </div>
                <div className="admin-form-field">
                  <label>Description</label>
                  <input onChange={(e) => setRoleDesc(e.target.value)} placeholder="What can this role do?" type="text" value={roleDesc} />
                </div>
              </div>

              <div>
                <p className="admin-section-label">Select permissions for this role</p>
                <div className="admin-module-groups">
                  {grouped.map(([mod, perms]) => (
                    <div key={mod}>
                      <p className="admin-module-heading">{moduleLabel(mod)}</p>
                      <div className="admin-perm-grid">
                        {perms.map((perm) => (
                          <label className="admin-perm-card" key={perm.code}>
                            <input
                              checked={rolePerms.includes(perm.code)}
                              onChange={() => setRolePerms((prev) => prev.includes(perm.code) ? prev.filter((p) => p !== perm.code) : [...prev, perm.code])}
                              type="checkbox"
                            />
                            <div className="admin-perm-card-text">
                              <span className="admin-perm-card-name">{actionLabel(perm.code)}</span>
                              <span className="admin-perm-card-desc">{perm.description}</span>
                            </div>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <button className="admin-btn-primary" disabled={creatingRole} type="submit">
                  {creatingRole ? "Creating…" : "Create role"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create permission panel */}
      {panel === "perm" && (
        <div className="admin-drawer">
          <div className="admin-drawer-header">
            <div>
              <h2 className="admin-drawer-title">Create a new permission</h2>
              <p className="admin-drawer-desc">
                Pick a section (like &ldquo;Donations&rdquo;) and an action (like &ldquo;Approve&rdquo;). The permission code is generated automatically and immediately assigned to Super Admin.
              </p>
            </div>
          </div>
          <div className="admin-drawer-body">
            <form onSubmit={handleCreatePerm} className="admin-stack">
              <div className="admin-form-grid">
                <div className="admin-form-field">
                  <label>Section / Module <span style={{ color: "var(--danger)" }}>*</span></label>
                  <select
                    className="admin-select"
                    onChange={(e) => setPermSection(e.target.value)}
                    value={permSection}
                  >
                    {["Data Entry","Donations","Reports","Users","Settings","Dashboard"].map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                    <option value="__custom__">Other (enter below)…</option>
                  </select>
                  {permSection === "__custom__" && (
                    <input
                      onChange={(e) => setCustomSection(e.target.value)}
                      placeholder="e.g. Inventory"
                      required type="text" value={customSection}
                      style={{ marginTop: 8 }}
                    />
                  )}
                </div>
                <div className="admin-form-field">
                  <label>Action <span style={{ color: "var(--danger)" }}>*</span></label>
                  <input onChange={(e) => setPermAction(e.target.value)} placeholder="e.g. Approve, Export, Delete" required type="text" value={permAction} />
                </div>
                <div className="admin-form-field">
                  <label>Description</label>
                  <input onChange={(e) => setPermDesc(e.target.value)} placeholder="What does this permission allow?" type="text" value={permDesc} />
                </div>
              </div>
              {permAction && permSection && (
                <p className="admin-form-hint">
                  Permission code: <code>{`${toSlug(permSection === "__custom__" ? customSection : permSection)}.${toSlug(permAction)}`}</code>
                </p>
              )}
              <div>
                <button className="admin-btn-primary" disabled={creatingPerm} type="submit">
                  {creatingPerm ? "Creating…" : "Create permission"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Role matrix */}
      {selectedRole && (
        <div className="admin-rbac-layout">
          {/* Role list */}
          <div className="admin-card" style={{ padding: 0 }}>
            <div style={{ padding: "14px 16px", borderBottom: "1px solid var(--border)" }}>
              <h3 style={{ margin: 0, fontSize: 13, fontWeight: 700, color: "var(--text)" }}>Roles</h3>
            </div>
            <div className="admin-role-list">
              {roles.map((r) => (
                <button
                  key={r.code}
                  className={`admin-role-btn${r.code === selectedCode ? " active" : ""}`}
                  onClick={() => setSelectedCode(r.code)}
                  type="button"
                >
                  <strong>{r.name}</strong>
                  <small>{r.permissions.length} permissions · {r.userCount} users</small>
                </button>
              ))}
            </div>
          </div>

          {/* Permission matrix for selected role */}
          <div className="admin-card">
            <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
              <div>
                <h2 style={{ margin: "0 0 4px", fontSize: 16, fontWeight: 700 }}>
                  {selectedRole.name}
                  {selectedRole.code === "super_admin" && (
                    <span className="badge badge-neutral" style={{ marginLeft: 8, verticalAlign: "middle" }}>Locked</span>
                  )}
                </h2>
                <p style={{ margin: 0, fontSize: 13, color: "var(--text-muted)" }}>
                  {selectedRole.code === "super_admin"
                    ? "Super Admin has all permissions and cannot be modified or deleted."
                    : selectedRole.description || "Select permissions, then click Save Changes."}
                </p>
              </div>
              {selectedRole.code !== "super_admin" && (
                <div className="admin-row">
                  <button
                    className="admin-btn-danger"
                    disabled={savingCode === selectedRole.code || selectedRole.userCount > 0}
                    onClick={() => void deleteRole(selectedRole)}
                    title={selectedRole.userCount > 0 ? "Move all users off this role first" : "Delete role"}
                    type="button"
                  >
                    Delete
                  </button>
                  <button
                    className="admin-btn-primary"
                    disabled={savingCode === selectedRole.code}
                    onClick={() => void saveRole(selectedRole)}
                    type="button"
                  >
                    {savingCode === selectedRole.code ? "Saving…" : "Save changes"}
                  </button>
                </div>
              )}
            </div>

            <div className="admin-module-groups">
              {grouped.map(([mod, perms]) => (
                <div key={mod}>
                  <p className="admin-module-heading">{moduleLabel(mod)}</p>
                  <div className="admin-perm-grid">
                    {perms.map((perm) => {
                      const isSuperAdmin = selectedRole.code === "super_admin";
                      const checked = isSuperAdmin || selectedRole.permissions.includes(perm.code);
                      const locked = isSuperAdmin;
                      const isCustom = !CORE_PERMISSIONS.has(perm.code);
                      return (
                        <div className="admin-perm-wrap" key={perm.code}>
                          <label className="admin-perm-card">
                            <input
                              checked={checked}
                              disabled={locked}
                              onChange={() => !locked && togglePerm(selectedRole.code, perm.code)}
                              type="checkbox"
                            />
                            <div className="admin-perm-card-text">
                              <span className="admin-perm-card-name">{actionLabel(perm.code)}</span>
                              <span className="admin-perm-card-desc">{perm.description}</span>
                            </div>
                          </label>
                          {isCustom && !locked && (
                            <button
                              className="admin-perm-delete-btn"
                              onClick={() => void deletePerm(perm.code)}
                              title="Delete this custom permission"
                              type="button"
                            >
                              ×
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Audit log */}
      {canReadAudit && auditLogs.length > 0 && (
        <div className="admin-card" style={{ padding: 0 }}>
          <div style={{ padding: "14px 20px", borderBottom: "1px solid var(--border)" }}>
            <h2 className="admin-card-title">Recent activity</h2>
          </div>
          <div className="admin-table-wrap" style={{ border: "none", borderRadius: 0 }}>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Who</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.slice(0, 10).map((log) => (
                  <tr key={log.id}>
                    <td style={{ color: "var(--text-muted)", whiteSpace: "nowrap" }}>
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td>{log.actorEmail}</td>
                    <td><code style={{ fontSize: 12 }}>{log.action.replace(".", " → ")}</code></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
