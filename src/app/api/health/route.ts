import { connection, NextResponse } from "next/server";
import { getDb } from "@/lib/mongodb";

export async function GET() {
  await connection();
  try {
    await (await getDb()).command({ ping: 1 });
    return NextResponse.json({ status: "ok", database: { configured: true, connected: true } });
  } catch {
    return NextResponse.json(
      { status: "degraded", database: { configured: Boolean(process.env.MONGODB_URI), connected: false } },
      { status: 503 },
    );
  }
}
