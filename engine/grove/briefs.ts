/**
 * What each level's opening brief says: name, skill, story, goal and the how-to cards.
 * Words only, so they can come from the database (see text.ts).
 */
export type Brief = {
  name: string;
  skill: string;
  story: string[];
  goal: string;
  how: [string, string][];
};

export const BRIEFS: Record<number, Brief> = {
  1: {
    name: "Safe Soil: The Grove Council",
    skill: "Psychological safety",
    story: [
      "Today the grove meets in council. Each of the five mushrooms knows something the grove needs.",
      "The loud ones are easy to find. The quiet ones are hiding out in the forest around the glade, and will only speak if they feel safe.",
    ],
    goal: "Find the three quiet mushrooms hiding in the forest around the glade, then get all five to share what they know.",
    how: [
      [
        "Move",
        "WASD or arrow keys, or click where you want to go. Q and E turn the camera.",
      ],
      [
        "Search",
        "Leave the glade and search the forest around it. They hide well: you have to walk right up to them.",
      ],
      ["Invite", "Walk up to a mushroom until its name lights up, then hold Space (or press and hold it)."],
      ["Reply", "Choose how you answer what it says. Keys 1–5 work too."],
      [
        "No second chances",
        "Once you start a conversation you have to answer. Shut someone down and they stay silent for the rest of the council.",
      ],
    ],
  },
  2: {
    name: "Signal Roots",
    skill: "Communication",
    story: [
      "Morel has seen where the rot began. The Heartwood must hear it before dark — and the warning must travel through Whispering Roots, mushroom to mushroom.",
      "Each mushroom passes the warning on in its own words. Some will get it wrong. Those who don't trust you yet won't ask; they'll guess.",
    ],
    goal: "Get the warning to the Heartwood meaning exactly what Morel said.",
    how: [
      ["Listen", "Walk to Morel and hold Space to hear the warning."],
      [
        "Carry it",
        "Walk through the valley to each mushroom in turn. The map shows the next one.",
      ],
      [
        "Send",
        "At each mushroom, choose how to say it. Plain words travel best.",
      ],
      ["Check", "Each one says back what it heard. Confirm it, or correct it."],
      [
        "Close the loop",
        "Correcting a wrong echo stops the mistake. Correcting a right one costs trust.",
      ],
    ],
  },
  3: {
    name: "Knot & Rot",
    skill: "Conflict",
    story: [
      "Two mushrooms are fighting over the Old Pool. Chanterelle, for the east roots, says: “We need the whole pool.” Bracket, for the west roots, says: “The pool is ours. It always has been.” They can't both have all of it.",
      "While they argue, rot spreads from their tangled roots toward the pool. If it reaches the pool, the level is over.",
    ],
    goal: "Understand both sides, then settle their disagreement with an accord that works for both.",
    how: [
      [
        "1. Hear both sides",
        "Walk to Chanterelle (east bank) and Bracket (west bank) and hold Space. Each starts with what it demands.",
      ],
      [
        "2. Ask why",
        "A demand isn't a need. Ask each side what it needs, and why. Each has two needs: keep asking until you've heard both.",
      ],
      [
        "3. Stay curious",
        "Taking sides, rushing a split or walking away makes the rot jump closer, and that side closes off for good: it won't tell you anything more.",
      ],
      [
        "4. Propose an accord",
        "When you know what both sides need, press “Propose an accord”. Only a deal that meets both sides' needs untangles the knot.",
      ],
    ],
  },
  4: {
    name: "Spore Logic",
    skill: "Problem solving",
    story: [
      "The rot is still spreading, and everyone has a different theory. Your job is to find out what is really causing it.",
      "Work like a detective: collect the evidence first, then decide what you think the cause is, then test it.",
    ],
    goal: "Find the true cause of the rot, using as few tests as you can.",
    how: [
      [
        "1. Collect evidence",
        "Search the hollow and its edges: things worth a closer look show up once you are near. Hold Space next to each mushroom to ask what it has seen. Clues from Level 1 are already in your list.",
      ],
      [
        "2. Choose your hypotheses",
        "The clue board opens once every clue is collected. There, pick up to three possible causes. Each card shows which of your clues point to it: pick the ones the evidence supports. Once you start testing, your picks are final.",
      ],
      [
        "3. Test",
        "Test one hypothesis at a time. A small test is safe; a big test is bold but hurts the Heartwood if you're wrong. The right cause stops the rot.",
      ],
      [
        "Missing evidence?",
        "Mushrooms that don't trust you keep quiet. Asking the whole grove “Who has something we haven't heard?” makes everyone share, but uses one test.",
      ],
    ],
  },
  5: {
    name: "Heartwood Accord",
    skill: "Everything together",
    story: [
      "The Long Dark is coming, and this is the grove's one chance to wake the Heartwood. It wakes only if four things happen before the dark arrives: water reaches its roots, the grove stops fighting, everyone starts on the same signal, and the quietest voice is heard.",
      "Everything you did before counts now. Mushrooms who trust you hold the dark back. The accord at the pool and the cause you found decide how sure the water's path is. A clear warning in Level 2 opened a faster root for your signal.",
    ],
    goal: "Get the water to the Heartwood, settle the last flare-up, send the final signal and hear the quietest voice, before the Long Dark arrives.",
    how: [
      [
        "Four tasks",
        "Each waits with one mushroom: the water with Bracket, the flare-up with Puffball, the signal with Chanterelle, the quiet voice with Morel. Walk there and hold Space.",
      ],
      [
        "The dark",
        "The clock shows how long until it arrives. Good calls push it back; poor ones bring it closer.",
      ],
      [
        "Your energy",
        "Every call costs energy. A worn-out Elder can still win, but the dark moves faster.",
      ],
      [
        "Celebrate",
        "Once, you can pause to thank the grove. It gives back energy and costs a little time.",
      ],
    ],
  },
};
