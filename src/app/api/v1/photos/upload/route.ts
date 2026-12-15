import { requireUser } from "@/server/auth";
import { fail, json, route } from "@/server/http";
import { MAX_PHOTO_BYTES } from "@/server/services/photos";
import { uploadToCloudinary, verifyCloudinaryUploadToken } from "@/server/storage";

const ALLOWED_CT = new Set(["image/webp", "image/jpeg"]);

export const PUT = route(async (req: Request) => {
  await requireUser(req);
  const u = new URL(req.url);
  const key = u.searchParams.get("key") || "";
  const ct = u.searchParams.get("ct") || "";
  const exp = u.searchParams.get("exp") || "";
  const sig = u.searchParams.get("sig") || "";

  if (!key || !ct || !exp || !sig || !verifyCloudinaryUploadToken(key, ct, exp, sig)) {
    fail("FORBIDDEN", "Invalid or expired upload signature");
  }
  if (!ALLOWED_CT.has(ct)) {
    fail("VALIDATION", "Unsupported image type");
  }

  const data = await req.arrayBuffer();
  if (data.byteLength < 1 || data.byteLength > MAX_PHOTO_BYTES) {
    fail("VALIDATION", `Photo too large: max ${MAX_PHOTO_BYTES / 1024} KB`);
  }

  await uploadToCloudinary(key, ct, data);
  return json({ ok: true, key });
});
