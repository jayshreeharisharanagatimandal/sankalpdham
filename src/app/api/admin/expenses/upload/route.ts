import { NextResponse } from "next/server";
import { hasAdminPermission } from "@/lib/auth/admin";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const session = await hasAdminPermission("expenses.write");
  if (!session) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  let formData: FormData;
  try { formData = await request.formData(); }
  catch { return NextResponse.json({ error: "Invalid form data." }, { status: 400 }); }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0)
    return NextResponse.json({ error: "No file provided." }, { status: 400 });

  const MAX_SIZE = 10 * 1024 * 1024; // 10 MB
  if (file.size > MAX_SIZE)
    return NextResponse.json({ error: "File must be under 10 MB." }, { status: 400 });

  const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"];
  if (!allowedTypes.includes(file.type))
    return NextResponse.json(
      { error: "Only JPG, PNG, WebP, GIF or PDF files are accepted." },
      { status: 400 },
    );

  const ext = file.name.split(".").pop() ?? "bin";
  const path = `${session.userId}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;

  const admin = createAdminClient();
  const { error: uploadError } = await admin.storage
    .from("expense-proofs")
    .upload(path, file, { contentType: file.type, upsert: false });

  if (uploadError)
    return NextResponse.json({ error: "Upload failed: " + uploadError.message }, { status: 500 });

  const { data: signedData, error: signedError } = await admin.storage
    .from("expense-proofs")
    .createSignedUrl(path, 60 * 60 * 24 * 365); // 1 year

  if (signedError || !signedData)
    return NextResponse.json({ error: "Could not get file URL." }, { status: 500 });

  return NextResponse.json({ ok: true, path, url: signedData.signedUrl });
}
