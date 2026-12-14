import { NextResponse } from "next/server";
import { hasAdminPermission } from "@/lib/auth/admin";
import { uploadToCloudinary } from "@/lib/cloudinary";

export const runtime = "nodejs";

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

  // Stay below the default Vercel Function body-size cap; multipart adds a little overhead.
  const MAX_SIZE = 4 * 1024 * 1024;
  if (file.size > MAX_SIZE) {
    return NextResponse.json({ error: "File must be under 4 MB. Photos are compressed automatically." }, { status: 413 });
  }

  const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"];
  if (!allowedTypes.includes(file.type)) {
    return NextResponse.json(
      { error: "Only JPG, PNG, WebP, GIF or PDF files are accepted." },
      { status: 400 },
    );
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
    console.error("Cloudinary expense upload failed:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
