/**
 * Tent talk in the browser: each turn goes to the server, which asks Claude for the climber's
 * reply and how the leader's words landed. When the server can't answer (offline, no AI set
 * up), the game carries on with the offline replies from the engine.
 */
import {
  runLocalHeuristicAnalysis,
  type AgentAnalysisInput,
  type AgentAnalysisResult,
} from "@/engine/summit/talk";

export type { AgentAnalysisInput, AgentAnalysisResult, AgentPsychologicalTag } from "@/engine/summit/talk";

export async function analyzeAndRespondWithAgent(input: AgentAnalysisInput): Promise<AgentAnalysisResult> {
  try {
    const res = await fetch("/api/summit/talk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input }),
    });
    if (res.ok) {
      const data = (await res.json()) as Partial<AgentAnalysisResult>;
      if (data.characterReply && data.psychologicalTags) return data as AgentAnalysisResult;
    }
  } catch {
    /* offline: the offline replies below */
  }
  return runLocalHeuristicAnalysis(input);
}
