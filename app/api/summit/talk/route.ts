/**
 * POST /api/summit/talk { input }: one turn of a Summit Window tent talk. Claude plays the
 * climber when ANTHROPIC_API_KEY is set; otherwise (or on failure) the offline replies answer.
 * The reply says which with `source: "ai" | "offline"`.
 */
import { HttpError, body, json, openHandler } from "@/server/grove/http";
import { cleanTalkInput, talkTurn } from "@/server/summit/talk";

export const POST = openHandler(async (req) => {
  const b = await body<{ input?: unknown }>(req);
  const input = cleanTalkInput(b.input);
  if (!input) throw new HttpError(400, "Send { input } with the leader's message.");
  return json(await talkTurn(input));
});
