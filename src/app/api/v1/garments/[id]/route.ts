import { requireMasterCode } from "@/server/services/masterCode";
import { requireAdmin, requireUser } from "@/server/auth";
import { audit } from "@/server/audit";
import { tx } from "@/server/db";
import { fail, json, readJson, route } from "@/server/http";
import { GARMENT_COLS, garmentDto, getGarmentDetail, getGarmentRow } from "@/server/services/garments";
import { storage } from "@/server/storage";
import { int, str } from "@/server/validate";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route(async (req: Request, ctx: Ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  return json({ garment: await getGarmentDetail(id, user.role) });
});

/**
 * Edit a costume. Staff may fix descriptive details (name, category, size, colour, fabric, measurements, rack, condition, notes);
 * only the owner may change the code, prices, deposit, purchase cost or hide it. Price / deposit / cost changes go to audit_log.
 */
export const PATCH = route(async (req: Request, ctx: Ctx) => {
  const admin = await requireUser(req);
  const { id } = await ctx.params;
  const b = await readJson(req);
  if (admin.role !== "admin") {
    for (const k of ["newId", "rentalPrice", "securityDeposit", "purchaseCost", "active"])
      if (b[k] !== undefined) fail("FORBIDDEN", "Only the owner can change the code, prices, deposit or hide a costume");
  }
  const t = (k: string, max: number) => str(b, k, { optional: true, max });
  const rental = int(b, "rentalPrice", { optional: true, min: 1, max: 1_000_000 });
  const deposit = int(b, "securityDeposit", { optional: true, max: 1_000_000 });
  const cost = int(b, "purchaseCost", { optional: true, max: 10_000_000 });
  const active = typeof b.active === "boolean" ? b.active : undefined;
  if (b.active !== undefined && active === undefined) fail("VALIDATION", "active: must be true or false", { field: "active" });

  // optional code change (admin): letters, numbers and "-" only, same rule as when a garment is created
  const newIdRaw = str(b, "newId", { optional: true, max: 30 });
  const newId = newIdRaw ? newIdRaw.toUpperCase() : undefined;
  if (newId && !/^[A-Z0-9-]{2,30}$/.test(newId)) fail("VALIDATION", "newId: letters, numbers and - only (e.g. LF-001)", { field: "newId" });
  const renaming = !!newId && newId !== id;

  const row = await tx(async (x) => {
    const before = await getGarmentRow(id, x);
    if (renaming) {
      const dup = await x.execute({ sql: "SELECT 1 FROM garments WHERE id=?", args: [newId!] });
      if (dup.rows.length) fail("RULE", `A garment with code ${newId} already exists`, { field: "newId" });
      const open = await x.execute({ sql: "SELECT 1 FROM booking_items WHERE garment_id=? AND active=1 LIMIT 1", args: [id] });
      if (open.rows.length) fail("RULE", "This garment has active bookings; change its code after they are completed or cancelled");
    }
    if (active === false) {
      const open = await x.execute({ sql: "SELECT 1 FROM booking_items WHERE garment_id=? AND active=1 LIMIT 1", args: [id] });
      if (open.rows.length) fail("RULE", "This garment has active bookings; cancel or complete them first");
    }
    // optional text fields: key present => set it (an empty value clears it); key absent => keep as is
    const opt = (k: string, col: string, max: number) => {
      if (b[k] === undefined) return before[col] === undefined || before[col] === null ? null : String(before[col]);
      if (b[k] === null || (typeof b[k] === "string" && !(b[k] as string).trim())) return null;
      return str(b, k, { max }) ?? null;
    };
    await x.execute({
      sql: `UPDATE garments SET name=COALESCE(?,name), category=COALESCE(?,category), description=?, fabric=?,
              colour=?, size=COALESCE(?,size), chest=?, waist=?, length=?,
              blouse_size=?, rack=COALESCE(?,rack), shelf=?, condition=COALESCE(?,condition), notes=?,
              rental_price=COALESCE(?,rental_price), security_deposit=COALESCE(?,security_deposit), purchase_cost=COALESCE(?,purchase_cost),
              active=COALESCE(?,active), updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?`,
      args: [t("name", 120) ?? null, t("category", 60) ?? null, opt("description", "description", 1000), opt("fabric", "fabric", 80), opt("colour", "colour", 60), t("size", 40) ?? null,
        opt("chest", "chest", 20), opt("waist", "waist", 20), opt("length", "len_in", 20), opt("blouseSize", "blouse_size", 20), t("rack", 60) ?? null, opt("shelf", "shelf", 40),
        t("condition", 40) ?? null, opt("notes", "notes", 1000), rental ?? null, deposit ?? null, cost ?? null, active === undefined ? null : active ? 1 : 0, id],
    });
    let finalId = id;
    if (renaming) {
      // primary key cannot be updated while other tables point at it: copy the row, move every reference, drop the old row
      await x.execute({
        sql: `INSERT INTO garments(id,name,category,description,fabric,colour,size,chest,waist,length,blouse_size,rack,shelf,purchase_cost,rental_price,security_deposit,status,condition,notes,active,created_at,updated_at)
              SELECT ?,name,category,description,fabric,colour,size,chest,waist,length,blouse_size,rack,shelf,purchase_cost,rental_price,security_deposit,status,condition,notes,active,created_at,strftime('%Y-%m-%dT%H:%M:%fZ','now') FROM garments WHERE id=?`,
        args: [newId!, id],
      });
      for (const tbl of ["booking_items", "care_jobs", "photos"]) await x.execute({ sql: `UPDATE ${tbl} SET garment_id=? WHERE garment_id=?`, args: [newId!, id] });
      await x.execute({ sql: "DELETE FROM garments WHERE id=?", args: [id] });
      await audit(x, admin.id, "garment.rename", "garment", newId!, { id }, { id: newId });
      finalId = newId!;
    }
    const after = (await x.execute({ sql: `SELECT ${GARMENT_COLS} FROM garments WHERE id=?`, args: [finalId] })).rows[0];
    const money = (r: typeof before) => ({ rental: r.rental_price, deposit: r.security_deposit, cost: r.purchase_cost });
    if (JSON.stringify(money(before)) !== JSON.stringify(money(after))) await audit(x, admin.id, "garment.price", "garment", finalId, money(before), money(after));
    return after;
  });
  return json({ garment: garmentDto(row, "admin") });
});

/**
 * Owner only: permanently delete a costume that has NO booking or care history (a typo / never used).
 * Anything with history must be hidden instead (PATCH active=false) so old bookings and reports stay correct.
 */
export const DELETE = route(async (req: Request, ctx: Ctx) => {
  const admin = await requireAdmin(req);
  const { id } = await ctx.params;
  await requireMasterCode(req, admin);
  const keys = await tx(async (x) => {
    const g = await getGarmentRow(id, x);
    const used = await x.execute({
      sql: "SELECT (SELECT COUNT(*) FROM booking_items WHERE garment_id=?) b, (SELECT COUNT(*) FROM care_jobs WHERE garment_id=?) c",
      args: [id, id],
    });
    if (Number(used.rows[0].b) || Number(used.rows[0].c)) fail("RULE", "This costume has booking or laundry history, so it cannot be deleted. Hide it instead.");
    const ph = (await x.execute({ sql: "SELECT object_key FROM photos WHERE garment_id=?", args: [id] })).rows.map((r) => String(r.object_key));
    await x.execute({ sql: "DELETE FROM photos WHERE garment_id=?", args: [id] });
    await x.execute({ sql: "DELETE FROM garments WHERE id=?", args: [id] });
    await audit(x, admin.id, "garment.delete", "garment", id, { name: g.name, category: g.category, rental: g.rental_price }, undefined);
    return ph;
  });
  for (const k of keys) await Promise.resolve().then(() => storage().remove(k)).catch((e) => console.error("[garments] photo object delete failed", e));
  return json({ ok: true });
});
