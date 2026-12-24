import { requireUser } from "@/server/auth";
import { json, readJson, route } from "@/server/http";
import { deleteDraft, getDraft, updateDraft } from "@/server/services/bookingDrafts";

type Ctx = { params: Promise<{ id: string }> };

export const GET = route(async (req: Request, ctx: Ctx) => {
  const user = await requireUser(req);
  return json({ draft: await getDraft(user, (await ctx.params).id) });
});

export const PATCH = route(async (req: Request, ctx: Ctx) => {
  const user = await requireUser(req);
  return json({ draft: await updateDraft(user, (await ctx.params).id, await readJson(req)) });
});

export const DELETE = route(async (req: Request, ctx: Ctx) => {
  const user = await requireUser(req);
  await deleteDraft(user, (await ctx.params).id);
  return json({ ok: true });
});
