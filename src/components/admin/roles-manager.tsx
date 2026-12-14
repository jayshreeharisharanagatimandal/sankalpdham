"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { PlusIcon, ShieldIcon, TrashIcon } from "@/components/admin/icons";
import {
  ChoiceChips,
  ConfirmDialog,
  Field,
  ListSkeleton,
  Sheet,
  Skeleton,
  useToast,
} from "@/components/admin/simple-ui";
import { useI18n } from "@/lib/i18n/client";
import { LoadingAction } from "@/components/admin/loader";

type RoleItem = {
  code: string;
  name: string;
  description: string;
  permissions: string[];
  userCount: number;
};
type PermissionItem = { code: string; description: string };
type AuditItem = {
  id: string; action: string; actorName: string;
  targetName: string | null; details: Record<string, unknown>; createdAt: string;
};

const PROTECTED_SUPER = new Set(["dashboard.view", "users.read", "users.manage", "roles.manage", "donations.view_all", "expenses.view_all"]);
const CORE_PERMISSIONS = new Set([
  "dashboard.view", "users.read", "users.manage", "roles.manage",
  "audit.read", "settings.manage", "data_entry.view", "data_entry.write",
]);

const MODULE_ORDER = ["dashboard", "donations", "expenses", "analytics", "users", "roles", "audit", "settings", "data_entry"];

type TMaybe = (k: string) => string | null;

function moduleLabel(key: string, tMaybe: TMaybe) {
  return tMaybe(`module.${key}`) ?? key.split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

function permLabel(p: PermissionItem, tMaybe: TMaybe) {
  const known = tMaybe(`perm.${p.code}`);
  if (known) return known;
  const action = p.code.split(".")[1] ?? p.code;
  return action.split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
}

function toSlug(s: string) {
  return s.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 30);
}

function groupByModule(perms: PermissionItem[]) {
  const map = new Map<string, PermissionItem[]>();
  for (const p of perms) {
    const mod = p.code.includes(".") ? p.code.split(".")[0]! : "general";
    (map.get(mod) ?? (map.set(mod, []), map.get(mod)!)).push(p);
  }
  const rank = (m: string) => (MODULE_ORDER.includes(m) ? MODULE_ORDER.indexOf(m) : 99);
  return [...map.entries()].sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b));
}

function sameSet(a: string[], b: string[]) {
  return a.length === b.length && a.every((x) => b.includes(x));
}

function isBuiltIn(code: string, tMaybe: TMaybe) {
  return CORE_PERMISSIONS.has(code) || Boolean(tMaybe(`perm.${code}`));
}

function Toggle({ checked, disabled, onChange, label }: { checked: boolean; disabled?: boolean; onChange: () => void; label: string }) {
  return (
    <button
      aria-checked={checked}
      aria-label={label}
      className={`s-switch${checked ? " on" : ""}`}
      disabled={disabled}
      onClick={onChange}
      role="switch"
      type="button"
    >
      <span className="s-switch-knob" />
    </button>
  );
}

export function RolesManager({ canReadAudit }: { canReadAudit: boolean }) {
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [savedRoles, setSavedRoles] = useState<RoleItem[]>([]);
  const [permissions, setPermissions] = useState<PermissionItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditItem[]>([]);
  const [selectedCode, setSelectedCode] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [savingCode, setSavingCode] = useState<string | null>(null);
  const [loadError, setLoadError] = useState("");
  const [toast, showToast] = useToast();
  const { t, tMaybe, locale, lang } = useI18n();
  const [panel, setPanel] = useState<"none" | "role" | "perm">("none");
  const [confirm, setConfirm] = useState<{ kind: "role"; role: RoleItem } | { kind: "perm"; perm: PermissionItem } | null>(null);
  const [deleting, setDeleting] = useState(false);

  /* Create role */
  const [roleName, setRoleName] = useState("");
  const [roleDesc, setRoleDesc] = useState("");
  const [rolePerms, setRolePerms] = useState<string[]>(["dashboard.view"]);
  const [creatingRole, setCreatingRole] = useState(false);
  const [roleFormError, setRoleFormError] = useState("");

  /* Create permission */
  const [permSection, setPermSection] = useState("Donations");
  const [customSection, setCustomSection] = useState("");
  const [permAction, setPermAction] = useState("");
  const [permDesc, setPermDesc] = useState("");
  const [creatingPerm, setCreatingPerm] = useState(false);
  const [permFormError, setPermFormError] = useState("");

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

  const apply = useCallback((rolesJson: { roles?: RoleItem[]; permissions?: PermissionItem[] }, auditJson: { logs?: AuditItem[] }) => {
    const nextRoles = rolesJson.roles ?? [];
    setRoles(nextRoles);
    setSavedRoles(nextRoles);
    setPermissions(rolesJson.permissions ?? []);
    setAuditLogs(auditJson.logs ?? []);
    setSelectedCode((prev) => (nextRoles.some((r) => r.code === prev) ? prev : (nextRoles[0]?.code ?? "")));
  }, []);

  const reload = useCallback(async () => {
    try {
      const { rolesRes, rolesJson, auditJson } = await fetchAll();
      if (!rolesRes.ok) { setLoadError(rolesJson.error ?? t("couldNotLoad")); return; }
      setLoadError("");
      apply(rolesJson, auditJson);
    } catch { setLoadError(t("noInternet")); }
    finally { setLoading(false); }
  }, [fetchAll, apply, t]);

  useEffect(() => {
    let active = true;
    fetchAll()
      .then(({ rolesRes, rolesJson, auditJson }) => {
        if (!active) return;
        if (!rolesRes.ok) { setLoadError(rolesJson.error ?? t("couldNotLoad")); return; }
        apply(rolesJson, auditJson);
      })
      .catch(() => { if (active) setLoadError(t("noInternet")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [fetchAll, apply, t]);

  const grouped = useMemo(() => groupByModule(permissions), [permissions]);
  const selectedRole = useMemo(() => roles.find((r) => r.code === selectedCode) ?? roles[0] ?? null, [roles, selectedCode]);
  const savedSelected = savedRoles.find((r) => r.code === selectedRole?.code);
  const dirty = Boolean(selectedRole && savedSelected && !sameSet(selectedRole.permissions, savedSelected.permissions));

  function togglePerm(roleCode: string, permCode: string) {
    if (roleCode === "super_admin" && PROTECTED_SUPER.has(permCode)) return;
    setRoles((prev) => prev.map((r) => r.code !== roleCode ? r : {
      ...r,
      permissions: r.permissions.includes(permCode)
        ? r.permissions.filter((p) => p !== permCode)
        : [...r.permissions, permCode],
    }));
  }

  function undoChanges() {
    if (!savedSelected) return;
    setRoles((prev) => prev.map((r) => (r.code === savedSelected.code ? savedSelected : r)));
  }

  async function saveRole(role: RoleItem) {
    setSavingCode(role.code);
    try {
      const res = await fetch(`/api/admin/roles/${role.code}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ permissions: role.permissions }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) { showToast(json.error ?? t("couldNotSave"), "error"); return; }
      showToast(t("savedRole", { name: role.name }));
      await reload();
    } catch { showToast(t("noInternet"), "error"); }
    finally { setSavingCode(null); }
  }

  async function confirmDelete() {
    if (!confirm) return;
    setDeleting(true);
    try {
      const url = confirm.kind === "role"
        ? `/api/admin/roles/${confirm.role.code}`
        : `/api/admin/permissions/${encodeURIComponent(confirm.perm.code)}`;
      const res = await fetch(url, { method: "DELETE" });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) { showToast(json.error ?? t("couldNotDelete"), "error"); return; }
      showToast(confirm.kind === "role" ? t("deletedRole", { name: confirm.role.name }) : t("permissionDeleted"));
      setConfirm(null);
      await reload();
    } catch { showToast(t("noInternet"), "error"); }
    finally { setDeleting(false); }
  }

  async function handleCreateRole(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = toSlug(roleName);
    if (code.length < 2 || !/^[a-z]/.test(code)) {
      setRoleFormError(t("roleNameError"));
      return;
    }
    setRoleFormError("");
    setCreatingRole(true);
    try {
      const res = await fetch("/api/admin/roles", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: roleName.trim(), code, description: roleDesc.trim(), permissions: rolePerms }),
      });
      const json = (await res.json()) as { error?: string; code?: string };
      if (!res.ok) { setRoleFormError(json.error ?? t("couldNotSave")); return; }
      showToast(t("roleCreated", { name: roleName.trim() }));
      setRoleName(""); setRoleDesc(""); setRolePerms(["dashboard.view"]); setPanel("none");
      await reload();
      if (json.code) setSelectedCode(json.code);
    } catch { setRoleFormError(t("noInternet")); }
    finally { setCreatingRole(false); }
  }

  async function handleCreatePerm(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const activeSection = permSection === "__custom__" ? customSection : permSection;
    const sSlug = toSlug(activeSection), aSlug = toSlug(permAction);
    if (sSlug.length < 2 || aSlug.length < 2) {
      setPermFormError(t("permError"));
      return;
    }
    const code = `${sSlug}.${aSlug}`;
    const desc = permDesc.trim() || `Allow ${permAction.trim()} in ${activeSection.trim()}`;
    setPermFormError("");
    setCreatingPerm(true);
    try {
      const res = await fetch("/api/admin/permissions", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, description: desc }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) { setPermFormError(json.error ?? t("couldNotSave")); return; }
      showToast(t("permissionCreated", { code }));
      setPermAction(""); setPermDesc(""); setCustomSection(""); setPanel("none");
      await reload();
    } catch { setPermFormError(t("noInternet")); }
    finally { setCreatingPerm(false); }
  }

  const closePanel = useCallback(() => setPanel("none"), []);

  if (loading) {
    return (
      <div className="s-stack" aria-busy="true">
        <div className="s-row"><Skeleton height={50} width={150} /><Skeleton height={50} width={170} /></div>
        <div className="s-row">{[0, 1, 2].map((i) => <Skeleton height={64} key={i} width={140} />)}</div>
        <ListSkeleton groups={2} rows={3} />
      </div>
    );
  }

  const isSuper = selectedRole?.code === "super_admin";

  return (
    <div className="s-stack">
      {loadError && <p className="s-alert s-alert-error">{loadError}</p>}

      <div className="s-row s-wrap">
        <button className="s-btn s-btn-primary" onClick={() => { setRoleFormError(""); setPanel("role"); }} type="button">
          <PlusIcon size={20} /> {t("newRole")}
        </button>
        <button className="s-btn s-btn-ghost" onClick={() => { setPermFormError(""); setPanel("perm"); }} type="button">
          <PlusIcon size={20} /> {t("newPermission")}
        </button>
      </div>

      {/* Pick a role */}
      <section className="s-stack-sm">
        <h2 className="s-section-title">{t("chooseARole")}</h2>
        <div className="s-role-picker" role="tablist">
          {roles.map((r) => (
            <button
              aria-selected={r.code === selectedRole?.code}
              className={`s-role-card${r.code === selectedRole?.code ? " active" : ""}`}
              key={r.code}
              onClick={() => setSelectedCode(r.code)}
              role="tab"
              type="button"
            >
              <span className="s-role-card-icon"><ShieldIcon size={20} /></span>
              <span className="s-role-card-text">
                <strong>{r.name}</strong>
                <small>{r.userCount === 1 ? t("personCount") : t("peopleCount", { n: r.userCount })} · {r.code === "super_admin" ? t("allPermissions") : t("permissionsCount", { n: r.permissions.length })}</small>
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* What the selected role can do */}
      {selectedRole && (
        <section className="s-card s-stack">
          <div className="s-role-head">
            <div>
              <h2 className="s-role-title">
                {selectedRole.name}
                {isSuper && <span className="s-badge">{t("locked")}</span>}
              </h2>
              <p className="s-muted">
                {isSuper ? t("superAdminNote") : selectedRole.description || t("roleHint")}
              </p>
            </div>
            {!isSuper && (
              <button
                className="s-btn s-btn-danger-soft"
                disabled={savingCode === selectedRole.code || selectedRole.userCount > 0}
                onClick={() => setConfirm({ kind: "role", role: selectedRole })}
                title={t("deleteRole")}
                type="button"
              >
                <TrashIcon size={18} /> {t("deleteRole")}
              </button>
            )}
          </div>
          {!isSuper && selectedRole.userCount > 0 && (
            <p className="s-hint">{t("moveUsersFirst", { n: selectedRole.userCount })}</p>
          )}

          {grouped.map(([mod, perms]) => (
            <div className="s-perm-group" key={mod}>
              <h3 className="s-group-title">{moduleLabel(mod, tMaybe)}</h3>
              <div className="s-list">
                {perms.map((perm) => {
                  const checked = isSuper || selectedRole.permissions.includes(perm.code);
                  const isCustom = !isBuiltIn(perm.code, tMaybe);
                  return (
                    <div className="s-perm-row" key={perm.code}>
                      <span className="s-perm-text">
                        <span className="s-perm-name">{permLabel(perm, tMaybe)}</span>
                        {(lang === "en" || !tMaybe(`perm.${perm.code}`)) && <span className="s-perm-desc">{perm.description}</span>}
                      </span>
                      {isCustom && !isSuper && (
                        <button
                          aria-label={`Delete permission ${perm.code}`}
                          className="s-icon-btn s-icon-btn-danger"
                          onClick={() => setConfirm({ kind: "perm", perm })}
                          type="button"
                        >
                          <TrashIcon size={18} />
                        </button>
                      )}
                      <Toggle
                        checked={checked}
                        disabled={isSuper}
                        label={permLabel(perm, tMaybe)}
                        onChange={() => togglePerm(selectedRole.code, perm.code)}
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Save bar appears only when something changed */}
      {selectedRole && dirty && !isSuper && (
        <div className="s-savebar" role="region" aria-label="Unsaved changes">
          <span className="s-grow">{t("youChanged", { name: selectedRole.name })}</span>
          <button className="s-btn s-btn-ghost" onClick={undoChanges} type="button">{t("undo")}</button>
          <button
            className="s-btn s-btn-primary"
            disabled={savingCode === selectedRole.code}
            onClick={() => void saveRole(selectedRole)}
            type="button"
          >
            <LoadingAction loading={savingCode === selectedRole.code}>{savingCode === selectedRole.code ? t("saving") : t("save")}</LoadingAction>
          </button>
        </div>
      )}

      {/* Activity log */}
      {canReadAudit && auditLogs.length > 0 && (
        <section className="s-stack-sm">
          <h2 className="s-section-title">{t("recentActivity")}</h2>
          <div className="s-list">
            {auditLogs.slice(0, 10).map((log) => (
              <div className="s-activity" key={log.id}>
                <span className="s-activity-text">
                  <strong>{log.actorName}</strong> {tMaybe(`act.${log.action}`) ?? log.action.replace(/\./g, " ")}
                  {log.targetName && <> · {log.targetName}</>}
                </span>
                <span className="s-activity-time">
                  {new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(log.createdAt))}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* New role */}
      <Sheet
        footer={
          <button className="s-btn s-btn-primary s-btn-big s-btn-block" disabled={creatingRole} form="role-form" type="submit">
            <LoadingAction loading={creatingRole}>{creatingRole ? t("creating") : t("createRole")}</LoadingAction>
          </button>
        }
        onClose={closePanel}
        open={panel === "role"}
        title={t("newRole")}
      >
        <form className="s-stack" id="role-form" noValidate onSubmit={handleCreateRole}>
          <Field label={t("roleName")}>
            <input className="s-input" onChange={(e) => setRoleName(e.target.value)} placeholder={t("roleNamePlaceholder")} value={roleName} />
            {roleName && <span className="s-hint">{t("systemId")}: <code>{toSlug(roleName)}</code></span>}
          </Field>
          <Field hint={t("optional")} label={t("roleFor")}>
            <input className="s-input" onChange={(e) => setRoleDesc(e.target.value)} placeholder={t("roleForPlaceholder")} value={roleDesc} />
          </Field>
          <span className="s-label">{t("whatCanTheyDo")}</span>
          {grouped.map(([mod, perms]) => (
            <div className="s-perm-group" key={mod}>
              <h3 className="s-group-title">{moduleLabel(mod, tMaybe)}</h3>
              <div className="s-list">
                {perms.map((perm) => (
                  <div className="s-perm-row" key={perm.code}>
                    <span className="s-perm-text">
                      <span className="s-perm-name">{permLabel(perm, tMaybe)}</span>
                    </span>
                    <Toggle
                      checked={rolePerms.includes(perm.code)}
                      label={permLabel(perm, tMaybe)}
                      onChange={() => setRolePerms((prev) => prev.includes(perm.code) ? prev.filter((p) => p !== perm.code) : [...prev, perm.code])}
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
          {roleFormError && <p className="s-alert s-alert-error">{roleFormError}</p>}
        </form>
      </Sheet>

      {/* New permission */}
      <Sheet
        footer={
          <button className="s-btn s-btn-primary s-btn-big s-btn-block" disabled={creatingPerm} form="perm-form" type="submit">
            <LoadingAction loading={creatingPerm}>{creatingPerm ? t("creating") : t("createPermission")}</LoadingAction>
          </button>
        }
        onClose={closePanel}
        open={panel === "perm"}
        title={t("newPermission")}
      >
        <form className="s-stack" id="perm-form" noValidate onSubmit={handleCreatePerm}>
          <p className="s-muted">{t("permNote")}</p>
          <Field label={t("whichPart")}>
            <ChoiceChips
              name={t("whichPart")}
              onChange={setPermSection}
              options={[
                ...["Donations", "Expenses", "Reports", "Users", "Settings", "Data Entry"].map((s) => ({ value: s, label: s })),
                { value: "__custom__", label: t("other") },
              ]}
              value={permSection}
            />
            {permSection === "__custom__" && (
              <input className="s-input" onChange={(e) => setCustomSection(e.target.value)} placeholder="e.g. Inventory" value={customSection} />
            )}
          </Field>
          <Field label={t("whatAction")}>
            <input className="s-input" onChange={(e) => setPermAction(e.target.value)} placeholder={t("actionPlaceholder")} value={permAction} />
          </Field>
          <Field hint={t("optional")} label={t("description")}>
            <input className="s-input" onChange={(e) => setPermDesc(e.target.value)} placeholder={t("descriptionPlaceholder")} value={permDesc} />
          </Field>
          {permAction && (
            <span className="s-hint">
              {t("code")}: <code>{`${toSlug(permSection === "__custom__" ? customSection : permSection)}.${toSlug(permAction)}`}</code>
            </span>
          )}
          {permFormError && <p className="s-alert s-alert-error">{permFormError}</p>}
        </form>
      </Sheet>

      <ConfirmDialog
        busy={deleting}
        confirmLabel={t("yesDelete")}
        message={confirm?.kind === "role"
          ? t("deleteRoleMsg", { name: confirm.role.name })
          : confirm?.kind === "perm"
            ? t("deletePermMsg", { name: permLabel(confirm.perm, tMaybe) })
            : null}
        onCancel={() => setConfirm(null)}
        onConfirm={() => void confirmDelete()}
        open={Boolean(confirm)}
        title={confirm?.kind === "role" ? t("deleteRoleQ") : t("deletePermQ")}
      />

      {toast}
    </div>
  );
}
