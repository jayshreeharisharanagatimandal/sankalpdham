import crypto from "node:crypto";

type CloudinaryConfig = {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
};

function getCloudinaryConfig(): CloudinaryConfig {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim() ?? "";
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim() ?? "";
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim() ?? "";

  if (!cloudName) {
    throw new Error("CLOUDINARY_CLOUD_NAME is missing from the server environment.");
  }
  if (!apiKey || !apiSecret) {
    throw new Error("CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET must be configured.");
  }

  return { cloudName, apiKey, apiSecret };
}

function signParams(params: Record<string, string | number>, apiSecret: string): string {
  const serialized = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join("&");

  return crypto
    .createHash("sha1")
    .update(`${serialized}${apiSecret}`)
    .digest("hex");
}

export async function uploadToCloudinary(
  file: File,
): Promise<{ publicId: string; resourceType: string; secureUrl: string }> {
  const { cloudName, apiKey, apiSecret } = getCloudinaryConfig();
  const timestamp = Math.floor(Date.now() / 1000);
  const folder = "sankalpdham/expense-proofs";
  const signature = signParams({ folder, timestamp }, apiSecret);

  const formData = new FormData();
  formData.append("file", file);
  formData.append("api_key", apiKey);
  formData.append("timestamp", String(timestamp));
  formData.append("folder", folder);
  formData.append("signature", signature);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`, {
    method: "POST",
    body: formData,
  });

  const json = (await res.json().catch(() => ({}))) as {
    public_id?: string;
    resource_type?: string;
    secure_url?: string;
    error?: { message?: string };
  };

  if (!res.ok || !json.secure_url || !json.public_id) {
    throw new Error(json.error?.message ? `Cloudinary (${res.status}): ${json.error.message}` : `Cloudinary upload failed (${res.status}).`);
  }

  return {
    publicId: json.public_id,
    resourceType: json.resource_type ?? "image",
    secureUrl: json.secure_url,
  };
}

export async function deleteFromCloudinary(storedPath: string): Promise<void> {
  if (!storedPath.startsWith("cloudinary:")) return;

  const rest = storedPath.slice("cloudinary:".length);
  const sepIndex = rest.indexOf(":");
  if (sepIndex === -1) return;

  const resourceType = rest.slice(0, sepIndex) || "image";
  const publicId = rest.slice(sepIndex + 1);
  if (!publicId) return;

  const { cloudName, apiKey, apiSecret } = getCloudinaryConfig();
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = signParams({ public_id: publicId, timestamp }, apiSecret);

  const formData = new FormData();
  formData.append("public_id", publicId);
  formData.append("api_key", apiKey);
  formData.append("timestamp", String(timestamp));
  formData.append("signature", signature);

  await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/destroy`, {
    method: "POST",
    body: formData,
  });
}
