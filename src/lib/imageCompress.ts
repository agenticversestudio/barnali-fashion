/**
 * Client-side image compression for mobile camera & gallery uploads.
 * Resizes large photos (e.g. 4-12 MB phone shots) to <= 380 KB WebP/JPEG
 * so they fit cleanly within the 400 KB garment photo upload limit.
 */
export async function compressGarmentPhoto(file: File, maxBytes = 380 * 1024): Promise<File> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Please select a valid image file.");
  }

  // Already small enough and in an accepted format
  if (file.size <= maxBytes && (file.type === "image/jpeg" || file.type === "image/webp")) {
    return file;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new window.Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read this photo. Try JPEG or PNG."));
      el.src = objectUrl;
    });

    const maxDim = 1400;
    let scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    let width = Math.max(1, Math.round((img.naturalWidth || maxDim) * scale));
    let height = Math.max(1, Math.round((img.naturalHeight || maxDim) * scale));

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Image compression is unavailable in this browser.");

    const encode = (mime: "image/webp" | "image/jpeg", quality: number) =>
      new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));

    const qualities = [0.84, 0.72, 0.6, 0.48];
    for (let pass = 0; pass < 2; pass++) {
      canvas.width = width;
      canvas.height = height;
      ctx.clearRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      for (const q of qualities) {
        let blob = await encode("image/webp", q);
        if (!blob || blob.type !== "image/webp") {
          blob = await encode("image/jpeg", q);
        }
        if (blob && blob.size <= maxBytes) {
          const ext = blob.type === "image/webp" ? "webp" : "jpg";
          const base = file.name.replace(/\.[^.]+$/, "") || "outfit";
          return new File([blob], `${base}.${ext}`, { type: blob.type });
        }
      }

      // Second pass with smaller dimensions if still > maxBytes
      scale = 0.7;
      width = Math.max(320, Math.round(width * scale));
      height = Math.max(320, Math.round(height * scale));
    }

    const fallback = await encode("image/jpeg", 0.45);
    if (!fallback || fallback.size > 400 * 1024) {
      throw new Error("Photo is still too large after compression. Please try another shot.");
    }
    const base = file.name.replace(/\.[^.]+$/, "") || "outfit";
    return new File([fallback], `${base}.jpg`, { type: "image/jpeg" });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
