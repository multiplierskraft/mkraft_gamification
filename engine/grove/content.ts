/**
 * Words the browser and the server both need: the Spore Log questions and each level's lesson
 * for work. Seeded into the database as content version 1 (scripts/seed-content.ts).
 */
export const SPORE_LOG: Record<number, { question: string; help: string }> = {
  1: {
    question: "When did you make it safe for someone to disagree?",
    help: "Think of today's council, or a real meeting at work, in class or in a group project. What did you do, or what could you have done?",
  },
  2: {
    question: "Where did I assume understanding instead of checking it?",
    help: "Think of the relay, or a message you sent (at work, at college or in a group chat) that came back changed.",
  },
  3: {
    question: "What conflict did I avoid or inflame? What would curiosity have looked like?",
    help: "Think of the knot, or a real disagreement you'd handle differently now.",
  },
  4: {
    question: "Whose information did I overlook? How did I invite different thinking?",
    help: "Think of the clue board, or a real problem you tried to solve with too few voices.",
  },
  5: {
    question:
      "What did we achieve together that no one could alone? What will I take with me?",
    help: "This is the last entry. Write one thing you'll try this week, wherever you work or study.",
  },
};

/** What each level teaches, said plainly for the way back to work. */
export const LESSON: Record<number, string> = {
  1: "People share what they know when it's safe to. Make room for quiet voices and stay curious, not judging.",
  2: "A message is what was heard, not what was said. Use plain words, and check what landed.",
  3: "Behind every position is a need. Ask what each side needs before you suggest a fix.",
  4: "Gather information from everyone, test small and safe, and let the evidence pick the cause.",
  5: "Under pressure, lead the team you've built. Trust and clear roles carry the load.",
};
