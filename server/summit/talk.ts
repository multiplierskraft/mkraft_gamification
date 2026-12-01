/**
 * Tent talk on the server: Claude plays the climber and reads how the leader's words landed.
 * Without an API key (or when the call fails), the offline replies answer instead, so the game
 * never stalls on a conversation.
 */
import "server-only";

import Anthropic from "@anthropic-ai/sdk";

import {
  TALK_SCHEMA,
  normaliseTags,
  runLocalHeuristicAnalysis,
  talkPrompt,
  type AgentAnalysisInput,
  type AgentAnalysisResult,
} from "@/engine/summit/talk";

const MODEL = "claude-opus-5-5";

export const talkConfigured = () =>
  !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN);

let client: Anthropic | null = null;
const claude = () => (client ??= new Anthropic());

const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

/** Only what a turn needs, cut to sensible sizes: the request comes from the browser. */
export function cleanTalkInput(raw: unknown): AgentAnalysisInput | null {
  const r = (raw ?? {}) as Record<string, unknown>;
  const userMessage = text(r.userMessage, 1200).trim();
  if (!userMessage) return null;
  const history = Array.isArray(r.conversationHistory) ? r.conversationHistory.slice(-16) : [];
  const fb = r.fallbackLines as Record<string, unknown> | undefined;
  return {
    memberId: text(r.memberId, 40),
    memberName: text(r.memberName, 40),
    memberRole: text(r.memberRole, 80),
    memberMood: text(r.memberMood, 60),
    stressLevel: num(r.stressLevel),
    relationship: num(r.relationship),
    needs: text(r.needs, 400),
    stressors: text(r.stressors, 400),
    communicationStyle: text(r.communicationStyle, 400),
    theme: text(r.theme, 400),
    userMessage,
    conversationHistory: history
      .map((h) => h as { from?: unknown; text?: unknown })
      .filter((h) => h.from === "you" || h.from === "them")
      .map((h) => ({ from: h.from as "you" | "them", text: text(h.text, 1200) })),
    worldContext: text(r.worldContext, 600) || undefined,
    fallbackLines: fb
      ? {
          probe: text(fb.probe, 400),
          warm: text(fb.warm, 400),
          blame: text(fb.blame, 400),
          neutral: text(fb.neutral, 400),
        }
      : undefined,
  };
}

/** One turn: Claude's answer, or the offline one. `source` says which. */
export async function talkTurn(
  input: AgentAnalysisInput,
): Promise<AgentAnalysisResult & { source: "ai" | "offline" }> {
  if (!talkConfigured()) return { ...runLocalHeuristicAnalysis(input), source: "offline" };
  try {
    const message = await claude().beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      // A conversation turn: quick and in character, not deep analysis.
      output_config: { effort: "low", format: { type: "json_schema", schema: TALK_SCHEMA } },
      // If a safety classifier declines, the API retries on a fallback model in the same call.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages: [{ role: "user", content: talkPrompt(input) }],
    });
    if (message.stop_reason === "refusal" || message.stop_reason === "max_tokens")
      return { ...runLocalHeuristicAnalysis(input), source: "offline" };
    const raw = message.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    const parsed = JSON.parse(raw) as AgentAnalysisResult;
    return {
      ...parsed,
      // Keep the game's own limits whatever comes back.
      stressDelta: Math.max(-20, Math.min(20, Math.round(parsed.stressDelta))),
      trustDelta: Math.max(-15, Math.min(15, Math.round(parsed.trustDelta))),
      psychologicalTags: normaliseTags(parsed.psychologicalTags),
      source: "ai",
    };
  } catch (err) {
    if (err instanceof Anthropic.APIError) console.error("Tent talk AI failed:", err.status, err.message);
    else if (!(err instanceof SyntaxError)) throw err;
    return { ...runLocalHeuristicAnalysis(input), source: "offline" };
  }
}
