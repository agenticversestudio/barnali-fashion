import { requireAdmin, requireUser } from "@/server/auth";
import { audit } from "@/server/audit";
import { tx } from "@/server/db";
import { fail, json, readJson, route } from "@/server/http";
import { requireMasterCode } from "@/server/services/masterCode";
import { CUSTOMER_COLS, customerDtos, getCustomerRow, parseCustomer, upsertCustomer } from "@/server/services/customers";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route(async (req: Request, ctx: Ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  const [customer] = await customerDtos([await getCustomerRow(id)], user.role);
  return json({ customer });
});

export const PATCH = route(async (req: Request, ctx: Ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  const f = { ...parseCustomer(await readJson(req), true), id };
  const row = await tx(async (x) => {
    await upsertCustomer(x, f);
    return (await x.execute({ sql: `SELECT ${CUSTOMER_COLS} FROM customers WHERE id=?`, args: [id] })).rows[0];
  });
  const [customer] = await customerDtos([row], user.role);
  return json({ customer });
});

/** Owner only: delete a customer who has no bookings (a duplicate / typo entry). Customers with history are kept. */
export const DELETE = route(async (req: Request, ctx: Ctx) => {
  const admin = await requireAdmin(req);
  const { id } = await ctx.params;
  await requireMasterCode(req, admin);
  await tx(async (x) => {
    const c = await getCustomerRow(id, x);
    const n = await x.execute({ sql: "SELECT COUNT(*) n FROM bookings WHERE customer_id=?", args: [id] });
    if (Number(n.rows[0].n)) fail("RULE", "This customer has bookings, so it cannot be deleted.");
    await x.execute({ sql: "DELETE FROM customers WHERE id=?", args: [id] });
    await audit(x, admin.id, "customer.delete", "customer", id, { name: c.name, phone: c.phone }, undefined);
  });
  return json({ ok: true });
});
