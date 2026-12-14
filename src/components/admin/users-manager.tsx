"use client";

import { useCallback, useMemo, useState, type FormEvent } from "react";
import { ChevronRightIcon, PlusIcon } from "@/components/admin/icons";
import { LoadingAction } from "@/components/admin/loader";
import {
  ChoiceChips,
  ConfirmDialog,
  DetailRow,
  EmptyState,
  Field,
  Floating,
  ListSkeleton,
  focusFirstError,
  Sheet,
  useFmt,
  useToast,
} from "@/components/admin/simple-ui";
import { normalizeMobile } from "@/lib/auth/mobile";
import { useI18n } from "@/lib/i18n/client";
import { useCachedJson } from "@/lib/use-cached-json";

type UserRow = {
  id: string;
  email?: string;
  mobile: string;
  username: string;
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
  const usersQ = useCachedJson<{ users?: UserRow[] }>("/api/admin/users");
  const rolesQ = useCachedJson<{ roles?: RoleOption[] }>("/api/admin/roles");
  const users = useMemo(() => usersQ.data?.users ?? [], [usersQ.data]);
  const roles = useMemo(() => rolesQ.data?.roles ?? [], [rolesQ.data]);
  const loading = usersQ.loading || rolesQ.loading;
  const loadErrorRaw = usersQ.error || rolesQ.error;
  const [toast, showToast] = useToast();
  const { t } = useI18n();
  const fmt = useFmt();

  /* Add user */
  const [showCreate, setShowCreate] = useState(false);
  const [mobile, setMobile] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [roleCode, setRoleCode] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [userErrors, setUserErrors] = useState<{ mobile?: string; password?: string; username?: string; email?: string; role?: string }>({});

  /* One user */
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDisable, setConfirmDisable] = useState<UserRow | null>(null);

  const load = useCallback(async () => {
    await Promise.all([usersQ.reload(), rolesQ.reload()]);
  }, [usersQ, rolesQ]);

  const assignableRoles = useMemo(
    () => roles.filter((r) => currentUserRole === "super_admin" || r.code !== "super_admin"),
    [roles, currentUserRole],
  );
  const roleOptions = assignableRoles.map((r) => ({ value: r.code, label: r.name }));
  const viewing = users.find((u) => u.id === viewingId) ?? null;

  function openCreate() {
    setMobile(""); setUsername(""); setEmail(""); setPassword(""); setShowPassword(false); setUserErrors({});
    setRoleCode(assignableRoles.find((r) => r.code !== "super_admin")?.code ?? assignableRoles[0]?.code ?? "");
    setCreateError("");
    setShowCreate(true);
  }

  async function handleCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const cleanMobile = normalizeMobile(mobile);
    const found = {
      username: !username.trim() ? t("usernameRequired") : username.trim().length > 120 ? t("textTooLong", { n: 120 }) : undefined,
      email: email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? t("emailInvalid") : undefined,
      mobile: !mobile.trim() ? t("enterMobile") : cleanMobile ? undefined : t("mobileInvalid"),
      password: password.length < 6 ? t("passwordTooShort") : undefined,
      role: roleCode ? undefined : t("chooseRole"),
    };
    setUserErrors(found);
    if (found.username || found.email || found.mobile || found.password || found.role) {
      const form = e.currentTarget;
      requestAnimationFrame(() => focusFirstError(form));
      return;
    }
    setCreateError("");
    setCreating(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mobile: mobile.trim(), username: username.trim(), email: email.trim(), password, roleCode }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) { setCreateError(json.error ?? t("couldNotAddUser")); return; }
      setShowCreate(false);
      showToast(t("addedUser", { name: username.trim() || cleanMobile || mobile.trim() }));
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

      {loadErrorRaw && <p className="s-alert s-alert-error">{loadErrorRaw === "!" ? t("noInternet") : loadErrorRaw}</p>}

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
                  {(u.username || u.mobile).charAt(0).toUpperCase()}
                </span>
                <span className="s-entry-text">
                  <span className="s-entry-title">
                    {u.username || u.mobile}
                    {u.id === currentUserId && <span className="s-badge">{t("you")}</span>}
                  </span>
                  <span className="s-entry-sub">
                    {u.roleName}
                    {u.username ? ` · ${u.mobile}` : ""}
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
      <Sheet onClose={closeView} open={Boolean(viewing)} title={viewing ? viewing.username || viewing.mobile : t("nav.users")}>
        {viewing && (
          <div className="s-stack">
            <div className="s-details">
              <DetailRow label={t("mobile")}>{viewing.mobile}</DetailRow>
              <DetailRow label={t("username")}>{viewing.username || "—"}</DetailRow>
              {viewing.email ? <DetailRow label={t("email")}>{viewing.email}</DetailRow> : null}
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
                    <LoadingAction loading={busyId === viewing.id}>{busyId === viewing.id ? t("saving") : t("turnOnUser")}</LoadingAction>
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
            <LoadingAction loading={creating}>{creating ? t("adding") : t("addUser")}</LoadingAction>
          </button>
        }
        onClose={closeCreate}
        open={showCreate}
        title={t("addUser")}
      >
        <form className="s-stack" id="user-form" noValidate onSubmit={handleCreate}>
          <Field error={userErrors.username} label={t("username")}>
            <input autoCapitalize="none" autoComplete="username" className="s-input" maxLength={120} onChange={(e) => { setUsername(e.target.value); setUserErrors((u) => ({ ...u, username: undefined })); }} placeholder={t("usernamePlaceholder")} value={username} />
          </Field>
          <Field error={userErrors.mobile} label={t("mobile")}>
            <input
              autoComplete="tel"
              className="s-input"
              inputMode="tel"
              onChange={(e) => { setMobile(e.target.value); setUserErrors((u) => ({ ...u, mobile: undefined })); }}
              placeholder={t("mobilePlaceholder")}
              type="tel"
              value={mobile}
            />
          </Field>
          <Field error={userErrors.password} hint={t("passwordHint")} label={t("password")}>
            <span className="s-password">
              <input
                autoComplete="new-password"
                className="s-input"
                onChange={(e) => { setPassword(e.target.value); setUserErrors((u) => ({ ...u, password: undefined })); }}
                placeholder={t("passwordForPerson")}
                type={showPassword ? "text" : "password"}
                value={password}
              />
              <button className="s-password-toggle" onClick={() => setShowPassword((v) => !v)} type="button">
                {showPassword ? t("hide") : t("show")}
              </button>
            </span>
          </Field>
          <Field error={userErrors.email} label={t("emailOptional")}>
            <input autoComplete="email" className="s-input" inputMode="email" maxLength={254} onChange={(e) => { setEmail(e.target.value); setUserErrors((u) => ({ ...u, email: undefined })); }} placeholder={t("emailPlaceholder")} type="email" value={email} />
          </Field>
          <Field error={userErrors.role} label={t("role")}>
            <ChoiceChips name={t("role")} onChange={(v) => { setRoleCode(v); setUserErrors((u) => ({ ...u, role: undefined })); }} options={roleOptions} value={roleCode} />
          </Field>
          {createError && <p className="s-form-error" role="alert">{createError}</p>}
        </form>
      </Sheet>

      <ConfirmDialog
        busy={Boolean(confirmDisable && busyId === confirmDisable.id)}
        busyLabel={t("turningOff")}
        confirmLabel={t("yesTurnOff")}
        message={confirmDisable && (
          t("turnOffMsg", { name: confirmDisable.username || confirmDisable.mobile })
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
