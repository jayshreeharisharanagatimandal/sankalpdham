function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read image file."));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error("Failed to compress image."));
          return;
        }
        resolve(blob);
      },
      "image/jpeg",
      quality,
    );
  });
}

function toJpegFile(blob: Blob, originalName: string) {
  const baseName = originalName.replace(/\.[^.]+$/, "") || "proof";
  return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
}

export async function compressImageToMaxBytes(
  file: File,
  maxBytes: number,
): Promise<File> {
  if (!file.type.startsWith("image/") || file.size <= maxBytes) {
    return file;
  }

  const img = await loadImage(file);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas is not supported in this browser.");

  const maxInitialDim = 1400;
  let scale = Math.min(1, maxInitialDim / Math.max(img.width, img.height));
  let bestBlob: Blob | null = null;
  const qualities = [0.82, 0.68, 0.54, 0.4, 0.28, 0.18];

  for (let pass = 0; pass < 5; pass++) {
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));
    canvas.width = targetW;
    canvas.height = targetH;

    // Fill white background so transparent PNGs don't turn black in JPEG
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    for (const q of qualities) {
      const blob = await canvasToBlob(canvas, q);
      if (!bestBlob || blob.size < bestBlob.size) {
        bestBlob = blob;
      }
      if (blob.size <= maxBytes) {
        return toJpegFile(blob, file.name);
      }
    }

    if (Math.max(targetW, targetH) <= 320) break;
    scale *= 0.72;
  }

  if (!bestBlob) return file;
  return toJpegFile(bestBlob, file.name);
}
