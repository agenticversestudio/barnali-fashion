import { requireAdmin, requireUser } from "@/server/auth";
import { json, readJson, route } from "@/server/http";
import { getSettings, updateSettings } from "@/server/services/settings";

export const GET = route(async (req: Request) => {
  await requireUser(req);
  // The logo is a ~90 KB data URI: only send it to the screens that draw it (?logo=1), not on every settings read.
  const withLogo = new URL(req.url).searchParams.get("logo") === "1";
  return json({ settings: await getSettings(withLogo) });
});

export const PATCH = route(async (req: Request) => {
  const admin = await requireAdmin(req);
  return json({ settings: await updateSettings(admin, await readJson(req)) });
});
