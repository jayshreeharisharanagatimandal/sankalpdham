import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth/admin";
import { mobileToAuthPhone, normalizeMobile } from "@/lib/auth/mobile";
import { isSupabasePublicConfigConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  if (!isSupabasePublicConfigConfigured()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  if (typeof body !== "object" || body === null) {
    return NextResponse.json({ error: "Enter your mobile number and password." }, { status: 400 });
  }

  const { mobile, password } = body as Record<string, unknown>;
  if (typeof password !== "string" || !password) {
    return NextResponse.json({ error: "Enter your mobile number and password." }, { status: 400 });
  }

  let authPhone = "";
  if (typeof mobile === "string" && mobile.trim()) {
    const normalized = normalizeMobile(mobile);
    if (!normalized) {
      return NextResponse.json({ error: "Enter a valid mobile number." }, { status: 400 });
    }
    authPhone = mobileToAuthPhone(normalized) ?? "";
    if (!authPhone) {
      return NextResponse.json({ error: "Enter a valid mobile number with its country code." }, { status: 400 });
    }
  } else {
    return NextResponse.json({ error: "Enter your mobile number and password." }, { status: 400 });
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    phone: authPhone,
    password,
  });
  if (error) {
    return NextResponse.json({ error: "Mobile number or password is incorrect." }, { status: 401 });
  }

  const session = await getAdminSession(supabase);
  if (!session?.permissions.includes("dashboard.view")) {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) throw signOutError;
    return NextResponse.json({ error: "This account does not have admin access." }, { status: 403 });
  }

  return NextResponse.json({ ok: true });
}
