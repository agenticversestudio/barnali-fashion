import { requireAdmin, requireUser } from "@/server/auth";
import { json, readJson, route } from "@/server/http";
import { getBookingDto } from "@/server/services/bookings";
import { updateBooking } from "@/server/services/bookingLifecycle";
import { deleteBooking } from "@/server/services/bookingDelete";
import { requireMasterCode } from "@/server/services/masterCode";
import { sheetsConfigured, syncSheets } from "@/server/sheets";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route(async (req: Request, ctx: Ctx) => {
  await requireUser(req);
  const { id } = await ctx.params;
  return json({ booking: await getBookingDto(id) });
});

/** Non-money fields: staff or admin. Money fields (charges): admin only, audited. */
export const PATCH = route(async (req: Request, ctx: Ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  return json({ booking: await updateBooking(user, id, await readJson(req)) });
});

/** Owner only, needs the Master Delete Code (header x-master-code). Permanently removes the booking and its payments. */
export const DELETE = route(async (req: Request, ctx: Ctx) => {
  const admin = await requireAdmin(req);
  const { id } = await ctx.params;
  await requireMasterCode(req, admin);
  const r = await deleteBooking(admin, id);
  // keep the Google Sheet copy in step; a failed sync must not undo or hide the delete (the nightly sync catches up)
  let sheetSynced = false;
  if (sheetsConfigured()) sheetSynced = await syncSheets({ trigger: "MANUAL", user: admin }).then(() => true, () => false);
  return json({ ok: true, ...r, sheetSynced });
});
