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

type RoleOption = {
  code: string;
  name: string;
};

type UsersManagerProps = {
  currentUserId: string;
  currentUserRole: string;
  canManage: boolean;
};

export function UsersManager({
  currentUserId,
  currentUserRole,
  canManage,
}: UsersManagerProps) {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [roleCode, setRoleCode] = useState("data_entry");
  const [creating, setCreating] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchUsersAndRoles = useCallback(async () => {
    const [usersRes, rolesRes] = await Promise.all([
      fetch("/api/admin/users"),
      fetch("/api/admin/roles"),
    ]);
    const usersJson = (await usersRes.json()) as {
      users?: UserRow[];
      error?: string;
    };
    const rolesJson = (await rolesRes.json()) as {
      roles?: RoleOption[];
      error?: string;
    };
    return { usersRes, rolesRes, usersJson, rolesJson };
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const { usersRes, rolesRes, usersJson, rolesJson } =
        await fetchUsersAndRoles();

      if (!usersRes.ok) {
        setError(usersJson.error ?? "Failed to load users.");
        return;
      }
      if (!rolesRes.ok) {
        setError(rolesJson.error ?? "Failed to load roles.");
        return;
      }

      setUsers(usersJson.users ?? []);
      setRoles(rolesJson.roles ?? []);
    } catch {
      setError("Network error while loading users.");
    } finally {
      setLoading(false);
    }
  }, [fetchUsersAndRoles]);

  useEffect(() => {
    let active = true;
    fetchUsersAndRoles()
      .then(({ usersRes, rolesRes, usersJson, rolesJson }) => {
        if (!active) return;
        if (!usersRes.ok) {
          setError(usersJson.error ?? "Failed to load users.");
          return;
        }
        if (!rolesRes.ok) {
          setError(rolesJson.error ?? "Failed to load roles.");
          return;
        }
        setUsers(usersJson.users ?? []);
        setRoles(rolesJson.roles ?? []);
      })
      .catch(() => {
        if (active) setError("Network error while loading users.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchUsersAndRoles]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setCreating(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, fullName, password, roleCode }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Could not create user.");
        return;
      }
      setEmail("");
      setFullName("");
      setPassword("");
      setMessage("User created and role assigned.");
      await load();
    } catch {
      setError("Network error while creating user.");
    } finally {
      setCreating(false);
    }
  }

  async function updateUser(
    id: string,
    payload: { roleCode?: string; active?: boolean },
  ) {
    setError("");
    setMessage("");
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(json.error ?? "Could not update user.");
        return;
      }
      setMessage("User updated.");
      await load();
    } catch {
      setError("Network error while updating user.");
    } finally {
      setBusyId(null);
    }
  }

  const assignableRoles = roles.filter(
    (r) => currentUserRole === "super_admin" || r.code !== "super_admin",
  );

  return (
    <div className="admin-rbac-stack">
      {error ? (
        <p className="admin-banner-error" role="alert">
          {error}
        </p>
      ) : null}
      {message ? <p className="admin-banner-ok">{message}</p> : null}

      {canManage ? (
        <section className="admin-card-white">
          <h2>Create user</h2>
          <p className="admin-muted">
            Add a user and assign their role for the admin panel.
          </p>
          <form className="admin-inline-form" onSubmit={handleCreate}>
            <input
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              required
              type="email"
              value={email}
            />
            <input
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Full name"
              type="text"
              value={fullName}
            />
            <input
              minLength={6}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 6 chars)"
              required
              type="password"
              value={password}
            />
            <select
              onChange={(e) => setRoleCode(e.target.value)}
              value={roleCode}
            >
              {assignableRoles.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.name}
                </option>
              ))}
            </select>
            <button disabled={creating} type="submit">
              {creating ? "Creating..." : "Create user"}
            </button>
          </form>
        </section>
      ) : null}

      <section className="admin-card-white">
        <h2>Users ({users.length})</h2>
        {loading ? (
          <p className="admin-muted">Loading users...</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Status</th>
                  {canManage ? <th>Actions</th> : null}
                </tr>
              </thead>
              <tbody>
                {users.map((u) => {
                  const isSelf = u.id === currentUserId;
                  const isProtectedSuper =
                    u.roleCode === "super_admin" &&
                    currentUserRole !== "super_admin";
                  const canEditRow = canManage && !isSelf && !isProtectedSuper;

                  return (
                    <tr key={u.id}>
                      <td>
                        {u.email}
                        {isSelf ? (
                          <span className="admin-pill">You</span>
                        ) : null}
                      </td>
                      <td>{u.fullName || "—"}</td>
                      <td>
                        {canEditRow ? (
                          <select
                            disabled={busyId === u.id}
                            onChange={(e) =>
                              void updateUser(u.id, { roleCode: e.target.value })
                            }
                            value={u.roleCode ?? ""}
                          >
                            {!u.roleCode ? (
                              <option value="">Unassigned</option>
                            ) : null}
                            {assignableRoles.map((r) => (
                              <option key={r.code} value={r.code}>
                                {r.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          u.roleName
                        )}
                      </td>
                      <td>
                        <span
                          className={
                            u.active ? "admin-status-active" : "admin-status-off"
                          }
                        >
                          {u.active ? "Active" : "Disabled"}
                        </span>
                      </td>
                      {canManage ? (
                        <td>
                          {canEditRow ? (
                            <button
                              className="admin-btn-secondary"
                              disabled={busyId === u.id}
                              onClick={() =>
                                void updateUser(u.id, { active: !u.active })
                              }
                              type="button"
                            >
                              {u.active ? "Disable" : "Enable"}
                            </button>
                          ) : (
                            <span className="admin-muted">—</span>
                          )}
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
