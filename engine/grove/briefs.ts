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
      "The loud ones are easy to find. The quiet ones are hiding around the edge of the glade — and will only speak if they feel safe.",
    ],
    goal: "Find the three quiet mushrooms hiding around the glade, then get all five to share what they know.",
    how: [
      [
        "Move",
        "WASD or arrow keys, or click where you want to go. Q and E turn the camera.",
      ],
      [
        "Search",
        "Walk around the edge of the glade. Look behind logs, rocks and the tree.",
      ],
      ["Invite", "Walk up to a mushroom until its name lights up, then hold Space (or press and hold it)."],
      ["Reply", "Choose how you answer what it says. Keys 1–5 work too."],
      [
        "Repair",
        "Shut someone down and they go quiet for a while. Come back and try again.",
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
      "The warning was heard: the Old Pool must be protected. Follow the path north to it. Two root systems are knotted around it, each claiming all of its water.",
      "Chanterelle leads the east roots. Bracket leads the west. While they fight, rot spreads from the knot toward the pool.",
    ],
    goal: "Find out what each side really needs, then propose an accord that works for both.",
    how: [
      ["Talk", "Walk to Chanterelle or Bracket and hold Space."],
      [
        "Ask about needs",
        "Their demand is not their need. Ask what they need, and why.",
      ],
      [
        "Watch the rot",
        "Attacking, splitting it fast or walking away makes the rot jump.",
      ],
      ["Propose", "Once both have shared a need, propose an accord."],
    ],
  },
  4: {
    name: "Spore Logic",
    skill: "Problem solving",
    story: [
      "The knot is settled, but the rot is still growing. Everyone has a theory. Nobody has the whole picture.",
      "Each mushroom holds one piece of information. The clues from the council are yours already — if they shared them.",
    ],
    goal: "Find the true cause of the rot, using as few tests as you can.",
    how: [
      [
        "Search",
        "Walk through the hollow. Anything odd — water, stones, stumps — walk up to it to look.",
      ],
      [
        "Ask",
        "Hold each mushroom to ask what it has seen. More voices, better information.",
      ],
      [
        "Hear everyone",
        "Some won't share unless you ask the whole grove. It costs a test.",
      ],
      ["Pick three", "On the clue board, choose the three likeliest causes."],
      [
        "Test small",
        "Small tests are safe. Big tests are bold, and hurt if you're wrong.",
      ],
    ],
  },
  5: {
    name: "Heartwood Accord",
    skill: "Everything together",
    story: [
      "The Long Dark is coming. The grove has one chance to wake the Heartwood.",
      "Four things must happen, all at once. Mushrooms who trust you will hold back the dark without being asked. Everything you did before counts now.",
    ],
    goal: "Route the water, settle the flare-up, send the final message and hear the quietest voice — before the dark arrives.",
    how: [
      [
        "Four tasks",
        "Each waits at a mushroom. Walk there and hold Space.",
      ],
      [
        "The dark",
        "It moves all the time. Good calls push it back; bad ones bring it closer.",
      ],
      [
        "Your energy",
        "Every call costs energy. A worn-out Elder can still win — just not well.",
      ],
      [
        "Celebrate",
        "Once, you can pause to thank the grove. It costs a little time.",
      ],
    ],
  },
};
