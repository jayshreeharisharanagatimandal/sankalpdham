import { NextResponse } from "next/server";
import { isDemoMode } from "@/lib/demo";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  // 303 makes the browser open the next page with a normal GET.
  // (A 307 would re-send the logout form to that page.)
  if (isDemoMode()) return NextResponse.redirect(new URL("/admin", request.url), 303);

  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  if (error) {
    // Still send the person to the sign-in page; local cookies are cleared either way.
    console.error("Sign out failed:", error.message);
  }

  return NextResponse.redirect(new URL("/admin/login", request.url), 303);
}
