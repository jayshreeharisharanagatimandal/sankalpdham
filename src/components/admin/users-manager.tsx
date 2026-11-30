"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { ChevronRightIcon, PlusIcon } from "@/components/admin/icons";
import {
  ChoiceChips,
  ConfirmDialog,
  DetailRow,
  EmptyState,
  Field,
  Floating,
  ListSkeleton,
  Sheet,
  useFmt,
  useToast,
} from "@/components/admin/simple-ui";
import { useI18n } from "@/lib/i18n/client";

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
  const [loadError, setLoadError] = useState("");
  const [toast, showToast] = useToast();
  const { t } = useI18n();
  const fmt = useFmt();

  /* Add user */
  const [showCreate, setShowCreate] = useState(false);
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [roleCode, setRoleCode] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  /* One user */
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDisable, setConfirmDisable] = useState<UserRow | null>(null);

  const fetchData = useCallback(async () => {
    const [usersRes, rolesRes] = await Promise.all([fetch("/api/admin/users"), fetch("/api/admin/roles")]);
    return {
      usersJson: (await usersRes.json()) as { users?: UserRow[]; error?: string },
      rolesJson: (await rolesRes.json()) as { roles?: RoleOption[]; error?: string },
      usersOk: usersRes.ok,
      rolesOk: rolesRes.ok,
    };
  }, []);

  const load = useCallback(async () => {
    try {
      const { usersJson, rolesJson, usersOk, rolesOk } = await fetchData();
      if (!usersOk) { setLoadError(usersJson.error ?? t("couldNotLoad")); return; }
      if (!rolesOk) { setLoadError(rolesJson.error ?? t("couldNotLoad")); return; }
      setLoadError("");
      setUsers(usersJson.users ?? []);
      setRoles(rolesJson.roles ?? []);
    } catch {
      setLoadError(t("noInternet"));
    } finally {
      setLoading(false);
    }
  }, [fetchData, t]);

  useEffect(() => {
    let active = true;
    fetchData()
      .then(({ usersJson, rolesJson, usersOk, rolesOk }) => {
        if (!active) return;
        if (!usersOk) { setLoadError(usersJson.error ?? t("couldNotLoad")); return; }
        if (!rolesOk) { setLoadError(rolesJson.error ?? t("couldNotLoad")); return; }
        setUsers(usersJson.users ?? []);
        setRoles(rolesJson.roles ?? []);
      })
      .catch(() => { if (active) setLoadError(t("noInternet")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fetchData, t]);

  const assignableRoles = useMemo(
    () => roles.filter((r) => currentUserRole === "super_admin" || r.code !== "super_admin"),
    [roles, currentUserRole],
  );
  const roleOptions = assignableRoles.map((r) => ({ value: r.code, label: r.name }));
  const viewing = users.find((u) => u.id === viewingId) ?? null;

  function openCreate() {
    setEmail(""); setFullName(""); setPassword(""); setShowPassword(false);
    setRoleCode(assignableRoles.find((r) => r.code !== "super_admin")?.code ?? assignableRoles[0]?.code ?? "");
    setCreateError("");
    setShowCreate(true);
  }

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!email.trim()) { setCreateError(t("enterEmail")); return; }
    if (password.length < 6) { setCreateError(t("passwordShort")); return; }
    if (!roleCode) { setCreateError(t("chooseRole")); return; }
    setCreateError("");
    setCreating(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), fullName, password, roleCode }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) { setCreateError(json.error ?? t("couldNotAddUser")); return; }
      setShowCreate(false);
      showToast(t("addedUser", { name: fullName.trim() || email.trim() }));
      await load();
    } catch { setCreateError(t("noInternet")); }
    finally { setCreating(false); }
  }

  async function updateUser(id: string, payload: { roleCode?: string; active?: boolean }, done: string) {
    setBusyId(id);
    try {
      const res = await fetch(`/api/admin/users/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) { showToast(json.error ?? t("couldNotUpdateUser"), "error"); return; }
      showToast(done);
      await load();
    } catch { showToast(t("noInternet"), "error"); }
    finally { setBusyId(null); setConfirmDisable(null); }
  }

  const closeCreate = useCallback(() => setShowCreate(false), []);
  const closeView = useCallback(() => setViewingId(null), []);

  const viewingIsSelf = viewing?.id === currentUserId;
  const viewingProtected = viewing?.roleCode === "super_admin" && currentUserRole !== "super_admin";
  const viewingCanEdit = Boolean(viewing && canManage && !viewingIsSelf && !viewingProtected);

  return (
    <div className="s-stack">
      {canManage && (
        <button className="s-btn s-btn-primary s-btn-big s-desktop-only" onClick={openCreate} type="button">
          <PlusIcon /> {t("addUser")}
        </button>
      )}

      {loadError && <p className="s-alert s-alert-error">{loadError}</p>}

      {loading ? (
        <ListSkeleton rows={3} />
      ) : users.length === 0 ? (
        <EmptyState title={t("noUsers")} />
      ) : (
        <section className="s-stack-sm">
          <h2 className="s-section-title">{t("allUsers", { n: users.length })}</h2>
          <div className="s-list">
            {users.map((u) => (
              <button className="s-entry" key={u.id} onClick={() => setViewingId(u.id)} type="button">
                <span className={`s-entry-avatar${u.active ? "" : " s-entry-avatar-out"}`}>
                  {(u.fullName || u.email).charAt(0).toUpperCase()}
                </span>
                <span className="s-entry-text">
                  <span className="s-entry-title">
                    {u.fullName || u.email}
                    {u.id === currentUserId && <span className="s-badge">{t("you")}</span>}
                  </span>
                  <span className="s-entry-sub">
                    {u.roleName}
                    {u.fullName ? ` · ${u.email}` : ""}
                  </span>
                </span>
                <span className={`s-badge ${u.active ? "s-badge-green" : "s-badge-red"}`}>{u.active ? t("active") : t("userOffShort")}</span>
                <ChevronRightIcon size={20} />
              </button>
            ))}
          </div>
        </section>
      )}

      {canManage && (
        <Floating>
          <button aria-label={t("addUser")} className="s-fab s-fab-brand" onClick={openCreate} type="button">
            <PlusIcon size={26} /> <span>{t("addUser")}</span>
          </button>
        </Floating>
      )}

      {/* One user */}
      <Sheet onClose={closeView} open={Boolean(viewing)} title={viewing ? viewing.fullName || viewing.email : t("nav.users")}>
        {viewing && (
          <div className="s-stack">
            <div className="s-details">
              <DetailRow label={t("email")}>{viewing.email}</DetailRow>
              <DetailRow label={t("name")}>{viewing.fullName || "—"}</DetailRow>
              <DetailRow label={t("status")}>
                <span className={viewing.active ? "s-in" : "s-out"}>{viewing.active ? t("active") : t("turnedOff")}</span>
              </DetailRow>
              <DetailRow label={t("added")}>{fmt.day(viewing.createdAt)}</DetailRow>
              <DetailRow label={t("lastSignIn")}>{viewing.lastSignInAt ? fmt.day(viewing.lastSignInAt) : t("never")}</DetailRow>
            </div>

            {viewingCanEdit ? (
              <>
                <Field label={t("role")}>
                  <ChoiceChips
                    name={t("role")}
                    onChange={(v) => {
                      if (v !== viewing.roleCode && busyId !== viewing.id) {
                        void updateUser(viewing.id, { roleCode: v }, t("roleChanged", { role: roles.find((r) => r.code === v)?.name ?? v }));
                      }
                    }}
                    options={roleOptions}
                    value={viewing.roleCode ?? ""}
                  />
                </Field>
                {viewing.active ? (
                  <button
                    className="s-btn s-btn-danger-soft s-btn-block"
                    disabled={busyId === viewing.id}
                    onClick={() => setConfirmDisable(viewing)}
                    type="button"
                  >
                    {t("turnOffUser")}
                  </button>
                ) : (
                  <button
                    className="s-btn s-btn-in s-btn-block"
                    disabled={busyId === viewing.id}
                    onClick={() => void updateUser(viewing.id, { active: true }, t("userTurnedOn"))}
                    type="button"
                  >
                    {busyId === viewing.id ? t("saving") : t("turnOnUser")}
                  </button>
                )}
              </>
            ) : (
              <p className="s-hint">
                <strong>{t("role")}:</strong> {viewing.roleName}
                {viewingIsSelf ? ` — ${t("cannotChangeSelf")}` : viewingProtected ? ` — ${t("onlySuperAdmin")}` : ""}
              </p>
            )}
          </div>
        )}
      </Sheet>

      {/* Add user */}
      <Sheet
        footer={
          <button className="s-btn s-btn-primary s-btn-big s-btn-block" disabled={creating} form="user-form" type="submit">
            {creating ? t("adding") : t("addUser")}
          </button>
        }
        onClose={closeCreate}
        open={showCreate}
        title={t("addUser")}
      >
        <form className="s-stack" id="user-form" noValidate onSubmit={handleCreate}>
          <Field label={t("fullName")}>
            <input autoCapitalize="words" className="s-input" onChange={(e) => setFullName(e.target.value)} placeholder={t("fullNamePlaceholder")} value={fullName} />
          </Field>
          <Field label={t("email")}>
            <input
              autoCapitalize="none"
              className="s-input"
              inputMode="email"
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              type="email"
              value={email}
            />
          </Field>
          <Field hint={t("passwordHint")} label={t("password")}>
            <span className="s-password">
              <input
                autoComplete="new-password"
                className="s-input"
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t("passwordForPerson")}
                type={showPassword ? "text" : "password"}
                value={password}
              />
              <button className="s-password-toggle" onClick={() => setShowPassword((v) => !v)} type="button">
                {showPassword ? t("hide") : t("show")}
              </button>
            </span>
          </Field>
          <Field label={t("role")}>
            <ChoiceChips name={t("role")} onChange={setRoleCode} options={roleOptions} value={roleCode} />
          </Field>
          {createError && <p className="s-alert s-alert-error">{createError}</p>}
        </form>
      </Sheet>

      <ConfirmDialog
        busy={Boolean(confirmDisable && busyId === confirmDisable.id)}
        busyLabel={t("turningOff")}
        confirmLabel={t("yesTurnOff")}
        message={confirmDisable && (
          t("turnOffMsg", { name: confirmDisable.fullName || confirmDisable.email })
        )}
        onCancel={() => setConfirmDisable(null)}
        onConfirm={() => confirmDisable && void updateUser(confirmDisable.id, { active: false }, t("userTurnedOff"))}
        open={Boolean(confirmDisable)}
        title={t("turnOffQ")}
      />

      {toast}
    </div>
  );
}
