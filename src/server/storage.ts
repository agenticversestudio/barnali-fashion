import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { AwsClient } from "aws4fetch";
import { fail } from "./http";

/**
 * Object storage behind a tiny driver interface.
 *  - "r2"         : Cloudflare R2 over the S3 API (presigned URLs; browser uploads straight to R2).
 *  - "cloudinary" : Cloudinary image storage (signed same-origin PUT proxy + CDN delivery URLs).
 *  - "fake"       : in-memory, for tests (STORAGE_DRIVER=fake). `fakeStorage.put()` stands in for the browser upload.
 * Env for r2: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET.
 * Env for cloudinary: CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET.
 */
export interface Storage {
  presignPut(key: string, contentType: string, ttlSec: number): Promise<string>;
  presignGet(key: string, ttlSec: number): Promise<string>;
  head(key: string): Promise<{ bytes: number } | null>;
  remove(key: string): Promise<void>;
}

export const PUT_TTL = 5 * 60;
export const GET_TTL = 60 * 60;

// ---------- fake (tests) ----------
const mem = new Map<string, number>();
export const fakeStorage = {
  put: (key: string, bytes: number) => void mem.set(key, bytes),
  has: (key: string) => mem.has(key),
  clear: () => mem.clear(),
};
const fake: Storage = {
  presignPut: async (key, ct, ttl) => `fake://put/${key}?ct=${encodeURIComponent(ct)}&ttl=${ttl}`,
  presignGet: async (key, ttl) => `fake://get/${key}?ttl=${ttl}`,
  head: async (key) => (mem.has(key) ? { bytes: mem.get(key)! } : null),
  remove: async (key) => void mem.delete(key),
};

// ---------- R2 ----------
function r2(): Storage {
  const { R2_ACCOUNT_ID: acct, R2_ACCESS_KEY_ID: id, R2_SECRET_ACCESS_KEY: secret, R2_BUCKET: bucket } = process.env;
  if (!acct || !id || !secret || !bucket) return fail("INTERNAL", "Photo storage is not configured (R2_* env vars missing)");
  const aws = new AwsClient({ accessKeyId: id, secretAccessKey: secret, service: "s3", region: "auto" });
  const url = (key: string) => `https://${acct}.r2.cloudflarestorage.com/${bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;
  const presign = async (method: string, key: string, ttl: number, headers?: Record<string, string>) =>
    (await aws.sign(`${url(key)}?X-Amz-Expires=${ttl}`, { method, headers, aws: { signQuery: true } })).url;
  return {
    presignPut: (key, ct, ttl) => presign("PUT", key, ttl, { "Content-Type": ct }),
    presignGet: (key, ttl) => presign("GET", key, ttl),
    async head(key) {
      const res = await aws.fetch(url(key), { method: "HEAD" });
      if (res.status === 404) return null;
      if (!res.ok) return fail("INTERNAL", `Storage HEAD failed (${res.status})`);
      return { bytes: Number(res.headers.get("content-length") ?? 0) };
    },
    async remove(key) {
      const res = await aws.fetch(url(key), { method: "DELETE" });
      if (!res.ok && res.status !== 404) fail("INTERNAL", `Storage DELETE failed (${res.status})`);
    },
  };
}

// ---------- Cloudinary ----------
function cloudinaryConfig() {
  const { CLOUDINARY_CLOUD_NAME: cloudName, CLOUDINARY_API_KEY: apiKey, CLOUDINARY_API_SECRET: apiSecret } = process.env;
  if (!cloudName || !apiKey || !apiSecret) {
    return fail("INTERNAL", "Photo storage is not configured (CLOUDINARY_* env vars missing)");
  }
  return { cloudName, apiKey, apiSecret };
}

function cloudinaryPublicId(key: string): string {
  return `barnali/${key.replace(/\.(webp|jpe?g|png)$/i, "")}`;
}

function cloudinarySignParams(params: Record<string, string>, apiSecret: string): string {
  const base = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return createHash("sha1").update(`${base}${apiSecret}`).digest("hex");
}

function signUploadToken(key: string, ct: string, exp: number, secret: string): string {
  return createHmac("sha256", secret).update(`${key}|${ct}|${exp}`).digest("hex");
}

export function verifyCloudinaryUploadToken(key: string, ct: string, expStr: string, sig: string): boolean {
  const { apiSecret } = cloudinaryConfig();
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const expected = signUploadToken(key, ct, exp, apiSecret);
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function uploadToCloudinary(key: string, contentType: string, data: ArrayBuffer): Promise<void> {
  const { cloudName, apiKey, apiSecret } = cloudinaryConfig();
  const timestamp = String(Math.floor(Date.now() / 1000));
  const publicId = cloudinaryPublicId(key);
  const signature = cloudinarySignParams({ overwrite: "true", public_id: publicId, timestamp }, apiSecret);

  const form = new FormData();
  form.append("file", new Blob([data], { type: contentType }), key.split("/").pop() || "photo.webp");
  form.append("public_id", publicId);
  form.append("overwrite", "true");
  form.append("timestamp", timestamp);
  form.append("api_key", apiKey);
  form.append("signature", signature);

  const res = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/upload`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    fail("INTERNAL", `Cloudinary upload failed (${res.status}): ${errText.slice(0, 160)}`);
  }
}

function cloudinary(): Storage {
  const { cloudName, apiKey, apiSecret } = cloudinaryConfig();
  const cdnUrl = (key: string) => `https://res.cloudinary.com/${encodeURIComponent(cloudName)}/image/upload/barnali/${key}`;

  return {
    async presignPut(key, ct, ttl) {
      const exp = Math.floor(Date.now() / 1000) + ttl;
      const sig = signUploadToken(key, ct, exp, apiSecret);
      return `/api/v1/photos/upload?key=${encodeURIComponent(key)}&ct=${encodeURIComponent(ct)}&exp=${exp}&sig=${sig}`;
    },
    async presignGet(key) {
      return cdnUrl(key);
    },
    async head(key) {
      const res = await fetch(cdnUrl(key), { method: "HEAD" });
      if (res.status === 404) return null;
      if (!res.ok) return fail("INTERNAL", `Cloudinary HEAD failed (${res.status})`);
      return { bytes: Number(res.headers.get("content-length") ?? 0) };
    },
    async remove(key) {
      const timestamp = String(Math.floor(Date.now() / 1000));
      const publicId = cloudinaryPublicId(key);
      const signature = cloudinarySignParams({ public_id: publicId, timestamp }, apiSecret);
      const body = new URLSearchParams({ public_id: publicId, timestamp, api_key: apiKey, signature });
      const res = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/image/destroy`, {
        method: "POST",
        body,
      });
      if (!res.ok && res.status !== 404) fail("INTERNAL", `Cloudinary DELETE failed (${res.status})`);
    },
  };
}

/** Chosen at call time so tests can switch drivers via env. */
export function storage(): Storage {
  const driver = process.env.STORAGE_DRIVER;
  if (driver === "fake") return fake;
  if (driver === "cloudinary") return cloudinary();
  if (driver === "r2") return r2();
  if (process.env.CLOUDINARY_CLOUD_NAME && !process.env.R2_BUCKET) return cloudinary();
  return r2();
}
