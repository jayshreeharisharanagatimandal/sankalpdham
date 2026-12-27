import { NextResponse } from "next/server";
import { destroyLoginSession } from "@/lib/auth/admin";

export async function POST(request: Request) {
  await destroyLoginSession();
  return NextResponse.redirect(new URL("/admin/login", request.url), 303);
}
