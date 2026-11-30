import { NextResponse } from "next/server";
import { hasAdminPermission } from "@/lib/auth/admin";
import { createAdminClient, recordAuditLog } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const session = await hasAdminPermission("expenses.view");
  if (!session) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const { searchParams } = new URL(request.url);
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
  const perPage = 50;
  const from = (page - 1) * perPage;

  const admin = createAdminClient();
  const { data, error, count } = await admin
    .from("expenses")
    .select("*", { count: "exact" })
    .order("expense_at", { ascending: false })
    .order("created_at", { ascending: false })
    .range(from, from + perPage - 1);

  if (error) return NextResponse.json({ error: "Failed to load expenses." }, { status: 500 });

  return NextResponse.json({ expenses: data, total: count ?? 0, page, perPage });
}

export async function POST(request: Request) {
  const session = await hasAdminPermission("expenses.write");
  if (!session) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Invalid request body." }, { status: 400 }); }

  if (typeof body !== "object" || body === null)
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });

  const { description, amount, mode, proof_path, proof_url, expense_at } =
    body as Record<string, unknown>;

  if (
    typeof description !== "string" || !description.trim() ||
    typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0
  ) {
    return NextResponse.json(
      { error: "Description and a positive amount are required." },
      { status: 400 },
    );
  }

  const admin = createAdminClient();
  const { data, error } = await admin.from("expenses").insert({
    description: description.trim(),
    amount,
    mode: typeof mode === "string" && mode ? mode : "offline",
    proof_path: typeof proof_path === "string" && proof_path ? proof_path : null,
    proof_url: typeof proof_url === "string" && proof_url ? proof_url : null,
    expense_at: typeof expense_at === "string" && expense_at ? expense_at : new Date().toISOString().slice(0, 10),
    created_by: session.userId,
  }).select().single();

  if (error) return NextResponse.json({ error: "Failed to save expense." }, { status: 500 });

  await recordAuditLog({
    actorId: session.userId,
    action: "expense.created",
    details: { id: data.id, description: data.description, amount: data.amount },
  });

  return NextResponse.json({ ok: true, expense: data }, { status: 201 });
}
