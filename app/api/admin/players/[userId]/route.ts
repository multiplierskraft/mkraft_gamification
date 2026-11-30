/** PATCH /api/admin/players/:userId { displayName }: rename (e.g. an unsuitable name). */
import { adminHandler, renamePlayer } from "@/server/grove/admin";
import { body, json, uuidParam } from "@/server/grove/http";

export const PATCH = adminHandler<{ userId: string }>(async (req, p) =>
  json(await renamePlayer(uuidParam(p.userId), await body(req))),
);
