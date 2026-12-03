/**
 * A simple player for tests and load checks: from any state, the next sensible action
 * (first options, best-fit plan, cheapest playable card). Not used by the game itself.
 */
import { canAfford, cardById, chapterOf, crisisById, eventById, W, type GameAction } from "@/engine/summit/engine";
import type { GameState } from "@/engine/summit/types";

export function nextAction(s: GameState, pick = 0): GameAction | null {
  const w = W(s);
  const ch = chapterOf(s);
  switch (s.phase) {
    case "briefing":
      return { type: "BRIEFING_DONE" };
    case "setup": {
      const opts = w.leaderOptions ?? [];
      return { type: "SETUP_DONE", leader: opts[pick % Math.max(1, opts.length)]?.id };
    }
    case "baseline":
      return { type: "SET_BASELINE", ratings: { communication: 3, empathy: 4 } };
    case "chapter_intro":
      return { type: "BEGIN_CHAPTER" };
    case "plan": {
      const assign: Record<string, string> = {};
      const ids = w.characters.map((c) => c.id);
      ch.plan?.tasks.forEach((t, i) => (assign[t.id] = pick % 2 ? ids[(i + pick) % ids.length] : t.best));
      return { type: "SET_PLAN", assign, worry: null };
    }
    case "play": {
      if (s.activeEvent) {
        const e = eventById(s, s.activeEvent);
        const choices = e?.choices ?? [];
        return { type: "CHOOSE_EVENT", choiceId: choices[pick % Math.max(1, choices.length)]?.id ?? "" };
      }
      if (s.report) return { type: "DISMISS_REPORT" };
      const cards = s.hand.map((id) => cardById(s, id)).filter((c) => c && canAfford(s, c));
      if (cards.length) return { type: "PLAY_CARD", id: cards[pick % cards.length]!.id };
      if (s.redraws > 0) return { type: "REDRAW" };
      return null;
    }
    case "crisis": {
      if (s.report) return { type: "DISMISS_REPORT" };
      const open = ch.crises.find((id) => !s.crisisChoices[id]);
      if (!open) return { type: "LEAVE_WAR_ROOM" };
      const opts = crisisById(s, open)?.options ?? [];
      return { type: "RESOLVE_CRISIS", crisisId: open, optionId: opts[pick % Math.max(1, opts.length)]?.id ?? "" };
    }
    case "climax": {
      const cx = w.climax;
      const done = s.climaxCalls?.length ?? 0;
      if (cx && done < cx.beats.length) {
        const options = cx.beats[done].options ?? [];
        return { type: "CLIMAX_CALL", optionId: options[pick % Math.max(1, options.length)]?.id ?? null };
      }
      return { type: "CLIMAX_DONE" };
    }
    case "camp_reached":
      return { type: "CONTINUE_FROM_CAMP" };
    case "journal":
      return s.journal?.some((j) => j.chapter === s.chapter)
        ? { type: "JOURNAL_DONE" }
        : { type: "SAVE_JOURNAL", skipped: false, mood: "steady", change: "Listen first.", commitment: "Ask before deciding." };
    default:
      return null;
  }
}
