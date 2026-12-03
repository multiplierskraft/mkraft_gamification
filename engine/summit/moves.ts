/**
 * The leadership moves offered in every 1:1 (tent talk / private channel). They live in the
 * engine so the server can look a move up by id instead of trusting the browser's effects.
 */
import type { Metrics } from "@/engine/summit/types";

export type ConversationMove = {
  id: string;
  label: string;
  hint: string;
  text: string;
  effects: Partial<Metrics>;
};

/** Leadership moves available in any conversation. The AI reads the words; the engine scores the behaviour. */
export const MOVES: ConversationMove[] = [
  {
    id: "worry",
    label: "Ask what's worrying them",
    hint: "Open",
    text: "Before we get into plans — what's worrying you right now? I'd rather hear it from you than find out later.",
    effects: { trust: 2, delivery: 1 },
  },
  {
    id: "know",
    label: "Ask what they know",
    hint: "Diagnose",
    text: "What do you know about our situation that the rest of us might not?",
    effects: { delivery: 2 },
  },
  {
    id: "recognise",
    label: "Recognise their effort",
    hint: "Appreciate",
    text: "I've seen how much you've been carrying lately. Thank you — it hasn't gone unnoticed.",
    effects: { trust: 2, self: 1 },
  },
  {
    id: "recommend",
    label: "Ask for their call",
    hint: "Coach",
    text: "If it were your call, what would you do next — and what would make you change your mind?",
    effects: { delivery: 1, trust: 1 },
  },
  {
    id: "push",
    label: "Push for commitment",
    hint: "Direct",
    text: "We don't have time to debate this. I need you to commit to the plan and make it work.",
    effects: { momentum: 2, trust: -2 },
  },
];

export const moveById = (id: string | undefined) => MOVES.find((m) => m.id === id);
