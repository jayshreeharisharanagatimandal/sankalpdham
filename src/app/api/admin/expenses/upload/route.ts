import { NextResponse } from "next/server";
import { hasAdminPermission } from "@/lib/auth/admin";
import { uploadToCloudinary } from "@/lib/cloudinary";
import { isDemoMode } from "@/lib/demo";

export async function POST(request: Request) {
  const session = await hasAdminPermission("expenses.write");
  if (!session) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data." }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "No file provided." }, { status: 400 });
  }

  const MAX_SIZE = 10 * 1024 * 1024; // 10 MB (PDFs / fallback)
  if (file.size > MAX_SIZE) {
    return NextResponse.json({ error: "File must be under 10 MB." }, { status: 400 });
  }

  const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"];
  if (!allowedTypes.includes(file.type)) {
    return NextResponse.json(
      { error: "Only JPG, PNG, WebP, GIF or PDF files are accepted." },
      { status: 400 },
    );
  }

  if (isDemoMode()) {
    // No Cloudinary locally: keep the (already compressed) file inline.
    const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
    return NextResponse.json({ ok: true, path: `demo:${file.name}`, url: `data:${file.type};base64,${base64}` });
  }

  try {
    const { publicId, resourceType, secureUrl } = await uploadToCloudinary(
      file,
      "sankalpdham/expense-proofs",
    );
    return NextResponse.json({
      ok: true,
      path: `cloudinary:${resourceType}:${publicId}`,
      url: secureUrl,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Cloudinary upload failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
