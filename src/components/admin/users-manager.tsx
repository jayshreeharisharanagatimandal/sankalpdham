"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";

type UserRow = {
  id: string;
  email: string;
  fullName: string;
  roleCode: string | null;
  roleName: string;
  active: boolean;
  createdAt: string;
  lastSignInAt: string | null;
};

type RoleOption = { code: string; name: string };

type UsersManagerProps = {
  currentUserId: string;
  currentUserRole: string;
  canManage: boolean;
};

export function UsersManager({ currentUserId, currentUserRole, canManage }: UsersManagerProps) {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  /* Create-user form */
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [roleCode, setRoleCode] = useState("data_entry");
  const [creating, setCreating] = useState(false);
  const [showCreate, setShowCreate] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    const [usersRes, rolesRes] = await Promise.all([
      fetch("/api/admin/users"),
      fetch("/api/admin/roles"),
    ]);
    return {
      usersJson: (await usersRes.json()) as { users?: UserRow[]; error?: string },
      rolesJson: (await rolesRes.json()) as { roles?: RoleOption[]; error?: string },
      usersOk: usersRes.ok,
      rolesOk: rolesRes.ok,
    };
  }, []);

  const load = useCallback(async () => {
    setError("");
    try {
      const { usersJson, rolesJson, usersOk, rolesOk } = await fetchData();
      if (!usersOk) { setError(usersJson.error ?? "Failed to load users."); return; }
      if (!rolesOk) { setError(rolesJson.error ?? "Failed to load roles."); return; }
      setUsers(usersJson.users ?? []);
      setRoles(rolesJson.roles ?? []);
    } catch {
      setError("Network error while loading users.");
    } finally {
      setLoading(false);
    }
  }, [fetchData]);

  useEffect(() => {
    let active = true;
    fetchData()
      .then(({ usersJson, rolesJson, usersOk, rolesOk }) => {
        if (!active) return;
        if (!usersOk) { setError(usersJson.error ?? "Failed to load users."); return; }
        if (!rolesOk) { setError(rolesJson.error ?? "Failed to load roles."); return; }
        setUsers(usersJson.users ?? []);
        setRoles(rolesJson.roles ?? []);
      })
      .catch(() => { if (active) setError("Network error."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fetchData]);

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(""); setMessage(""); setCreating(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, fullName, password, roleCode }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) { setError(json.error ?? "Could not create user."); return; }
      setEmail(""); setFullName(""); setPassword(""); setShowCreate(false);
      setMessage("User created successfully.");
      await load();
    } catch { setError("Network error."); }
    finally { setCreating(false); }
  }

  async function updateUser(id: string, payload: { roleCode?: string; active?: boolean }) {
    setError(""); setMessage(""); setBusyId(id);
    try {
      const res = await fetch(`/api/admin/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) { setError(json.error ?? "Could not update user."); return; }
      setMessage("User updated.");
      await load();
    } catch { setError("Network error."); }
    finally { setBusyId(null); }
  }

  const assignableRoles = roles.filter(
    (r) => currentUserRole === "super_admin" || r.code !== "super_admin",
  );

  return (
    <div className="admin-stack">
      {error && <p className="admin-banner admin-banner-error">{error}</p>}
      {message && <p className="admin-banner admin-banner-ok">{message}</p>}

      {/* Create user */}
      {canManage && (
        <div>
          {!showCreate ? (
            <button className="admin-btn-primary" onClick={() => setShowCreate(true)} type="button">
              Add user
            </button>
          ) : (
            <div className="admin-drawer">
              <div className="admin-drawer-header">
                <div>
                  <h2 className="admin-drawer-title">Add a new user</h2>
                  <p className="admin-drawer-desc">Fill in the details and pick a role for this user.</p>
                </div>
                <button className="admin-btn-secondary" onClick={() => setShowCreate(false)} type="button">
                  Cancel
                </button>
              </div>
              <div className="admin-drawer-body">
                <form onSubmit={handleCreate}>
                  <div className="admin-form-grid" style={{ marginBottom: 16 }}>
                    <div className="admin-form-field">
                      <label>Email address</label>
                      <input
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="user@example.com"
                        required type="email" value={email}
                      />
                    </div>
                    <div className="admin-form-field">
                      <label>Full name</label>
                      <input
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Ravi Sharma"
                        type="text" value={fullName}
                      />
                    </div>
                    <div className="admin-form-field">
                      <label>Password</label>
                      <input
                        minLength={6}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Min. 6 characters"
                        required type="password" value={password}
                      />
                    </div>
                    <div className="admin-form-field">
                      <label>Role</label>
                      <select onChange={(e) => setRoleCode(e.target.value)} value={roleCode}>
                        {assignableRoles.map((r) => (
                          <option key={r.code} value={r.code}>{r.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <button className="admin-btn-primary" disabled={creating} type="submit">
                    {creating ? "Creating…" : "Create user"}
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Users table */}
      <div className="admin-card" style={{ padding: 0 }}>
        <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--border)" }}>
          <h2 className="admin-card-title">All users{!loading ? ` (${users.length})` : ""}</h2>
        </div>
        {loading ? (
          <p className="admin-muted" style={{ padding: 20 }}>Loading users…</p>
        ) : (
          <div className="admin-table-wrap" style={{ borderRadius: 0, border: "none" }}>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Status</th>
                  {canManage && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isSelf = u.id === currentUserId;
                  const isProtected = u.roleCode === "super_admin" && currentUserRole !== "super_admin";
                  const canEdit = canManage && !isSelf && !isProtected;

                  return (
                    <tr key={u.id}>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <span>{u.email}</span>
                          {isSelf && <span className="badge badge-neutral">You</span>}
                        </div>
                      </td>
                      <td style={{ color: u.fullName ? "var(--text)" : "var(--text-muted)" }}>
                        {u.fullName || "—"}
                      </td>
                      <td>
                        {canEdit ? (
                          <select
                            className="admin-select"
                            disabled={busyId === u.id}
                            onChange={(e) => void updateUser(u.id, { roleCode: e.target.value })}
                            style={{ height: 32, fontSize: 12, minWidth: 120 }}
                            value={u.roleCode ?? ""}
                          >
                            {!u.roleCode && <option value="">Unassigned</option>}
                            {assignableRoles.map((r) => (
                              <option key={r.code} value={r.code}>{r.name}</option>
                            ))}
                          </select>
                        ) : (
                          <span>{u.roleName}</span>
                        )}
                      </td>
                      <td>
                        <span className={`badge ${u.active ? "badge-green" : "badge-red"}`}>
                          {u.active ? "Active" : "Disabled"}
                        </span>
                      </td>
                      {canManage && (
                        <td>
                          {canEdit ? (
                            <button
                              className={u.active ? "admin-btn-secondary" : "admin-btn-primary"}
                              disabled={busyId === u.id}
                              onClick={() => void updateUser(u.id, { active: !u.active })}
                              style={{ height: 32, fontSize: 12 }}
                              type="button"
                            >
                              {u.active ? "Disable" : "Enable"}
                            </button>
                          ) : (
                            <span style={{ color: "var(--text-xmuted)", fontSize: 12 }}>—</span>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
