/**
 * 1:1 talks on the server (tent talks in the Summit, the private channel in Orbit): Claude plays
 * the character and reads how the leader's words landed. Without an API key, or when the call
 * fails, the offline replies answer instead, so the game never stalls on a conversation.
 *
 * Cost: the fixed instructions go in a cached system prompt (one cache entry per world, shared
 * by every player), effort is low, and the per-turn part stays small (last 8 exchanges).
 */
import "server-only";

import Anthropic from "@anthropic-ai/sdk";

import {
  TALK_SCHEMA,
  normaliseTags,
  runLocalHeuristicAnalysis,
  talkSystem,
  talkUser,
  type AgentAnalysisInput,
  type AgentAnalysisResult,
} from "@/engine/summit/talk";

export const TALK_MODEL = "claude-opus-5-5";

export const talkConfigured = () =>
  !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

let client: Anthropic | null = null;
const claude = () => (client ??= new Anthropic());

export type TalkUsage = { input: number; cached: number; output: number; ms: number; ok: boolean };
export type TalkReply = AgentAnalysisResult & { source: "ai" | "offline" };

const offline = (input: AgentAnalysisInput, ms = 0, ok = true) => ({
  reply: { ...runLocalHeuristicAnalysis(input), source: "offline" as const },
  usage: null as TalkUsage | null,
  ms,
  ok,
});

/** One turn: Claude's answer, or the offline one (`source` says which), plus token usage. */
export async function talkTurn(input: AgentAnalysisInput) {
  if (!talkConfigured()) return offline(input);
  const t0 = Date.now();
  try {
    const message = await claude().beta.messages.create({
      model: TALK_MODEL,
      max_tokens: 4000,
      // A conversation turn: quick and in character, not deep analysis.
      output_config: { effort: "low", format: { type: "json_schema", schema: TALK_SCHEMA } },
      // If a safety classifier declines, the API retries on a fallback model in the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: [
        { type: "text", text: talkSystem(input.worldContext), cache_control: { type: "ephemeral" } },
      ],
      messages: [{ role: "user", content: talkUser({ ...input, conversationHistory: input.conversationHistory.slice(-16) }) }],
    });
    const usage: TalkUsage = {
      input: message.usage.input_tokens + (message.usage.cache_creation_input_tokens ?? 0),
      cached: message.usage.cache_read_input_tokens ?? 0,
      output: message.usage.output_tokens,
      ms: Date.now() - t0,
      ok: message.stop_reason !== "refusal" && message.stop_reason !== "max_tokens",
    };
    if (!usage.ok) return { ...offline(input, usage.ms, false), usage };
    const raw = message.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    const parsed = JSON.parse(raw) as AgentAnalysisResult;
    const reply: TalkReply = {
      ...parsed,
      psychologicalTags: normaliseTags(parsed.psychologicalTags).slice(0, 4),
      source: "ai",
    };
    return { reply, usage, ms: usage.ms, ok: true };
  } catch (err) {
    if (err instanceof Anthropic.APIError) console.error("Talk AI failed:", err.status, err.message);
    else if (!(err instanceof SyntaxError)) throw err;
    return offline(input, Date.now() - t0, false);
  }
}
