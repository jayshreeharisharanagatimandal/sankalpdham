import { NextResponse } from "next/server";
import { hasAdminPermission, clearAdminSessionCache } from "@/lib/auth/admin";
import { createAdminClient, recordAuditLog } from "@/lib/supabase/admin";

const PERMISSION_CODE_RE = /^[a-z][a-z0-9_]{1,30}\.[a-z][a-z0-9_]{1,30}$/;

export async function POST(request: Request) {
  const session = await hasAdminPermission("roles.manage");
  if (!session) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  if (typeof body !== "object" || body === null) {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const { code, description } = body as Record<string, unknown>;
  if (
    typeof code !== "string" ||
    !PERMISSION_CODE_RE.test(code.trim()) ||
    typeof description !== "string" ||
    !description.trim()
  ) {
    return NextResponse.json(
      {
        error:
          "Permission code must use module.action format (e.g. reports.export) and include a description.",
      },
      { status: 400 },
    );
  }

  const cleanCode = code.trim();
  const cleanDesc = description.trim();
  const admin = createAdminClient();

  const { data: existing } = await admin
    .from("admin_permissions")
    .select("code")
    .eq("code", cleanCode)
    .maybeSingle();

  if (existing) {
    return NextResponse.json(
      { error: `Permission "${cleanCode}" already exists.` },
      { status: 409 },
    );
  }

  const { error: insertError } = await admin.from("admin_permissions").insert({
    code: cleanCode,
    description: cleanDesc,
  });

  if (insertError) {
    return NextResponse.json(
      { error: "Failed to create permission." },
      { status: 500 },
    );
  }

  await admin.from("admin_role_permissions").upsert(
    { role_code: "super_admin", permission_code: cleanCode },
    { onConflict: "role_code,permission_code" },
  );

  await recordAuditLog({
    actorId: session.userId,
    action: "permission.created",
    details: { code: cleanCode, description: cleanDesc },
  });

  clearAdminSessionCache();

  return NextResponse.json({ ok: true, code: cleanCode }, { status: 201 });
}
