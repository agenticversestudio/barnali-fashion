import { requireUser } from "@/server/auth";
import { json, route } from "@/server/http";
import { deletePhoto } from "@/server/services/photos";

type Ctx = { params: Promise<{ id: string }> };

export const DELETE = route(async (req: Request, ctx: Ctx) => {
  const user = await requireUser(req);
  const { id } = await ctx.params;
  await deletePhoto(user, id);
  return json({ ok: true });
});
