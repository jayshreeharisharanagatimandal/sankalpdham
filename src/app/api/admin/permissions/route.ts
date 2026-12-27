import { NextResponse } from "next/server";
import { cleanText, forbidden, invalidBody, jsonError, readJson } from "@/lib/api";
import { getSuperAdminSession } from "@/lib/auth/admin";
import { createDatabaseClient, recordAuditLog } from "@/lib/mongodb";

const PERMISSION_CODE_RE = /^[a-z][a-z0-9_]{1,30}\.[a-z][a-z0-9_]{1,30}$/;

export async function POST(request: Request) {
  const session = await getSuperAdminSession();
  if (!session) return forbidden();

  const body = await readJson(request);
  if (!body) return invalidBody();
  const code = cleanText(body.code);
  const description = cleanText(body.description);
  if (!PERMISSION_CODE_RE.test(code) || !description) {
    return jsonError("Permission code must use module.action format (e.g. reports.export) and include a description.", 400);
  }

  const admin = createDatabaseClient();
  const { data: existing } = await admin.from("admin_permissions").select("code").eq("code", code).maybeSingle();
  if (existing) return jsonError(`Permission "${code}" already exists.`, 409);

  const { error } = await admin.from("admin_permissions").insert({ code, description });
  if (error) return jsonError("Failed to create permission.", 500);

  await admin.from("admin_role_permissions").upsert({ role_code: "super_admin", permission_code: code });
  await recordAuditLog({ actorId: session.userId, action: "permission.created", details: { code, description } });
  return NextResponse.json({ ok: true, code }, { status: 201 });
}
