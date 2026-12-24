import { requireUser } from "@/server/auth";
import { json, readJson, route } from "@/server/http";
import { createDraft, listDrafts } from "@/server/services/bookingDrafts";

export const GET = route(async (req: Request) => {
  const user = await requireUser(req);
  return json({ drafts: await listDrafts(user) });
});

export const POST = route(async (req: Request) => {
  const user = await requireUser(req);
  return json({ draft: await createDraft(user, await readJson(req)) }, { status: 201 });
});
