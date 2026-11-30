/** GET / PUT /api/me/preferences: sound and graphics settings. */
import { getPreferences, putPreferences } from "@/server/grove/actions";
import { body, handler, json } from "@/server/grove/http";

export const GET = handler(async (_req, me) => json(await getPreferences(me)));

export const PUT = handler(async (req, me) => json(await putPreferences(me, await body(req))));
