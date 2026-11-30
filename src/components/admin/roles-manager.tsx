"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

type RoleItem = {
  code: string;
  name: string;
  description: string;
  permissions: string[];
  userCount: number;
};

type PermissionItem = {
  code: string;
  description: string;
};

type AuditItem = {
  id: string;
  action: string;
  actorEmail: string;
  targetEmail: string | null;
  details: Record<string, unknown>;
  createdAt: string;
};

const PROTECTED_SUPER_ADMIN_PERMISSIONS = new Set([
  "dashboard.view",
  "users.read",
  "users.manage",
  "roles.manage",
]);

const CORE_PERMISSIONS = new Set([
  "dashboard.view",
  "users.read",
  "users.manage",
  "roles.manage",
  "audit.read",
  "settings.manage",
  "data_entry.view",
  "data_entry.write",
]);

const MODULE_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  data_entry: "Data Entry",
  users: "Users",
  roles: "Roles & Permissions",
  audit: "Activity Logs",
  settings: "Settings",
};

function formatSlug(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 30);
}

function formatModuleTitle(moduleKey: string) {
  if (MODULE_LABELS[moduleKey]) return MODULE_LABELS[moduleKey];
  return moduleKey
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatPermTitle(code: string) {
  const parts = code.split(".");
  const action = parts[1] ?? code;
  return action
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function groupPermissionsByModule(permissions: PermissionItem[]) {
  const groups = new Map<string, PermissionItem[]>();
  for (const perm of permissions) {
    const dotIdx = perm.code.indexOf(".");
    const moduleKey = dotIdx > 0 ? perm.code.slice(0, dotIdx) : "general";
    const list = groups.get(moduleKey) ?? [];
    list.push(perm);
    groups.set(moduleKey, list);
  }
  return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
}

export function RolesManager({ canReadAudit }: { canReadAudit: boolean }) {
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [permissions, setPermissions] = useState<PermissionItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditItem[]>([]);
  const [selectedRoleCode, setSelectedRoleCode] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [savingCode, setSavingCode] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Toggleable panels for creating a role or permission
  const [openPanel, setOpenPanel] = useState<"none" | "role" | "permission">(
    "none",
  );

  // Create Role state (no confusing code field needed!)
  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleDesc, setNewRoleDesc] = useState("");
  const [newRolePerms, setNewRolePerms] = useState<string[]>(["dashboard.view"]);
  const [creatingRole, setCreatingRole] = useState(false);

  // Create Permission state (plain Section + Action)
  const [permSection, setPermSection] = useState("Data Entry");
  const [customPermSection, setCustomPermSection] = useState("");
  const [permAction, setPermAction] = useState("");
  const [permDesc, setPermDesc] = useState("");
  const [creatingPerm, setCreatingPerm] = useState(false);

  const fetchAll = useCallback(async () => {
    const [rolesRes, auditRes] = await Promise.all([
      fetch("/api/admin/roles"),
      canReadAudit ? fetch("/api/admin/audit") : Promise.resolve(null),
    ]);
    const rolesJson = (await rolesRes.json()) as {
      roles?: RoleItem[];
      permissions?: PermissionItem[];
      error?: string;
    };
    const auditJson = auditRes
      ? ((await auditRes.json()) as { logs?: AuditItem[] })
      : { logs: [] };
    return { rolesRes, rolesJson, auditJson };
  }, [canReadAudit]);

  const reload = useCallback(async () => {
    setError("");
    try {
      const { rolesRes, rolesJson, auditJson } = await fetchAll();
      if (!rolesRes.ok) {
        setError(rolesJson.error ?? "Failed to load roles and permissions.");
        return;
      }
      const nextRoles = rolesJson.roles ?? [];
      setRoles(nextRoles);
      setPermissions(rolesJson.permissions ?? []);
      setAuditLogs(auditJson.logs ?? []);
      setSelectedRoleCode((prev) =>
        nextRoles.some((r) => r.code === prev)
          ? prev
          : (nextRoles[0]?.code ?? ""),
      );
    } catch {
      setError("Network error while loading data.");
    } finally {
      setLoading(false);
    }
  }, [fetchAll]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then(({ rolesRes, rolesJson, auditJson }) => {
        if (!active) return;
        if (!rolesRes.ok) {
          setError(rolesJson.error ?? "Failed to load roles and permissions.");
          return;
        }
        const nextRoles = rolesJson.roles ?? [];
        setRoles(nextRoles);
        setPermissions(rolesJson.permissions ?? []);
        setAuditLogs(auditJson.logs ?? []);
        setSelectedRoleCode(nextRoles[0]?.code ?? "");
      })
      .catch(() => {
        if (active) setError("Network error while loading data.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchAll]);

  const groupedPermissions = useMemo(
    () => groupPermissionsByModule(permissions),
    [permissions],
  );

  const sectionOptions = useMemo(() => {
    const defaults = [
      "Data Entry",
      "Donations",
      "Reports",
      "Users",
      "Roles & Permissions",
      "Settings",
      "Dashboard",
    ];
    const fromPerms = groupedPermissions.map(([key]) =>
      formatModuleTitle(key),
    );
    return [...new Set([...defaults, ...fromPerms])];
  }, [groupedPermissions]);

  const selectedRole = useMemo(
    () => roles.find((r) => r.code === selectedRoleCode) ?? roles[0] ?? null,
    [roles, selectedRoleCode],
  );

  function togglePermission(roleCode: string, permCode: string) {
    if (
      roleCode === "super_admin" &&
      PROTECTED_SUPER_ADMIN_PERMISSIONS.has(permCode)
    ) {
      return;
    }
    setRoles((prev) =>
      prev.map((role) => {
        if (role.code !== roleCode) return role;
        const has = role.permissions.includes(permCode);
        return {
          ...role,
          permissions: has
            ? role.permissions.filter((p) => p !== permCode)
            : [...role.permissions, permCode],
        };
      }),
    );
  }

  async function saveRole(role: RoleItem) {
    setError("");
    setMessage("");
    setSavingCode(role.code);
    try {
      const res = await fetch(`/api/admin/roles/${role.code}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ permissions: role.permissions }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Could not save changes.");
        return;
      }
      setMessage(`Saved permissions for "${role.name}".`);
      await reload();
    } catch {
      setError("Network error while saving changes.");
    } finally {
      setSavingCode(null);
    }
  }

  async function deleteRole(role: RoleItem) {
    setError("");
    setMessage("");
    setSavingCode(role.code);
    try {
      const res = await fetch(`/api/admin/roles/${role.code}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Could not delete role.");
        return;
      }
      setMessage(`Deleted role "${role.name}".`);
      await reload();
    } catch {
      setError("Network error while deleting role.");
    } finally {
      setSavingCode(null);
    }
  }

  async function handleCreateRole(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    const generatedCode = formatSlug(newRoleName);
    if (generatedCode.length < 2 || !/^[a-z]/.test(generatedCode)) {
      setError("Role name must start with a letter and have at least 2 characters.");
      return;
    }

    setCreatingRole(true);
    try {
      const res = await fetch("/api/admin/roles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newRoleName.trim(),
          code: generatedCode,
          description: newRoleDesc.trim(),
          permissions: newRolePerms,
        }),
      });
      const json = (await res.json()) as { error?: string; code?: string };
      if (!res.ok) {
        setError(json.error ?? "Could not create role.");
        return;
      }
      setNewRoleName("");
      setNewRoleDesc("");
      setNewRolePerms(["dashboard.view"]);
      setOpenPanel("none");
      setMessage(`Role "${newRoleName.trim()}" created.`);
      await reload();
      if (json.code) setSelectedRoleCode(json.code);
    } catch {
      setError("Network error while creating role.");
    } finally {
      setCreatingRole(false);
    }
  }

  async function handleCreatePermission(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    const activeSection =
      permSection === "__custom__" ? customPermSection : permSection;
    const sectionSlug = formatSlug(activeSection);
    const actionSlug = formatSlug(permAction);
    if (
      sectionSlug.length < 2 ||
      actionSlug.length < 2 ||
      !/^[a-z]/.test(sectionSlug) ||
      !/^[a-z]/.test(actionSlug)
    ) {
      setError(
        "Section and Action must start with a letter and be at least 2 characters.",
      );
      return;
    }

    const generatedCode = `${sectionSlug}.${actionSlug}`;
    const finalDesc =
      permDesc.trim() ||
      `Allow ${permAction.trim()} in ${activeSection.trim()}`;

    setCreatingPerm(true);
    try {
      const res = await fetch("/api/admin/permissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: generatedCode,
          description: finalDesc,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Could not create permission.");
        return;
      }
      setPermAction("");
      setPermDesc("");
      setCustomPermSection("");
      setOpenPanel("none");
      setMessage(
        `Permission "${permAction.trim()}" added under ${activeSection.trim()}.`,
      );
      await reload();
    } catch {
      setError("Network error while creating permission.");
    } finally {
      setCreatingPerm(false);
    }
  }

  async function deletePermission(code: string) {
    setError("");
    setMessage("");
    try {
      const res = await fetch(`/api/admin/permissions/${encodeURIComponent(code)}`, {
        method: "DELETE",
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Could not delete permission.");
        return;
      }
      setMessage("Permission deleted.");
      await reload();
    } catch {
      setError("Network error while deleting permission.");
    }
  }

  if (loading) {
    return <p className="admin-muted">Loading roles and permissions...</p>;
  }

  return (
    <div className="admin-rbac-stack">
      {/* Top Action Bar */}
      <div className="admin-action-bar">
        <div className="admin-action-buttons">
          <button
            className={
              openPanel === "role" ? "admin-btn-primary" : "admin-btn-secondary"
            }
            onClick={() =>
              setOpenPanel((p) => (p === "role" ? "none" : "role"))
            }
            type="button"
          >
            + Create Role
          </button>
          <button
            className={
              openPanel === "permission"
                ? "admin-btn-primary"
                : "admin-btn-secondary"
            }
            onClick={() =>
              setOpenPanel((p) => (p === "permission" ? "none" : "permission"))
            }
            type="button"
          >
            + Create Permission
          </button>
        </div>
        <span className="admin-muted">
          {roles.length} roles · {permissions.length} permissions
        </span>
      </div>

      {error ? (
        <p className="admin-banner-error" role="alert">
          {error}
        </p>
      ) : null}
      {message ? <p className="admin-banner-ok">{message}</p> : null}

      {/* Create Role Drawer Card */}
      {openPanel === "role" ? (
        <section className="admin-card-white">
          <div className="admin-role-header">
            <div>
              <h2>Create a new role</h2>
              <p className="admin-muted">
                Give the role a name (like &ldquo;Data Entry&rdquo; or
                &ldquo;Supervisor&rdquo;) and pick what it can access.
              </p>
            </div>
            <button
              className="admin-btn-secondary"
              onClick={() => setOpenPanel("none")}
              type="button"
            >
              Cancel
            </button>
          </div>
          <form className="admin-stack-form" onSubmit={handleCreateRole}>
            <div className="admin-two-col">
              <label>
                Role Name
                <input
                  onChange={(e) => setNewRoleName(e.target.value)}
                  placeholder="e.g. Data Reviewer"
                  required
                  type="text"
                  value={newRoleName}
                />
              </label>
              <label>
                Description (optional)
                <input
                  onChange={(e) => setNewRoleDesc(e.target.value)}
                  placeholder="e.g. Can view and verify data entries"
                  type="text"
                  value={newRoleDesc}
                />
              </label>
            </div>
            <div className="admin-perm-checklist">
              <span>Select permissions for this role</span>
              <div className="admin-perm-grid">
                {permissions.map((perm) => (
                  <label className="admin-perm-item" key={perm.code}>
                    <input
                      checked={newRolePerms.includes(perm.code)}
                      onChange={() =>
                        setNewRolePerms((prev) =>
                          prev.includes(perm.code)
                            ? prev.filter((p) => p !== perm.code)
                            : [...prev, perm.code],
                        )
                      }
                      type="checkbox"
                    />
                    <span>
                      <strong>
                        {formatModuleTitle(perm.code.split(".")[0] ?? "")}:{" "}
                        {formatPermTitle(perm.code)}
                      </strong>
                      <small>{perm.description}</small>
                    </span>
                  </label>
                ))}
              </div>
            </div>
            <div>
              <button
                className="admin-btn-primary"
                disabled={creatingRole}
                type="submit"
              >
                {creatingRole ? "Creating..." : "Create Role"}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {/* Create Permission Drawer Card */}
      {openPanel === "permission" ? (
        <section className="admin-card-white">
          <div className="admin-role-header">
            <div>
              <h2>Create a new permission</h2>
              <p className="admin-muted">
                Add a new capability (for example: Section &ldquo;Donations&rdquo;,
                Action &ldquo;Approve&rdquo;).
              </p>
            </div>
            <button
              className="admin-btn-secondary"
              onClick={() => setOpenPanel("none")}
              type="button"
            >
              Cancel
            </button>
          </div>
          <form className="admin-stack-form" onSubmit={handleCreatePermission}>
            <div className="admin-two-col">
              <label>
                Section / Area
                <select
                  onChange={(e) => setPermSection(e.target.value)}
                  value={permSection}
                >
                  {sectionOptions.map((sec) => (
                    <option key={sec} value={sec}>
                      {sec}
                    </option>
                  ))}
                  <option value="__custom__">+ Other (Custom section)...</option>
                </select>
                {permSection === "__custom__" ? (
                  <input
                    onChange={(e) => setCustomPermSection(e.target.value)}
                    placeholder="Enter custom section name (e.g. Inventory)"
                    required
                    type="text"
                    value={customPermSection}
                  />
                ) : null}
              </label>
              <label>
                Action Name
                <input
                  onChange={(e) => setPermAction(e.target.value)}
                  placeholder="e.g. Approve, Export, Delete"
                  required
                  type="text"
                  value={permAction}
                />
              </label>
            </div>
            <label>
              What does this allow? (optional)
              <input
                onChange={(e) => setPermDesc(e.target.value)}
                placeholder="e.g. Allows approving submitted data entries"
                type="text"
                value={permDesc}
              />
            </label>
            <div>
              <button
                className="admin-btn-primary"
                disabled={creatingPerm}
                type="submit"
              >
                {creatingPerm ? "Creating..." : "Create Permission"}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {/* Main Split: Left = Role List, Right = Permissions for Selected Role */}
      {selectedRole ? (
        <div className="admin-rbac-split">
          <aside className="admin-card-white admin-role-list">
            <div className="admin-role-list-head">
              <h2>1. Pick a Role</h2>
            </div>
            <div className="admin-role-items">
              {roles.map((r) => (
                <button
                  className={
                    r.code === selectedRole.code
                      ? "admin-role-item active"
                      : "admin-role-item"
                  }
                  key={r.code}
                  onClick={() => setSelectedRoleCode(r.code)}
                  type="button"
                >
                  <strong>{r.name}</strong>
                  <small>
                    {r.permissions.length} permissions · {r.userCount} users
                  </small>
                </button>
              ))}
            </div>
          </aside>

          <section className="admin-card-white">
            <div className="admin-role-header">
              <div>
                <h2>2. Permissions for {selectedRole.name}</h2>
                <p className="admin-muted">
                  {selectedRole.code === "super_admin"
                    ? "Super Admin is constant — it automatically has all permissions and cannot be modified or deleted."
                    : selectedRole.description ||
                      "Check the boxes below to choose what this role can do, then click Save Changes."}
                </p>
              </div>
              {selectedRole.code !== "super_admin" ? (
                <div className="admin-role-actions">
                  <button
                    className="admin-btn-secondary"
                    disabled={
                      savingCode === selectedRole.code ||
                      selectedRole.userCount > 0
                    }
                    onClick={() => void deleteRole(selectedRole)}
                    title={
                      selectedRole.userCount > 0
                        ? "Move users to another role before deleting"
                        : "Delete this role"
                    }
                    type="button"
                  >
                    Delete Role
                  </button>
                  <button
                    className="admin-btn-primary"
                    disabled={savingCode === selectedRole.code}
                    onClick={() => void saveRole(selectedRole)}
                    type="button"
                  >
                    {savingCode === selectedRole.code
                      ? "Saving..."
                      : "Save Changes"}
                  </button>
                </div>
              ) : null}
            </div>

            <div className="admin-module-groups">
              {groupedPermissions.map(([moduleKey, perms]) => (
                <div className="admin-module-group" key={moduleKey}>
                  <h3 className="admin-module-title">
                    {formatModuleTitle(moduleKey)}
                  </h3>
                  <div className="admin-perm-grid">
                    {perms.map((perm) => {
                      const isSuperAdmin = selectedRole.code === "super_admin";
                      const checked =
                        isSuperAdmin ||
                        selectedRole.permissions.includes(perm.code);
                      const locked = isSuperAdmin;
                      const isCustom = !CORE_PERMISSIONS.has(perm.code);

                      return (
                        <div className="admin-perm-item-wrap" key={perm.code}>
                          <label className="admin-perm-item">
                            <input
                              checked={checked}
                              disabled={locked}
                              onChange={() =>
                                togglePermission(selectedRole.code, perm.code)
                              }
                              type="checkbox"
                            />
                            <span>
                              <strong>{formatPermTitle(perm.code)}</strong>
                              <small>{perm.description}</small>
                            </span>
                          </label>
                          {isCustom ? (
                            <button
                              aria-label={`Delete ${perm.code}`}
                              className="admin-perm-delete"
                              onClick={() => void deletePermission(perm.code)}
                              title="Delete custom permission"
                              type="button"
                            >
                              ×
                            </button>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : null}

      {/* Recent Activity (only shown if user has audit.read) */}
      {canReadAudit && auditLogs.length > 0 ? (
        <section className="admin-card-white">
          <h2>Recent Activity</h2>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Who</th>
                  <th>What changed</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.slice(0, 10).map((log) => (
                  <tr key={log.id}>
                    <td>{new Date(log.createdAt).toLocaleString()}</td>
                    <td>{log.actorEmail}</td>
                    <td>{log.action.replace(".", " → ")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
