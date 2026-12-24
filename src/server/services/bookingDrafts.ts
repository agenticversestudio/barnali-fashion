import type { Row } from "@tursodatabase/serverless/compat";
import type { BookingDraftDto, SessionUser } from "@/types/api";
import { db } from "../db";
import { fail } from "../http";
import { str } from "../validate";

/**
 * Drafts: unfinished bookings. A draft is only the form's text fields, so it holds no stock, takes no booking number
 * and never reaches a report or the sheet. Staff see and change only their own; the owner (admin) sees everyone's.
 */
const MAX_PER_USER = 10;
const MAX_BYTES = 20_000;
const KEEP_DAYS = 14;

const dto = (r: Row, withData: boolean): BookingDraftDto => ({
  id: String(r.id),
  ownerId: String(r.owner_id),
  ownerName: String(r.owner_name),
  title: String(r.title),
  updatedAt: String(r.updated_at),
  updatedByName: String(r.updated_by_name),
  ...(withData ? { data: JSON.parse(String(r.data)) as Record<string, unknown> } : {}),
});

const SELECT = `SELECT d.id,d.owner_id,d.title,d.data,d.updated_at,o.name owner_name,u.name updated_by_name
  FROM booking_drafts d JOIN users o ON o.id=d.owner_id JOIN users u ON u.id=d.updated_by`;

/** drafts that nobody touched for two weeks are removed, so the table stays tiny */
async function purge() {
  await db().execute({ sql: "DELETE FROM booking_drafts WHERE updated_at < strftime('%Y-%m-%dT%H:%M:%fZ','now',?)", args: [`-${KEEP_DAYS} days`] });
}

export async function listDrafts(user: SessionUser): Promise<BookingDraftDto[]> {
  await purge();
  const own = user.role !== "admin";
  const r = await db().execute({ sql: `${SELECT} ${own ? "WHERE d.owner_id=?" : ""} ORDER BY d.updated_at DESC`, args: own ? [user.id] : [] });
  return r.rows.map((x) => dto(x, false));
}

async function load(user: SessionUser, id: string): Promise<Row> {
  const r = await db().execute({ sql: `${SELECT} WHERE d.id=?`, args: [id] });
  // somebody else's draft looks the same as a missing one
  if (!r.rows.length || (user.role !== "admin" && String(r.rows[0].owner_id) !== user.id)) fail("NOT_FOUND", "Draft not found");
  return r.rows[0];
}

export async function getDraft(user: SessionUser, id: string): Promise<BookingDraftDto> {
  return dto(await load(user, id), true);
}

function parse(b: Record<string, unknown>) {
  const title = str(b, "title", { max: 120 })!;
  const data = b.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) fail("VALIDATION", "data must be an object", { field: "data" });
  const text = JSON.stringify(data);
  if (text.length > MAX_BYTES) fail("VALIDATION", "This draft is too large to save", { field: "data" });
  return { title, text };
}

export async function createDraft(user: SessionUser, b: Record<string, unknown>): Promise<BookingDraftDto> {
  const { title, text } = parse(b);
  const n = Number((await db().execute({ sql: "SELECT COUNT(*) c FROM booking_drafts WHERE owner_id=?", args: [user.id] })).rows[0].c);
  if (n >= MAX_PER_USER) fail("RULE", `You already have ${MAX_PER_USER} drafts. Delete an old one first.`);
  const id = `DRF-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  await db().execute({ sql: "INSERT INTO booking_drafts(id,owner_id,title,data,updated_by) VALUES (?,?,?,?,?)", args: [id, user.id, title, text, user.id] });
  return getDraft(user, id);
}

export async function updateDraft(user: SessionUser, id: string, b: Record<string, unknown>): Promise<BookingDraftDto> {
  await load(user, id);
  const { title, text } = parse(b);
  await db().execute({
    sql: "UPDATE booking_drafts SET title=?,data=?,updated_by=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?",
    args: [title, text, user.id, id],
  });
  return getDraft(user, id);
}

export async function deleteDraft(user: SessionUser, id: string): Promise<void> {
  await load(user, id);
  await db().execute({ sql: "DELETE FROM booking_drafts WHERE id=?", args: [id] });
}
