/**
 * Shared game types. Only what the Grove needs today; the other worlds of the original
 * Aarohan app (missions, kingdoms) add their types here when they move across.
 */
export type Capability =
  | "empathy"
  | "coaching"
  | "strategy"
  | "delegation"
  | "communication"
  | "risk"
  | "integrity"
  | "resilience"
  // Trained in the Grove (Mycelia).
  | "safety"
  | "conflict"
  | "problemSolving";

/** How strong a skill reads, from a 0–100 score. */
export type SkillLevel = "Strong" | "Solid" | "Developing" | "Emerging" | "Not observed";
