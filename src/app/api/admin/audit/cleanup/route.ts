import { NextResponse } from "next/server";
import { DATE_RE, forbidden, invalidBody, jsonError, readJson } from "@/lib/api";
import { getSuperAdminSession } from "@/lib/auth/admin";
import { getDb, recordAuditLog } from "@/lib/mongodb";

const PERIODS = ["week", "month", "year", "range"] as const;
type Period = (typeof PERIODS)[number];

function isRealDate(value: string) {
  if (!DATE_RE.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function buildFilter(period: unknown, action: unknown, from: unknown, to: unknown) {
  if (typeof period !== "string" || !PERIODS.includes(period as Period)) {
    return { error: "Choose a valid time period." } as const;
  }
  if (action !== undefined && action !== null && typeof action !== "string") {
    return { error: "Choose a valid action." } as const;
  }
  const cleanAction = typeof action === "string" ? action.trim() : "";
  if (cleanAction.length > 120) return { error: "Choose a valid action." } as const;

  const filter: Record<string, unknown> = {};
  if (cleanAction) filter.action = cleanAction;

  if (period === "range") {
    if (typeof from !== "string" || typeof to !== "string" || !isRealDate(from) || !isRealDate(to) || from > to) {
      return { error: "Choose a valid date range." } as const;
    }
    filter.created_at = {
      $gte: `${from}T00:00:00.000Z`,
      $lte: `${to}T23:59:59.999Z`,
    };
  } else {
    const days = period === "week" ? 7 : period === "month" ? 30 : 365;
    filter.created_at = { $lt: new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString() };
  }

  return { filter, period: period as Period, action: cleanAction || null, from: period === "range" ? from as string : null, to: period === "range" ? to as string : null } as const;
}

export async function GET(request: Request) {
  if (!(await getSuperAdminSession())) return forbidden();
  const db = await getDb();
  const actions = (await db.collection("auditLogs").distinct("action")).filter((action): action is string => typeof action === "string").sort();
  const params = new URL(request.url).searchParams;
  if (!params.has("period")) return NextResponse.json({ actions });

  const built = buildFilter(params.get("period"), params.get("action"), params.get("from"), params.get("to"));
  if (built.error !== undefined) return jsonError(built.error, 400);
  const count = await db.collection("auditLogs").countDocuments(built.filter);
  return NextResponse.json({ count, actions });
}

export async function DELETE(request: Request) {
  const session = await getSuperAdminSession();
  if (!session) return forbidden();

  const input = await readJson(request);
  if (!input) return invalidBody();
  if (!Number.isSafeInteger(input.expectedCount) || Number(input.expectedCount) < 0) {
    return jsonError("Preview the matching logs before deleting.", 400);
  }
  const built = buildFilter(input.period, input.action, input.from, input.to);
  if (built.error !== undefined) return jsonError(built.error, 400);

  const collection = (await getDb()).collection("auditLogs");
  const actualCount = await collection.countDocuments(built.filter);
  if (actualCount !== input.expectedCount) {
    return NextResponse.json({ error: "The activity log changed. Preview again before deleting.", count: actualCount }, { status: 409 });
  }
  if (actualCount === 0) return NextResponse.json({ deletedCount: 0 });

  const { deletedCount } = await collection.deleteMany(built.filter);
  await recordAuditLog({
    actorId: session.userId,
    action: "audit.logs_cleared",
    details: { period: built.period, action: built.action, from: built.from, to: built.to, deletedCount },
  });
  return NextResponse.json({ deletedCount });
}
