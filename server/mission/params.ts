import "server-only";

import { isMissionGame, type MissionGame } from "@/engine/summit/sync";
import { HttpError } from "@/server/grove/errors";

/** The game named in the URL, or a 404. */
export function gameParam(v: string | undefined): MissionGame {
  if (!isMissionGame(v)) throw new HttpError(404, "No such game.");
  return v;
}
