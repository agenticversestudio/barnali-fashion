import type { SessionUser, SettingsDto } from "@/types/api";
import { audit } from "../audit";
import { db, tx } from "../db";
import { fail } from "../http";
import { reqInt, str } from "../validate";
import { BUFFER_DAYS } from "./garments";

const DEFAULTS = { late_fee_percent: "15", included_days: "3", extra_day_percent: "20", shop_name: "Barnali Fashion", shop_address: "", shop_phone: "", default_care_vendor: "", shop_logo: "" };
const MAX_LOGO_LENGTH = 120_000;
const LOGO_DATA_URI_RE = /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/;

function toDto(m: Map<string, string>): SettingsDto {
  const get = (k: keyof typeof DEFAULTS) => m.get(k) ?? DEFAULTS[k];
  return {
    lateFeePercent: Number(get("late_fee_percent")),
    includedDays: Number(get("included_days")),
    extraDayPercent: Number(get("extra_day_percent")),
    bufferDays: BUFFER_DAYS, // fixed: the double-booking trigger in the database uses the same value
    shopName: get("shop_name"),
    shopAddress: get("shop_address"),
    shopPhone: get("shop_phone"),
    defaultCareVendor: get("default_care_vendor"),
    shopLogo: get("shop_logo"),
    masterCodeSet: m.has("master_code_hash"),
  };
}

const load = async (): Promise<Map<string, string>> =>
  new Map((await db().execute("SELECT key, value FROM settings")).rows.map((r) => [String(r.key), String(r.value)]));

/** Readable by staff and admin: nothing in here is secret, and the UI needs shop details for receipts / WhatsApp text. */
export async function getSettings(withLogo = true): Promise<SettingsDto> {
  const dto = toDto(await load());
  if (!withLogo) dto.shopLogo = "";
  return dto;
}

/** Admin only. Every change is audited (the late-fee percentage changes what customers are charged). */
export async function updateSettings(admin: SessionUser, b: Record<string, unknown>): Promise<SettingsDto> {
  const allowed = ["lateFeePercent", "includedDays", "extraDayPercent", "shopName", "shopAddress", "shopPhone", "defaultCareVendor", "shopLogo"];
  const unknown = Object.keys(b).filter((k) => !allowed.includes(k));
  if (unknown.length) fail("VALIDATION", `Unknown or read-only setting: ${unknown.join(", ")}`, { fields: unknown });
  if (!Object.keys(b).length) fail("VALIDATION", "Nothing to update");

  const next: Record<string, string> = {};
  if (b.lateFeePercent !== undefined) next.late_fee_percent = String(reqInt(b, "lateFeePercent", { min: 0, max: 100 }));
  if (b.includedDays !== undefined) next.included_days = String(reqInt(b, "includedDays", { min: 1, max: 30 }));
  if (b.extraDayPercent !== undefined) next.extra_day_percent = String(reqInt(b, "extraDayPercent", { min: 0, max: 100 }));
  const text = (f: string, key: string, max: number, required = false) => {
    if (b[f] === undefined) return;
    const v = str(b, f, { max, optional: !required }) ?? "";
    if (required && !v) fail("VALIDATION", `${f}: required`, { field: f });
    next[key] = v;
  };
  text("shopName", "shop_name", 80, true);
  text("shopAddress", "shop_address", 200);
  text("shopPhone", "shop_phone", 20);
  text("defaultCareVendor", "default_care_vendor", 80);

  if (b.shopLogo !== undefined) {
    const logoVal = b.shopLogo;
    if (typeof logoVal !== "string") fail("VALIDATION", "shopLogo: must be a string", { field: "shopLogo" });
    const raw = (logoVal as string).trim();
    if (raw !== "") {
      if (raw.length > MAX_LOGO_LENGTH) {
        fail("VALIDATION", "shopLogo: logo image is too large after compression", { field: "shopLogo" });
      }
      if (!LOGO_DATA_URI_RE.test(raw)) {
        fail("VALIDATION", "shopLogo: must be a PNG, JPG, WEBP, or SVG image", { field: "shopLogo" });
      }
    }
    next.shop_logo = raw;
  }

  return tx(async (x) => {
    const before = new Map((await x.execute("SELECT key, value FROM settings")).rows.map((r) => [String(r.key), String(r.value)]));
    const changed: Record<string, { from: string | undefined; to: string }> = {};
    for (const [k, v] of Object.entries(next)) {
      if (before.get(k) === v) continue;
      await x.execute({ sql: "INSERT INTO settings(key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", args: [k, v] });
      const mask = (val: string | undefined) => (k === "shop_logo" ? (val ? "[custom-logo]" : "[default-bf]") : val);
      changed[k] = { from: mask(before.get(k)), to: mask(v) ?? "" };
      before.set(k, v);
    }
    if (Object.keys(changed).length) await audit(x, admin.id, "settings.edit", "settings", "shop", Object.fromEntries(Object.entries(changed).map(([k, v]) => [k, v.from])), Object.fromEntries(Object.entries(changed).map(([k, v]) => [k, v.to])));
    return toDto(before);
  });
}
