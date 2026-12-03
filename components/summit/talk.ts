/**
 * 1:1 talks in the browser: each message goes through the player's server run, where Claude
 * answers as the character from the server's own records. Without a server run (no database,
 * offline) or when the call fails, the offline replies from the engine answer instead.
 */
import { missionSync } from "@/components/summit/sync";
import {
  runLocalHeuristicAnalysis,
  type AgentAnalysisInput,
  type AgentAnalysisResult,
} from "@/engine/summit/talk";

export type { AgentAnalysisInput, AgentAnalysisResult, AgentPsychologicalTag } from "@/engine/summit/talk";

export async function analyzeAndRespondWithAgent(
  input: AgentAnalysisInput,
): Promise<AgentAnalysisResult & { talkTurnId?: string }> {
  const r = await missionSync.talk(input.memberId, input.userMessage);
  return r ?? runLocalHeuristicAnalysis(input);
}
