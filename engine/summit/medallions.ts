import type { Capability, GameState } from "@/engine/summit/types";
import { avgRelationship, avgStress, charIds } from "@/engine/summit/world";

export type MedallionTier = "gold" | "emerald" | "azure" | "amber" | "crimson" | "prismatic";

export type MedallionIconId =
  "handshake" | "shield-check" | "compass" | "flame" | "crown" | "scale" | "sparkles" | "mountain";

export type MedallionDef = {
  id: string;
  title: string;
  subtitle: string;
  milestone: string;
  tier: MedallionTier;
  icon: MedallionIconId;
  cosmeticLabel: string;
  check: (s: GameState) => boolean;
};

const posEvidence = (s: GameState, cap: Capability) =>
  s.evidence.filter((e) => e.cap === cap && e.weight > 0).length;

const totalMeetings = (s: GameState) =>
  Object.values(s.chars).reduce((sum, c) => sum + c.meetings, 0);

const hasAnyFlag = (s: GameState, flags: string[]) => flags.some((f) => s.flags.includes(f));

export const MEDALLIONS: MedallionDef[] = [
  {
    id: "pathfinder",
    title: "First-Light Pathfinder",
    subtitle: "Early Momentum",
    milestone: "Complete your first chapter objective or reach Camp I.",
    tier: "azure",
    icon: "compass",
    cosmeticLabel: "Azure Horizon Rim",
    check: (s) => s.objectivesMet.length >= 1 || s.camp >= 1,
  },
  {
    id: "master_negotiator",
    title: "Master Negotiator",
    subtitle: "Executive Alignment",
    milestone:
      "Demonstrate constructive alignment (2+ communication observations, scope trade-off, or 2+ 1:1s) with Trust ≥ 65 and Capital ≥ 58.",
    tier: "gold",
    icon: "handshake",
    cosmeticLabel: "Aurelia Gold Crest",
    check: (s) =>
      s.metrics.trust >= 65 &&
      s.metrics.momentum >= 58 &&
      (posEvidence(s, "communication") >= 2 ||
        totalMeetings(s) >= 2 ||
        hasAnyFlag(s, ["scope_cut", "rebalanced", "shared_intel", "protected_team"])),
  },
  {
    id: "compliance_expert",
    title: "Compliance Expert",
    subtitle: "Governance & Integrity",
    milestone:
      "Uphold audit & safety rigor (proactive disclosure, compliance review, or 2+ integrity/risk observations) with zero concealments.",
    tier: "emerald",
    icon: "shield-check",
    cosmeticLabel: "Emerald Seal Ring",
    check: (s) =>
      !s.flags.includes("concealed") &&
      (hasAnyFlag(s, [
        "disclosed",
        "kavita_in_room",
        "kavita_audit_lead",
        "knows_compliance",
        "premortem",
        "gear_checked",
        "checked_sats",
        "probe_ready",
        "abort_ready",
      ]) ||
        posEvidence(s, "integrity") + posEvidence(s, "risk") >= 2),
  },
  {
    id: "trust_architect",
    title: "Trust Architect",
    subtitle: "Psychological Safety",
    milestone: "Lift Team Trust to 75+ or maintain average crew relationship ≥ 68 after Round 2.",
    tier: "azure",
    icon: "sparkles",
    cosmeticLabel: "Sapphire Filigree",
    check: (s) =>
      s.metrics.trust >= 75 ||
      (s.totalRounds >= 2 && avgRelationship(s) >= 68 && charIds(s).length > 0),
  },
  {
    id: "force_multiplier",
    title: "Force Multiplier",
    subtitle: "Empowered Ownership",
    milestone:
      "Complete a day plan with zero slipped jobs, or record 2+ positive delegation moves without slipping into hero mode.",
    tier: "amber",
    icon: "scale",
    cosmeticLabel: "Burnished Bronze Ring",
    check: (s) => {
      const cleanPlan = Object.values(s.plans ?? {}).some(
        (p) => p.results.length > 0 && p.results.every((r) => r.result !== "slip"),
      );
      return cleanPlan || (!s.flags.includes("hero_mode") && posEvidence(s, "delegation") >= 2);
    },
  },
  {
    id: "steady_helm",
    title: "Steady Helm",
    subtitle: "Composure Under Load",
    milestone: "Reach Round 4+ with every vital ≥ 55 and average team stress below 58.",
    tier: "emerald",
    icon: "mountain",
    cosmeticLabel: "Verdant Equilibrium",
    check: (s) =>
      s.totalRounds >= 4 &&
      s.metrics.trust >= 55 &&
      s.metrics.momentum >= 55 &&
      s.metrics.delivery >= 55 &&
      s.metrics.self >= 55 &&
      avgStress(s) < 58,
  },
  {
    id: "crisis_commander",
    title: "Crisis Commander",
    subtitle: "War Room Decisiveness",
    milestone: "Resolve a War Room crisis while keeping all four leadership vitals ≥ 50.",
    tier: "crimson",
    icon: "flame",
    cosmeticLabel: "Crimson Vanguard Halo",
    check: (s) =>
      Object.keys(s.crisisChoices).length >= 1 &&
      s.metrics.trust >= 50 &&
      s.metrics.momentum >= 50 &&
      s.metrics.delivery >= 50 &&
      s.metrics.self >= 50,
  },
  {
    id: "summit_sovereign",
    title: "Summit Sovereign",
    subtitle: "Full Mission Mastery",
    milestone: "Achieve a full-success mission verdict or complete 5+ chapter objectives.",
    tier: "prismatic",
    icon: "crown",
    cosmeticLabel: "Prismatic Crown Insignia",
    check: (s) => s.outcome === "summit" || s.objectivesMet.length >= 5,
  },
];

export const medallionById = (id: string | null | undefined): MedallionDef | undefined =>
  id ? MEDALLIONS.find((m) => m.id === id) : undefined;

/** Evaluates all milestone predicates against the current simulation state. */
export function evaluateMedallions(s: GameState): string[] {
  return MEDALLIONS.filter((m) => m.check(s)).map((m) => m.id);
}
