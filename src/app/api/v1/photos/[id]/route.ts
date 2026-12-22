import { requireUser } from "@/server/auth";
import { fail, json, route } from "@/server/http";
import { deletePhoto, setMainPhoto } from "@/server/services/photos";

type Ctx = { params: Promise<{ id: string }> };

export const DELETE = route(async (req: Request, ctx: Ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  await deletePhoto(user, id);
  return json({ ok: true });
});

/** Body { main: true } makes this photo the costume's main picture. */
export const PATCH = route(async (req: Request, ctx: Ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  const b = (await req.json().catch(() => ({}))) as { main?: unknown };
  if (b.main !== true) return fail("VALIDATION", "Send { main: true }", { field: "main" });
  await setMainPhoto(user, id);
  return json({ ok: true });
});
