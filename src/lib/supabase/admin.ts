import { createClient } from "@supabase/supabase-js";
import { createDemoClient, isDemoMode } from "@/lib/demo";
import { getSupabaseServerConfig } from "./config";

export function createAdminClient() {
  if (isDemoMode()) {
    // Local-only sample data; see src/lib/demo.
    return createDemoClient() as unknown as ReturnType<typeof createClient>;
  }

  const { url } = getSupabaseServerConfig();
  const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!secretKey) {
    throw new Error("Missing SUPABASE_SECRET_KEY environment variable.");
  }

  return createClient(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export async function recordAuditLog(params: {
  actorId: string;
  action: string;
  targetUserId?: string | null;
  details?: Record<string, unknown>;
}) {
  const admin = createAdminClient();
  const { error } = await admin.from("admin_audit_logs").insert({
    actor_id: params.actorId,
    action: params.action,
    target_user_id: params.targetUserId ?? null,
    details: params.details ?? {},
  });
  if (error) {
    console.error("Failed to record audit log:", error.message);
  }
}
