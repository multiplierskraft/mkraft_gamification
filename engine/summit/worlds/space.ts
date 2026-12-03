import type {
  Card,
  Chapter,
  CharacterDef,
  Crisis,
  GameEvent,
  GameState,
  LeaderOption,
  Metrics,
  Outcome,
} from "@/engine/summit/types";
import {
  CAMP_ALTITUDE,
  charIds,
  clampProgress,
  genericCrisisEvidence,
  withBackers,
  type Duties,
  type World,
} from "@/engine/summit/world";
import { SPACE_CLIMAX, SPACE_MOVES, SPACE_PLANS } from "@/engine/summit/worlds/space-plans";

/**
 * World C — "Orbital Horizon" (Space Expedition), solo mode.
 * The player is the Commander; four AI crew each own a domain and hold information the others don't.
 * Built for later multiplayer: every role, secret and decision right maps to a human seat.
 * Data only — rules live in engine.ts.
 */

const START: Metrics = { trust: 60, momentum: 78, delivery: 55, self: 66 };

const has = (s: GameState, f: string) => s.flags.includes(f);
const met = (s: GameState, id: string) => (s.chars[id]?.meetings ?? 0) > 0;

// ─────────────────────────────────────────────────────────────── Crew

const CHARACTERS: CharacterDef[] = [
  {
    id: "tomas",
    name: "Tomas Reyes",
    role: "Systems Engineer",
    initials: "TR",
    color: "#56b6c2",
    relationship: 58,
    stress: 55,
    confidence: 80,
    mood: "Focused",
    recent: "Has been checking the ship's systems for nineteen hours straight.",
    motivation: "A ship that holds together",
    communicationStyle: "Technical and blunt. Hates vague answers.",
    needs: "Time, and a clear limit on how much power he can use",
    stressors: "Being asked for guarantees he can't give",
    coachingTip: "Ask how sure he is, not for a yes or no. Then he can tell you the truth.",
    hidden:
      "Power is falling almost twice as fast as the dashboard shows. He's been quietly moving power around to hide this while he looks for a fix.",
    lines: {
      probe:
        "The dashboard says seventy-eight percent. But we're losing power almost twice as fast as it shows. I've been moving power around to buy time.",
      warm: "Thanks for asking me straight. Most people want the good number, not the real one.",
      blame:
        "I've kept this ship running with patched cables for nineteen hours. Don't make this about me.",
      neutral:
        "Main power is stable for now. Tell me how much power I can use, and I'll give you a plan.",
    },
  },
  {
    id: "mei",
    name: "Dr. Mei Lin",
    role: "Science Lead",
    initials: "ML",
    color: "#c678dd",
    relationship: 64,
    stress: 42,
    confidence: 86,
    mood: "Eager",
    recent: "Hasn't stopped looking at the signal data since it appeared.",
    motivation: "The discovery this mission was built for",
    communicationStyle: "Passionate and persuasive. Plays down risk.",
    needs: "To know the Commander cares about the science",
    stressors: "Hearing 'not now' without a reason",
    coachingTip:
      "Separate what the signal is worth from what chasing it costs. Ask her to put a number on both.",
    hidden:
      "The signal repeats every 11.2 minutes. It may not be natural. To find out, she would use a lot of the spare power kept to get home.",
    lines: {
      probe:
        "It repeats every eleven point two minutes. Nature doesn't repeat that exactly. We might be the first people ever to hear this.",
      warm: "Thank you. I know I sound obsessed. It's because this is why I'm here.",
      blame: "So the science is the problem now? We flew forty-one days for this.",
      neutral:
        "The science instruments can keep recording on low power. Just don't switch them off.",
    },
  },
  {
    id: "kofi",
    name: "Dr. Kofi Mensah",
    role: "Medical Officer",
    initials: "KM",
    color: "#e06c75",
    relationship: 66,
    stress: 38,
    confidence: 74,
    mood: "Watchful",
    recent: "Quietly moved his medical bed next to engineering.",
    motivation: "Everyone comes home",
    communicationStyle: "Calm and careful with facts. Waits to be asked before speaking up.",
    needs: "The power to take someone off duty for medical reasons",
    stressors: "Crew who hide that they're ill; being overruled on safety",
    coachingTip: "Ask him early. He waits to be asked, and by then it's often too late.",
    hidden:
      "Tomas is getting ill from breathing too much CO₂ (bad air). His repair numbers may be less reliable than he thinks. He's hiding it.",
    lines: {
      probe:
        "Tomas's CO₂ levels are slowly rising, and he sleeps three hours a night. I'd double-check his repair decisions.",
      warm: "I appreciate you asking before something breaks. That's rare on a ship this tired.",
      blame: "I raise concerns. If they're ignored, that isn't a medical failure.",
      neutral:
        "Crew health checks are normal. Sleep is the problem. Everyone is getting four hours.",
    },
  },
  {
    id: "sana",
    name: "Sana Qureshi",
    role: "Communications Officer",
    initials: "SQ",
    color: "#e5c07b",
    relationship: 60,
    stress: 50,
    confidence: 70,
    mood: "Guarded",
    recent: "Has had three private calls with Mission Control today.",
    motivation: "Information people can trust",
    communicationStyle: "Exact and polite. Keeps private what people tell her.",
    needs: "To know clearly what she can share, and with whom",
    stressors: "Being asked to bend the truth",
    coachingTip: "Ask what she's been told not to say — and make it safe for her to say it.",
    hidden:
      "Mission Control hasn't confirmed the signal is natural. They asked her not to share that with the crew.",
    lines: {
      probe:
        "Mission Control asked me not to tell the crew something. They don't know if the signal is natural. Neither do we.",
      warm: "Thank you. It's been lonely being the only one who knows what Mission Control is really saying.",
      blame: "I pass on what I'm told. If you want different orders, ask Mission Control, not me.",
      neutral:
        "Next contact with Earth in forty minutes. Tell me what to send and I'll make it clear.",
    },
  },
];

const LEADERS: LeaderOption[] = [
  {
    id: "veteran",
    name: "The Veteran Pilot",
    tagline: "Twenty years of flight hours.",
    trait: "The crew trusts you from the first minute — and challenges you less.",
    trains: "Asking for disagreement when nobody offers it.",
    effects: { trust: 6 },
    chars: {
      tomas: { relationship: 6 },
      mei: { relationship: 6 },
      kofi: { relationship: 6 },
      sana: { relationship: 6 },
    },
  },
  {
    id: "rookie",
    name: "The First-time Commander",
    tagline: "Your first command. Everyone knows it.",
    trait: "The crew has doubts about you. Trust has to be earned.",
    trains: "Leading before people respect your title — like a new manager.",
    effects: { trust: -6, self: 4 },
    chars: {
      tomas: { relationship: -6 },
      mei: { relationship: -6 },
      kofi: { relationship: -6 },
      sana: { relationship: -6 },
    },
  },
  {
    id: "scientist",
    name: "The Scientist-turned-Commander",
    tagline: "You won the funding for this mission.",
    trait: "Mei trusts you. Tomas doubts you.",
    trains: "Leading a split team fairly.",
    chars: { mei: { relationship: 12 }, tomas: { relationship: -10, stress: 4 } },
  },
];

// ─────────────────────────────────────────────────────────────── Chapters

const STAGES = [
  "Relay station",
  "Ship stable",
  "Strange signal",
  "Solar storm (no contact)",
  "Research target",
  "Flight home",
];

const CHAPTERS: Chapter[] = [
  {
    index: 0,
    focus: ["risk", "delegation"],
    camp: STAGES[1],
    codename: "Stabilise",
    title: "Make the Ship Safe",
    day: "Day 1 · Make the Ship Safe",
    startClock: 6 * 60,
    deadlineClock: 16 * 60,
    rounds: 3,
    tokens: 3,
    weather: 0.3,
    brief: [
      "You command the research ship ORBITAL HORIZON, forty-one days from Earth. Six hours ago, a tiny space rock hit the ship. Power systems are now failing one by one.",
      "On the bridge, the dashboard says power is steady at seventy-eight percent. Tomas, the engineer, hasn't said if he believes it.",
      "The ship is still damaged. Your job: make it safe, protect the crew, and decide what to fix first.",
    ],
    stakes: "Make the ship safe first. What you choose to save shows the crew what you value.",
    crises: ["xs_triage"],
    objectives: [
      {
        id: "s_o1_meet",
        label: "Talk privately with two crew members",
        progress: (s) => clampProgress(charIds(s).filter((id) => met(s, id)).length, 2),
        reward: "+4 Trust",
      },
      {
        id: "s_o1_power",
        label: "Get the real power numbers",
        progress: (s) => [has(s, "knows_power") || met(s, "tomas") ? 1 : 0, 1],
        reward: "+3 Integrity",
      },
      {
        id: "s_o1_reserve",
        label: "End the day with Power ≥ 50",
        progress: (s) => [s.metrics.momentum >= 50 ? 1 : 0, 1],
        reward: "+3 Power",
      },
    ],
    practice: "Don't just trust the dashboard. Ask the person who works on the system.",
  },
  {
    index: 1,
    focus: ["communication", "strategy"],
    camp: STAGES[2],
    codename: "Signal",
    title: "The Signal",
    day: "Day 2 · The Signal",
    startClock: 8 * 60,
    deadlineClock: 18 * 60,
    rounds: 3,
    tokens: 3,
    weather: 0.35,
    brief: [
      "At 03:12 last night, the ship's antenna picked up a strange, repeating signal. It comes from about 60 million km off our route.",
      "On board, Mei hasn't slept. Sana has been on a private call with Mission Control for an hour. Tomas says a detour costs power you may not have.",
      "Flying to the signal could lead to a huge discovery. Or it could use up the spare power kept to get home.",
    ],
    stakes: "One crew member argues for curiosity. Another argues for caution.",
    crises: ["xs_signal"],
    objectives: [
      {
        id: "s_o2_both",
        label: "Hear both Mei and Tomas before deciding",
        progress: (s) =>
          clampProgress(
            (has(s, "heard_mei") || met(s, "mei") ? 1 : 0) +
              (has(s, "heard_tomas") || met(s, "tomas") ? 1 : 0),
            2,
          ),
        reward: "+4 Integrity",
      },
      {
        id: "s_o2_mc",
        label: "Find out what Mission Control really said",
        progress: (s) => [has(s, "knows_mc") || met(s, "sana") ? 1 : 0, 1],
        reward: "+3 Trust",
      },
      {
        id: "s_o2_focus",
        label: "Keep Commander Focus ≥ 45",
        progress: (s) => [s.metrics.self >= 45 ? 1 : 0, 1],
        reward: "+4 Focus",
      },
    ],
    practice: "When two experts disagree, ask each one to explain the other's side.",
  },
  {
    index: 2,
    focus: ["resilience", "coaching"],
    camp: STAGES[3],
    codename: "Solar",
    title: "Solar Storm",
    day: "Day 3 · Solar Storm",
    startClock: 5 * 60,
    deadlineClock: 14 * 60,
    rounds: 3,
    tokens: 3,
    weather: 0.75,
    brief: [
      "A solar storm, a huge burst of radiation from the Sun, hits in eight hours. Then contact with Earth is cut for thirty hours.",
      "As you prepare, three systems want the same power: the shields, the science instruments and life support (air and heat).",
      "Once the storm hits, there is no one above you to call. You decide alone.",
    ],
    stakes: "With no contact with Earth, you can lead only as well as the crew trusts you.",
    crises: ["xs_shields", "xs_blackout"],
    objectives: [
      {
        id: "s_o3_intel",
        label: "Share everyone's information before contact is lost",
        progress: (s) => [has(s, "shared_intel") ? 1 : 0, 1],
        reward: "+4 Integrity",
      },
      {
        id: "s_o3_talk",
        label: "Hold one private conversation during the storm",
        progress: (s) => clampProgress(s.meetingsThisChapter.length, 1),
        reward: "+4 Trust",
      },
      {
        id: "s_o3_alone",
        label: "Don't try to handle the storm alone",
        progress: (s) => [has(s, "hero_mode") ? 0 : 1, 1],
        reward: "+3 Focus",
      },
    ],
    practice:
      "Before contact is lost, make sure everyone shares what they know. Don't keep it all in one head — especially yours.",
  },
  {
    index: 3,
    focus: ["empathy", "integrity"],
    camp: STAGES[4],
    codename: "Medical",
    title: "Medical Emergency",
    day: "Day 4 · Medical Emergency",
    startClock: 7 * 60,
    deadlineClock: 15 * 60,
    rounds: 3,
    tokens: 3,
    weather: 0.6,
    brief: [
      "Tomas collapsed in engineering at 06:40. Kofi says it's CO₂ poisoning from bad air. He has hidden feeling ill for two days.",
      "Meanwhile, the research target comes into range in seven hours. It won't come back for eleven years.",
      "In the medical bay, Kofi needs power and wants Tomas off duty. But the ship needs its engineer.",
    ],
    stakes: "One person's health against a chance that comes once in eleven years.",
    crises: ["xs_medical"],
    objectives: [
      {
        id: "s_o4_medic",
        label: "Let the doctor make the medical decisions",
        progress: (s) => [has(s, "medic_authority") || has(s, "checked_crew") ? 1 : 0, 1],
        reward: "+5 Integrity",
      },
      {
        id: "s_o4_cover",
        label: "Cover Tomas's duties without overloading anyone else",
        progress: (s) => [has(s, "delegated_today") ? 1 : 0, 1],
        reward: "+3 Trust",
      },
      {
        id: "s_o4_honest",
        label: "Hide nothing from the crew or Mission Control",
        progress: (s) => [has(s, "concealed") ? 0 : 1, 1],
        reward: "+3 Focus",
      },
    ],
    practice:
      "The most valuable information is what someone is hiding. Make it safe for them to share it.",
  },
  {
    index: 4,
    focus: ["strategy", "communication"],
    camp: STAGES[5],
    codename: "Final",
    title: "Final Decision",
    day: "Day 5 · Final Decision",
    startClock: 9 * 60,
    deadlineClock: 15 * 60,
    rounds: 3,
    tokens: 3,
    weather: 0.5,
    brief: [
      "The chance to head home opens in six hours and closes in ten. After that, there isn't enough fuel to get home.",
      "It is the last day. Now everything counts: the power you used, the trust you built, what people told you.",
      "On the bridge, the crew waits for your choice: go on, change the goal, turn back now, or try a risky plan.",
    ],
    stakes: "Getting home is a must. Everything else is a choice.",
    crises: ["xs_final"],
    objectives: [
      {
        id: "s_o5_dissent",
        label: "Ask for disagreement before the final decision",
        progress: (s) => [has(s, "heard_dissent") || has(s, "premortem") ? 1 : 0, 1],
        reward: "+4 Integrity",
      },
      {
        id: "s_o5_credit",
        label: "Give the crew credit",
        progress: (s) => [has(s, "thanked_team") || has(s, "shared_credit") ? 1 : 0, 1],
        reward: "+4 Trust",
      },
      {
        id: "s_o5_all",
        label: "Every crew relationship at 50 or higher",
        progress: (s) =>
          clampProgress(charIds(s).filter((id) => s.chars[id].relationship >= 50).length, 4),
        reward: "+5 Power",
      },
    ],
    practice: "Decide with the crew. Take responsibility alone.",
  },
];

const OBJECTIVE_REWARDS: Record<string, Partial<Metrics>> = {
  s_o1_meet: { trust: 4 },
  s_o1_power: { delivery: 3 },
  s_o1_reserve: { momentum: 3 },
  s_o2_both: { delivery: 4 },
  s_o2_mc: { trust: 3 },
  s_o2_focus: { self: 4 },
  s_o3_intel: { delivery: 4 },
  s_o3_talk: { trust: 4 },
  s_o3_alone: { self: 3 },
  s_o4_medic: { delivery: 5 },
  s_o4_cover: { trust: 3 },
  s_o4_honest: { self: 3 },
  s_o5_dissent: { delivery: 4 },
  s_o5_credit: { trust: 4 },
  s_o5_all: { momentum: 5 },
};

// ─────────────────────────────────────────────────────────────── Cards

const CARDS: Card[] = [
  // ── Day 1 · Stabilise
  {
    id: "s1_power_curve",
    chapters: [0, 1],
    kind: "people",
    char: "tomas",
    title: "Ask Tomas for the Real Power Numbers",
    flavor: "“Not the dashboard number. Yours.”",
    cost: 1,
    minutes: 30,
    chars: { tomas: { relationship: 5, stress: -3 } },
    evidence: [
      { cap: "risk", weight: 1, note: "Asked for the real number behind the dashboard." },
      { cap: "communication", weight: 1, note: "Went to the person closest to the system." },
    ],
    setFlags: ["knows_power"],
    ascent: 140,
    result:
      "Power is dropping almost twice as fast as the dashboard shows. He's been quietly moving power around to cover it.",
  },
  {
    id: "s1_galley",
    chapters: [0],
    kind: "people",
    title: "Crew Briefing in the Galley",
    flavor: "The whole crew, one plan on the wall, any question welcome.",
    cost: 1,
    minutes: 45,
    effects: { trust: 4, delivery: 2 },
    evidence: [
      { cap: "communication", weight: 1.5, note: "Aligned the whole crew on the plan at once." },
    ],
    ascent: 150,
    result: "Sana asks what we'll tell Mission Control. Nobody has an answer yet.",
  },
  {
    id: "s1_array_off",
    chapters: [0],
    kind: "execution",
    title: "Switch Off the Science Instruments",
    flavor: "They use more power than anything else on board. Off. Now.",
    cost: 0,
    minutes: 10,
    effects: { momentum: 6, trust: -2 },
    chars: { mei: { relationship: -6, stress: 6 } },
    evidence: [
      { cap: "strategy", weight: 0.5, note: "Quickly cut the ship's biggest power user." },
      {
        cap: "communication",
        weight: -1,
        note: "Shut down a colleague's work without asking her.",
      },
    ],
    setFlags: ["array_off"],
    later: [
      {
        id: "mei_withdraws",
        inRounds: 2,
        title: "Mei stops sharing signal updates",
        text: "She keeps recording on a battery pack and tells nobody. You find out from the power logs.",
        tone: "bad",
        effects: { delivery: -3, trust: -2 },
      },
    ],
    ascent: 80,
    result: "Main power is steady again. Mei stares at her dark screen for a long time.",
  },
  {
    id: "s1_ownership",
    chapters: [0],
    kind: "strategy",
    title: "Give Each System an Owner",
    flavor: "One owner per system. One person who decides when owners disagree.",
    cost: 1,
    minutes: 30,
    effects: { delivery: 4 },
    evidence: [
      { cap: "delegation", weight: 2, note: "Made clear who owns each system and who decides." },
    ],
    setFlags: ["roles_assigned", "delegated_today"],
    later: [
      {
        id: "ownership_pays",
        inRounds: 3,
        title: "Clear ownership pays off",
        text: "A cooling fault is fixed in eight minutes. Nobody had to ask whose it was.",
        tone: "good",
        effects: { delivery: 3, momentum: 2 },
      },
    ],
    ascent: 160,
    result:
      "Tomas takes power and the air system. Kofi takes crew health. Sana takes communications. Mei asks what she owns. Good question.",
  },
  {
    id: "s1_suit_up",
    chapters: [0, 2],
    kind: "execution",
    title: "Suit Up and Fix It Yourself",
    flavor: "You trained for spacewalks. Why wait?",
    cost: 0,
    minutes: 60,
    effects: { delivery: 3, self: -5 },
    chars: { tomas: { relationship: -4 } },
    evidence: [
      {
        cap: "delegation",
        weight: -2,
        note: "Did the engineer's job instead of leading the ship.",
      },
      { cap: "resilience", weight: -1, note: "Spent own energy on hands-on repair." },
    ],
    setFlags: ["hero_mode"],
    ascent: 90,
    result: "The panel is fixed. But nobody led the ship for an hour.",
  },
  {
    id: "s1_ask_kofi",
    chapters: [0, 1],
    kind: "people",
    char: "kofi",
    title: "Ask Kofi How the Crew Is Really Doing",
    flavor: "Not their health numbers. The people.",
    cost: 0,
    minutes: 20,
    chars: { kofi: { relationship: 5 } },
    evidence: [
      { cap: "empathy", weight: 1, note: "Asked about the crew's wellbeing, not just the ship." },
      { cap: "risk", weight: 0.5, note: "Looked for early warning signs in the crew." },
    ],
    setFlags: ["knows_fatigue"],
    ascent: 100,
    result: "Everyone's sleeping four hours. Tomas less than that.",
  },
  {
    id: "s1_ration",
    chapters: [0, 1],
    kind: "risk",
    title: "Cut Power a Little Everywhere",
    flavor: "Lights at 40%. Heaters low. Everyone feels it.",
    cost: 1,
    minutes: 20,
    effects: { momentum: 5, self: -2 },
    target: "all",
    targetDelta: { stress: 2 },
    evidence: [
      { cap: "strategy", weight: 1, note: "Spread the power shortage across the ship." },
      { cap: "risk", weight: 1, note: "Saved power before it ran out." },
    ],
    ascent: 110,
    result: "You save power. But the ship gets colder.",
  },
  {
    id: "s1_candid_status",
    chapters: [0, 1],
    kind: "stakeholder",
    char: "sana",
    title: "Send Mission Control an Honest Update",
    flavor: "Real numbers, real risks, what you need from them.",
    cost: 0,
    minutes: 15,
    effects: { delivery: 1 },
    chars: { sana: { relationship: 3 } },
    evidence: [
      { cap: "integrity", weight: 1, note: "Reported real risk upward." },
      { cap: "communication", weight: 0.5, note: "Kept Mission Control informed early." },
    ],
    ascent: 80,
    result: "Mission Control replies within the hour. Sana looks relieved.",
  },

  // ── Day 2 · The Signal
  {
    id: "s2_hear_mei",
    chapters: [1],
    kind: "people",
    char: "mei",
    title: "Let Mei Make Her Case",
    flavor: "Ten minutes, her data, no interruptions.",
    cost: 1,
    minutes: 30,
    effects: { delivery: 1 },
    chars: { mei: { relationship: 5, stress: -3 } },
    evidence: [
      { cap: "empathy", weight: 0.5, note: "Gave a passionate expert room to be heard." },
      { cap: "communication", weight: 1, note: "Listened fully before judging." },
    ],
    setFlags: ["heard_mei"],
    ascent: 130,
    result: "“It repeats every 11.2 minutes. Nature doesn't repeat that exactly.”",
  },
  {
    id: "s2_price_detour",
    chapters: [1],
    kind: "strategy",
    char: "tomas",
    title: "Ask Tomas What the Detour Costs",
    flavor: "Power, time and risk — in numbers.",
    cost: 1,
    minutes: 30,
    effects: { delivery: 2 },
    chars: { tomas: { relationship: 4 } },
    evidence: [
      { cap: "risk", weight: 1.5, note: "Asked for the cost of an option before deciding." },
      { cap: "strategy", weight: 0.5, note: "Turned an argument into numbers." },
    ],
    setFlags: ["heard_tomas"],
    ascent: 130,
    result:
      "Eleven percent of the spare power kept to get home, and thirty more hours. Nothing left if anything else goes wrong.",
  },
  {
    id: "s2_ask_sana",
    chapters: [1, 2],
    kind: "people",
    char: "sana",
    title: "Ask Sana What Mission Control Said",
    flavor: "“What were you asked not to tell me?”",
    cost: 1,
    minutes: 20,
    effects: { trust: 2 },
    chars: { sana: { relationship: 5 } },
    evidence: [
      { cap: "integrity", weight: 1, note: "Brought out information kept from the crew." },
      { cap: "communication", weight: 1, note: "Made it safe to share an uncomfortable truth." },
    ],
    setFlags: ["knows_mc"],
    ascent: 120,
    result: "“They told me not to tell the crew. They don't know if it's natural.”",
  },
  {
    id: "s2_debate",
    chapters: [1],
    kind: "people",
    title: "Debate: Signal vs Safety",
    flavor: "Mei argues for the detour. Tomas argues against. Then they swap.",
    cost: 1,
    minutes: 45,
    effects: { trust: 3, delivery: 3 },
    evidence: [
      {
        cap: "communication",
        weight: 1.5,
        note: "Ran a fair debate between two experts who disagree.",
      },
      { cap: "strategy", weight: 1, note: "Made both sides argue the other's case." },
    ],
    setFlags: ["heard_mei", "heard_tomas"],
    ascent: 170,
    result: "By arguing each other's side, they find a middle option nobody had suggested.",
  },
  {
    id: "s2_decide_fast",
    chapters: [1],
    kind: "execution",
    title: "Decide Before Anyone Argues",
    flavor: "Talking takes time. You already have a feeling.",
    cost: 0,
    minutes: 5,
    effects: { momentum: 3, trust: -4 },
    evidence: [{ cap: "communication", weight: -1.5, note: "Decided before hearing the experts." }],
    ascent: 80,
    result: "Fast. Mei and Tomas only find out when the ship changes course.",
  },
  {
    id: "s2_probe",
    chapters: [1, 2],
    kind: "strategy",
    title: "Prepare a Small Probe",
    flavor: "Send a small probe instead of the ship.",
    cost: 1,
    minutes: 40,
    effects: { momentum: -2, delivery: 2 },
    chars: { tomas: { relationship: 2 }, mei: { relationship: 2 } },
    evidence: [
      {
        cap: "strategy",
        weight: 2,
        note: "Designed an option that served both science and safety.",
      },
    ],
    setFlags: ["probe_ready"],
    ascent: 140,
    result: "Tomas and Mei build it together. It's the first time they've laughed this week.",
  },
  {
    id: "s2_keep_quiet",
    chapters: [1],
    kind: "stakeholder",
    title: "Keep the Signal News from the Crew",
    flavor: "Why worry people about something nobody is sure of?",
    cost: 0,
    minutes: 5,
    effects: { momentum: 2 },
    evidence: [
      {
        cap: "integrity",
        weight: -1.5,
        note: "Kept important mission news from the crew.",
      },
      { cap: "communication", weight: -1, note: "Chose secrecy over openness." },
    ],
    setFlags: ["concealed"],
    later: [
      {
        id: "crew_finds_out",
        inRounds: 3,
        title: "The crew finds out from the logs",
        text: "Kofi reads the message log during a night shift. By breakfast, everyone knows you knew.",
        tone: "bad",
        effects: { trust: -6 },
        chars: { sana: { relationship: -5 }, kofi: { relationship: -4 } },
      },
    ],
    ascent: 70,
    result: "The ship is quiet. Sana won't look at you.",
  },
  {
    id: "s2_sleep",
    chapters: [1, 3],
    kind: "self",
    title: "Everyone Must Sleep",
    flavor: "Six hours. Including you.",
    cost: 1,
    minutes: 30,
    effects: { self: 5, delivery: -1 },
    target: "all",
    targetDelta: { stress: -5 },
    evidence: [
      { cap: "resilience", weight: 1.5, note: "Protected rest for the crew and for themself." },
      { cap: "empathy", weight: 0.5, note: "Acted on the crew's exhaustion." },
    ],
    setFlags: ["rested"],
    ascent: 90,
    result: "Six quiet hours. Afterwards, everyone is calmer.",
  },

  // ── Day 3 · Solar Event
  {
    id: "s3_intel",
    chapters: [2],
    kind: "people",
    title: "Everyone Shares What They Know",
    flavor: "Everyone says the one thing the others might not know.",
    cost: 1,
    minutes: 30,
    effects: { delivery: 4, trust: 3 },
    evidence: [
      {
        cap: "communication",
        weight: 2,
        note: "Gathered what each crew member knew before the blackout.",
      },
      { cap: "risk", weight: 1, note: "Built one shared picture before losing outside help." },
    ],
    setFlags: ["shared_intel", "knows_power", "knows_mc", "knows_fatigue"],
    ascent: 180,
    result:
      "Power loss, Mission Control's doubts, Tomas's tiredness. Now everyone knows it all, before contact with Earth is lost.",
  },
  {
    id: "s3_deputy",
    chapters: [2],
    kind: "strategy",
    title: "Name a Second-in-Command",
    flavor: "If you can't lead, who takes command?",
    cost: 1,
    minutes: 15,
    effects: { delivery: 3, trust: 2 },
    evidence: [
      { cap: "delegation", weight: 1.5, note: "Chose a backup leader before one was needed." },
      { cap: "risk", weight: 1, note: "Planned for the leader being unavailable." },
    ],
    setFlags: ["deputy_named"],
    ascent: 140,
    result: "You pick Kofi: calm, trusted, and not focused on the signal. Everyone agrees.",
  },
  {
    id: "s3_drill",
    chapters: [2],
    kind: "risk",
    title: "Run a Shelter Drill",
    flavor: "Everyone in the storm shelter in under three minutes.",
    cost: 1,
    minutes: 30,
    effects: { delivery: 4, self: -2 },
    evidence: [{ cap: "risk", weight: 1.5, note: "Practised the emergency before it arrived." }],
    ascent: 130,
    result: "First try: six minutes. Third try: two minutes forty.",
  },
  {
    id: "s3_bridge_all_night",
    chapters: [2, 3],
    kind: "self",
    title: "Stay on the Bridge the Whole Storm",
    flavor: "The Commander doesn't leave the bridge.",
    cost: 0,
    minutes: 0,
    effects: { delivery: 2, self: -7 },
    evidence: [
      { cap: "resilience", weight: -2, note: "Stayed on duty through the storm without rest." },
      { cap: "delegation", weight: -1, note: "Didn't trust the crew with the watch." },
    ],
    setFlags: ["hero_mode"],
    later: [
      {
        id: "tired_routing",
        inRounds: 2,
        title: "Tiredness causes a steering mistake",
        text: "You approve a course change with a maths error. Tomas catches it, just in time.",
        tone: "bad",
        effects: { delivery: -4, trust: -2 },
      },
    ],
    ascent: 80,
    result: "You are very tired.",
  },
  {
    id: "s3_rotate_watch",
    chapters: [2, 3],
    kind: "execution",
    title: "Take Turns on the Bridge",
    flavor: "Four-hour shifts. Everyone sleeps.",
    cost: 1,
    minutes: 20,
    effects: { trust: 2 },
    target: "all",
    targetDelta: { stress: -4 },
    evidence: [{ cap: "delegation", weight: 2, note: "Shared bridge duty across the crew." }],
    setFlags: ["delegated_today", "rested"],
    ascent: 140,
    result: "A shift schedule goes up on the bridge wall. You sleep four hours.",
  },
  {
    id: "s3_why",
    chapters: [2, 3],
    kind: "people",
    title: "Tell the Crew Why This Mission Matters",
    flavor: "Not a speech. The real reason.",
    cost: 0,
    minutes: 15,
    effects: { trust: 3, self: 1 },
    evidence: [
      { cap: "communication", weight: 1, note: "Reminded the crew of their purpose under stress." },
    ],
    ascent: 90,
    result: "Mei talks about what the signal could mean. For a moment, nobody is afraid.",
  },
  {
    id: "s3_overrule_tomas",
    chapters: [2],
    kind: "stakeholder",
    char: "tomas",
    title: "Overrule Tomas on Shield Power",
    flavor: "He's being too careful. We'll be fine.",
    cost: 0,
    minutes: 10,
    requiresFlag: "knows_power",
    effects: { momentum: 3 },
    chars: { tomas: { relationship: -8, stress: 6 } },
    evidence: [
      { cap: "empathy", weight: -1, note: "Dismissed the engineer's warning." },
      {
        cap: "risk",
        weight: -1.5,
        note: "Overrode the expert on a system that keeps people safe.",
      },
    ],
    later: [
      {
        id: "coupling_overheats",
        inRounds: 2,
        title: "A shield part overheats",
        text: "Exactly where Tomas said it would. He fixes it without a word.",
        tone: "bad",
        effects: { delivery: -6 },
      },
    ],
    ascent: 80,
    result: "Tomas says “Understood, Commander.” He has never been this formal with you before.",
  },

  // ── Day 4 · Medical Emergency
  {
    id: "s4_medic_authority",
    chapters: [3],
    kind: "strategy",
    char: "kofi",
    title: "Give Kofi Authority Over Medical Calls",
    flavor: "“If you say someone's off duty, they're off duty. Including me.”",
    cost: 1,
    minutes: 10,
    effects: { delivery: 3, trust: 2 },
    chars: { kofi: { relationship: 6, confidence: 6 } },
    evidence: [
      {
        cap: "delegation",
        weight: 2,
        note: "Gave the doctor the final say on medical decisions.",
      },
      { cap: "integrity", weight: 1, note: "Followed the same rule themself." },
    ],
    setFlags: ["medic_authority"],
    ascent: 150,
    result: "Kofi relaxes. “Now I'll speak up sooner.”",
  },
  {
    id: "s4_scan",
    chapters: [3],
    kind: "risk",
    char: "kofi",
    title: "Full Crew Health Scan — Including You",
    flavor: "No exceptions.",
    cost: 1,
    minutes: 20,
    effects: { delivery: 3 },
    evidence: [
      { cap: "risk", weight: 2, note: "Measured the crew's condition instead of assuming it." },
    ],
    setFlags: ["checked_crew"],
    ascent: 130,
    result: "Two more crew members have high CO₂ levels. One of them is you.",
  },
  {
    id: "s4_cover",
    chapters: [3],
    kind: "execution",
    title: "Split Tomas's Duties Across the Crew",
    flavor: "Everyone takes a part. Nobody takes it all.",
    cost: 1,
    minutes: 30,
    effects: { delivery: 2 },
    chars: { tomas: { stress: -10 } },
    target: "all",
    targetDelta: { stress: 3 },
    evidence: [
      { cap: "delegation", weight: 2, note: "Shared out important work fairly." },
      { cap: "empathy", weight: 0.5, note: "Took the load off the sick crew member." },
    ],
    setFlags: ["delegated_today"],
    ascent: 130,
    result: "Sana takes the power checks. Mei takes the air filters. Tomas sleeps.",
  },
  {
    id: "s4_one_more_shift",
    chapters: [3],
    kind: "execution",
    char: "tomas",
    title: "Ask Tomas to Work One More Shift",
    flavor: "He's the only one who knows the main power system.",
    cost: 0,
    minutes: 10,
    effects: { delivery: 3 },
    chars: { tomas: { stress: 12, relationship: -6 }, kofi: { relationship: -6 } },
    evidence: [
      { cap: "empathy", weight: -2, note: "Put a sick crew member back on duty." },
      { cap: "integrity", weight: -1, note: "Overrode the doctor's judgement." },
    ],
    later: [
      {
        id: "wiring_error",
        inRounds: 1,
        title: "Tomas makes a wiring error",
        text: "A safety switch cuts power on Deck 2. Kofi says nothing. His face says enough.",
        tone: "bad",
        effects: { delivery: -7, trust: -3 },
      },
    ],
    ascent: 90,
    result: "Tomas nods. His hands are shaking.",
  },
  {
    id: "s4_visit_tomas",
    chapters: [3],
    kind: "people",
    char: "tomas",
    title: "Sit with Tomas in the Medical Bay",
    flavor: "No questions about the ship.",
    cost: 0,
    minutes: 20,
    chars: { tomas: { relationship: 6, stress: -4 } },
    evidence: [{ cap: "empathy", weight: 1.5, note: "Showed up for the person, not the role." }],
    ascent: 100,
    result: "“I didn't want to be the reason we turned back.”",
  },
  {
    id: "s4_hide_collapse",
    chapters: [3],
    kind: "stakeholder",
    title: "Leave Tomas's Collapse Out of the Report",
    flavor: "Mission Control will only panic.",
    cost: 0,
    minutes: 5,
    effects: { momentum: 3 },
    evidence: [
      {
        cap: "integrity",
        weight: -2,
        note: "Left a medical emergency out of the official report.",
      },
    ],
    setFlags: ["concealed"],
    later: [
      {
        id: "mc_finds_log",
        inRounds: 2,
        title: "Mission Control finds the medical log",
        text: "The data the ship sends home includes Kofi's medical notes. The next message from Earth is cold and formal.",
        tone: "bad",
        effects: { momentum: -6, trust: -3 },
        chars: { sana: { relationship: -4 } },
      },
    ],
    ascent: 70,
    result: "Short report. Sana sends it without comment.",
  },
  {
    id: "s4_scrubbers",
    chapters: [3, 4],
    kind: "risk",
    title: "Use Science Power for the Air Filters",
    flavor: "Clean air first. Data second.",
    cost: 1,
    minutes: 15,
    effects: { momentum: -4, delivery: 4 },
    chars: { mei: { relationship: -3 } },
    evidence: [
      { cap: "risk", weight: 1, note: "Fixed the root cause of the medical emergency." },
      { cap: "strategy", weight: 0.5, note: "Traded science for safety deliberately." },
    ],
    ascent: 110,
    result: "CO₂ drops within the hour. Mei's instruments go to half power.",
  },
  {
    id: "s_cargo_power",
    chapters: [1, 2, 3, 4],
    kind: "execution",
    title: "Take Power from the Cargo Freezers",
    flavor: "Samples in cold storage can survive getting a few degrees warmer.",
    cost: 1,
    minutes: 30,
    effects: { momentum: 6, self: -2 },
    evidence: [{ cap: "strategy", weight: 1, note: "Found extra power before it ran out." }],
    ascent: 60,
    result: "Six percent more power. Two samples are lost. Mei agrees to it.",
  },

  // ── Day 5 · Final Decision
  {
    id: "s5_premortem",
    chapters: [4],
    kind: "risk",
    title: "Ask: “What Could Make Us Fail?”",
    flavor: "“We didn't make it home. Why?”",
    cost: 1,
    minutes: 30,
    effects: { delivery: 4 },
    evidence: [
      { cap: "risk", weight: 2, note: "Imagined failure in advance to find the risks." },
      { cap: "strategy", weight: 1, note: "Planned for the ways things could fail." },
    ],
    setFlags: ["premortem"],
    ascent: 180,
    result:
      "Low fuel, a second CO₂ rise, and missing the chance to fly home. Each risk gets an owner.",
  },
  {
    id: "s5_dissent",
    chapters: [4],
    kind: "people",
    title: "Ask: “Who Thinks This Is the Wrong Call?”",
    flavor: "Then wait, even if nobody speaks at first.",
    cost: 1,
    minutes: 20,
    effects: { trust: 4, delivery: 2 },
    evidence: [
      { cap: "communication", weight: 1, note: "Explicitly invited disagreement." },
      { cap: "risk", weight: 1, note: "Brought out hidden concerns before deciding." },
    ],
    setFlags: ["heard_dissent"],
    ascent: 170,
    result: "Kofi disagrees about the timing, not the direction. It makes the plan better.",
  },
  {
    id: "s5_thank",
    chapters: [4],
    kind: "people",
    title: "Thank Each Crew Member by Name",
    flavor: "One sentence each. Something only they did.",
    cost: 1,
    minutes: 15,
    effects: { trust: 3 },
    target: "all",
    targetDelta: { relationship: 4 },
    evidence: [{ cap: "empathy", weight: 1.5, note: "Gave specific, individual recognition." }],
    setFlags: ["thanked_team"],
    ascent: 130,
    result: "Tomas, out of the medical bay, pretends he isn't touched.",
  },
  {
    id: "s5_credit_mei",
    chapters: [4],
    kind: "people",
    char: "mei",
    title: "Put Mei's Name on the Discovery Log",
    flavor: "Her name first. Not yours.",
    cost: 0,
    minutes: 5,
    chars: { mei: { relationship: 6, confidence: 5 } },
    evidence: [
      { cap: "coaching", weight: 1, note: "Gave visible credit to a team member." },
      { cap: "integrity", weight: 1, note: "Credited the person who did the work." },
    ],
    setFlags: ["shared_credit"],
    ascent: 100,
    result: "Mei reads the log entry twice.",
  },
  {
    id: "s5_decide_alone",
    chapters: [4],
    kind: "execution",
    title: "Decide Alone, Announce After",
    flavor: "You're the Commander. Command.",
    cost: 0,
    minutes: 5,
    effects: { momentum: 2, trust: -5 },
    evidence: [
      { cap: "communication", weight: -1.5, note: "Made the final call without the crew." },
      { cap: "delegation", weight: -0.5, note: "Didn't use the crew's judgement." },
    ],
    ascent: 70,
    result: "Fast. The crew only finds out when the engine countdown starts.",
  },
  {
    id: "s5_abort_profile",
    chapters: [3, 4],
    kind: "strategy",
    char: "tomas",
    title: "Plan the Route Home Anyway",
    flavor: "Have a way home ready before you need it.",
    cost: 1,
    minutes: 30,
    effects: { delivery: 3, momentum: -2 },
    chars: { tomas: { relationship: 3 } },
    evidence: [
      { cap: "strategy", weight: 2, note: "Built a fallback before the high-stakes decision." },
      { cap: "risk", weight: 1, note: "Reduced dependence on one outcome." },
    ],
    setFlags: ["abort_ready"],
    ascent: 110,
    result: "An engine plan for every option, pinned to the bridge wall.",
  },
  {
    id: "s5_window",
    chapters: [4],
    kind: "self",
    title: "Two Minutes at the Observation Window",
    flavor: "Earth is a blue dot. Breathe.",
    cost: 0,
    minutes: 5,
    effects: { self: 5 },
    evidence: [{ cap: "resilience", weight: 1, note: "Reset before the final decision." }],
    setFlags: ["rested"],
    ascent: 70,
    result: "The problem is the same. But you feel calmer.",
  },

  // ── Universal
  {
    id: "u_quiet",
    chapters: [0, 1, 2, 3, 4],
    kind: "people",
    title: "Check In on the Quietest Crew Member",
    flavor: "Whoever you've heard from least today.",
    cost: 0,
    minutes: 15,
    target: "lowest_relationship",
    targetDelta: { relationship: 5, stress: -3 },
    evidence: [{ cap: "empathy", weight: 1, note: "Sought out the least-heard crew member." }],
    ascent: 80,
    result: "Fifteen minutes. One real worry comes out.",
  },
  {
    id: "u_log",
    chapters: [0, 1, 2, 3, 4],
    kind: "self",
    title: "Write an Honest Commander's Log",
    flavor: "What happened, what you felt, what you'd do again.",
    cost: 0,
    minutes: 10,
    effects: { self: 3 },
    evidence: [{ cap: "resilience", weight: 0.75, note: "Reflected mid-mission." }],
    ascent: 60,
    result: "Last line: “I'm more tired than I've admitted.” Useful to know.",
  },
  {
    id: "u_patch",
    chapters: [0, 1, 2, 3, 4],
    kind: "execution",
    title: "Patch a System Yourself",
    flavor: "You know how. It's quicker.",
    cost: 0,
    minutes: 30,
    effects: { delivery: 3, self: -3 },
    evidence: [{ cap: "delegation", weight: -1, note: "Did hands-on repair instead of leading." }],
    ascent: 80,
    result: "Fixed. But your own work didn't get done.",
  },
];

// ─────────────────────────────────────────────────────────────── Events

const EVENTS: GameEvent[] = [
  {
    id: "se_status_overdue",
    chapters: [0, 1, 4],
    severity: "minor",
    from: "system",
    title: "Mission Control: “Status report overdue”",
    text: "This is the third message today. This time a senior boss at Mission Control signed it.",
    weight: 2,
    outcome: { effects: { momentum: -1, self: -1 }, result: "Another interruption on the bridge." },
    tone: "warn",
  },
  {
    id: "se_brownout",
    chapters: [0, 1, 2],
    severity: "minor",
    from: "tomas",
    title: "Power Drop on Deck 3",
    text: "Lights flicker and die in the lab section for four minutes.",
    weight: 3,
    blockedByFlag: "knows_power",
    outcome: {
      effects: { delivery: -3, momentum: -2 },
      result: "The dashboard didn't warn anyone. Tomas knew.",
    },
    tone: "bad",
  },
  {
    id: "se_quiet_galley",
    chapters: [1, 2, 3],
    severity: "minor",
    from: "system",
    title: "Silence in the galley",
    text: "Four people, one table, no conversation.",
    weight: 3,
    when: (s) => s.metrics.trust < 50,
    outcome: { effects: { trust: -2, self: -2 }, result: "Low trust shows up as silence first." },
    tone: "warn",
  },
  {
    id: "se_clean_telemetry",
    chapters: [1, 2, 3, 4],
    severity: "minor",
    from: "sana",
    title: "All systems normal for the first time in days",
    text: "Every system shows green for a full hour. Someone plays music on the bridge.",
    weight: 2,
    when: (s) => s.metrics.delivery >= 70,
    outcome: { effects: { self: 3, trust: 2 }, result: "Good preparation brings calm." },
    tone: "good",
  },
  {
    id: "se_tool_drop",
    chapters: [2],
    severity: "minor",
    from: "kofi",
    title: "Tomas drops a tool in the airlock",
    text: "A mistake from being tired. Across the corridor, Kofi looks at you.",
    weight: 3,
    blockedByFlag: "knows_fatigue",
    outcome: {
      effects: { delivery: -2 },
      evidence: [{ cap: "risk", weight: -0.5, note: "Missed early signs of crew fatigue." }],
      result: "The warning signs were there to find.",
    },
    tone: "warn",
  },
  {
    id: "se_empty",
    chapters: [1, 2, 3, 4],
    severity: "critical",
    from: "coach",
    title: "You're running on empty",
    text: "You've read the same system report three times. You snapped at Sana over a typo.",
    weight: 8,
    when: (s) => s.metrics.self < 35,
    choices: [
      {
        id: "rest",
        label: "Hand over the bridge. Sleep ninety minutes.",
        detail: "Kofi takes command.",
        minutes: 30,
        effects: { self: 10 },
        chars: { kofi: { relationship: 2 } },
        evidence: [
          {
            cap: "resilience",
            weight: 2,
            note: "Noticed own exhaustion and handed over command to recover.",
          },
        ],
        setFlags: ["rested"],
        result: "You wake to a calm voice on the intercom. The ship is fine.",
      },
      {
        id: "push",
        label: "Push on. The ship needs you.",
        detail: "You'll sleep after the next engine firing.",
        effects: { delivery: -2, self: -3, trust: -2 },
        evidence: [{ cap: "resilience", weight: -2, note: "Ignored clear signs of exhaustion." }],
        result: "Your judgement is now the ship's biggest risk.",
      },
    ],
  },
  {
    id: "se_mei_array",
    chapters: [1, 2],
    severity: "critical",
    from: "mei",
    title: "Mei wants full power for her instruments tonight",
    text: "“Give my instruments four hours of full power. That's all I need to know if the signal is real.”",
    weight: 5,
    blockedByFlag: "heard_mei",
    choices: [
      {
        id: "private",
        label: "Talk it through privately",
        detail: "Ask what she needs to know, and why tonight.",
        minutes: 20,
        effects: { trust: 2 },
        chars: { mei: { relationship: 4, stress: -4 } },
        setFlags: ["heard_mei"],
        evidence: [
          { cap: "coaching", weight: 1.5, note: "Explored the motive behind a risky request." },
        ],
        result: "She realises one hour at half power answers the same question.",
      },
      {
        id: "refuse",
        label: "Refuse — there isn't enough power",
        detail: "Clear, final, no discussion.",
        effects: { delivery: 2 },
        chars: { mei: { relationship: -6, stress: 6 } },
        evidence: [
          { cap: "communication", weight: -0.5, note: "Closed a request without exploring it." },
        ],
        result: "She says “fine”, but she is clearly upset.",
      },
      {
        id: "allow",
        label: "Let her have four hours",
        detail: "Discovery is why you're here.",
        effects: { momentum: -5 },
        chars: { mei: { relationship: 5 } },
        evidence: [
          {
            cap: "risk",
            weight: -1.5,
            note: "Spent spare power without checking the cost.",
          },
        ],
        later: [
          {
            id: "array_brownout",
            inRounds: 2,
            title: "The instruments drain power during a power drop",
            text: "Air and heat drop to minimum for eleven minutes.",
            tone: "bad",
            effects: { delivery: -5, trust: -2 },
          },
        ],
        result: "The instruments run. Tomas watches the power levels all night.",
      },
    ],
  },
  {
    id: "se_budget_clash",
    chapters: [1, 2],
    severity: "critical",
    from: "tomas",
    title: "Mei and Tomas argue over who gets power",
    text: "On the open channel. It's getting personal and everyone can hear it.",
    weight: 4,
    when: (s) => s.metrics.trust < 62,
    choices: [
      {
        id: "numbers",
        label: "Put the power numbers and the science case side by side",
        detail: "Make them solve it together.",
        minutes: 20,
        effects: { trust: 3, delivery: 2 },
        chars: { tomas: { relationship: 3 }, mei: { relationship: 3 } },
        evidence: [
          { cap: "empathy", weight: 1, note: "Turned a conflict into joint problem-solving." },
        ],
        result:
          "A compromise: the instruments run on solar panels, not main power. Both can accept it.",
      },
      {
        id: "side",
        label: "Side with Tomas",
        detail: "Safety first. End of discussion.",
        effects: { delivery: 2 },
        chars: { mei: { relationship: -6 }, tomas: { relationship: 3 } },
        evidence: [
          {
            cap: "communication",
            weight: -0.5,
            note: "Picked a side without dealing with the other concern.",
          },
        ],
        result: "Mei goes quiet for the rest of the shift.",
      },
      {
        id: "ignore",
        label: "Let them sort it out",
        detail: "They're professionals.",
        effects: { trust: -3, delivery: -2 },
        evidence: [{ cap: "empathy", weight: -1, note: "Avoided a visible crew conflict." }],
        result: "They sort it out by not speaking.",
      },
    ],
  },
  {
    id: "se_mc_asks",
    chapters: [3, 4],
    severity: "critical",
    from: "sana",
    title: "Sana: “Mission Control is asking about the collapse.”",
    text: "Mission Control's doctor saw something wrong in Tomas's health data. They want a statement in ten minutes.",
    weight: 5,
    choices: [
      {
        id: "full",
        label: "Tell them everything",
        detail: "Symptoms, cause, what you've done, what you need.",
        effects: { trust: 2, momentum: -2 },
        chars: { sana: { relationship: 4 }, kofi: { relationship: 3 } },
        evidence: [
          { cap: "integrity", weight: 2, note: "Reported a crew emergency fully and promptly." },
        ],
        result: "Mission Control's doctor sends a treatment plan within the hour.",
      },
      {
        id: "minimum",
        label: "Give them the minimum",
        detail: "Accurate, brief, nothing volunteered.",
        evidence: [
          {
            cap: "communication",
            weight: -0.5,
            note: "Gave a minimal answer to a direct safety question.",
          },
        ],
        result: "Mission Control accepts it. For now.",
      },
      {
        id: "deny",
        label: "Say it was a sensor fault",
        detail: "Buy time.",
        effects: { momentum: 2 },
        chars: { sana: { relationship: -8 } },
        evidence: [
          {
            cap: "integrity",
            weight: -2.5,
            note: "Misreported a medical emergency to Mission Control.",
          },
        ],
        setFlags: ["concealed"],
        later: [
          {
            id: "sensor_story",
            inRounds: 2,
            title: "The sensor story falls apart",
            text: "Kofi's notes reach Earth with the ship's data. Sana is asked to explain. She tells the truth.",
            tone: "bad",
            effects: { trust: -6, momentum: -5 },
          },
        ],
        result: "Sana sends it. She says nothing, but she is not happy.",
      },
    ],
  },
];

// ─────────────────────────────────────────────────────────────── Command Deck crises

const CRISES: Crisis[] = [
  {
    id: "xs_triage",
    phase: "Make the Ship Safe",
    timeLabel: "Day 1 · 14:00",
    title: "Not Enough Power for Everything",
    severity: "CRITICAL",
    summary:
      "Main power can't run everything tonight. Tomas can keep only three of four systems at full power: life support, shields, the science instruments or the engines. Whatever you switch off, someone will feel it.",
    stakeholders: ["Tomas (Systems)", "Mei (Science)", "Kofi (Medical)"],
    options: [
      {
        id: "xs_protect_crew",
        label: "Option A: Life Support and Shields First",
        description:
          "Life support and shields at full power. The science instruments go on standby.",
        tradeoffs: "The safest night. Mei loses a night of signal data she may never get back.",
        effects: { trust: 3, delivery: 4, momentum: -3 },
      },
      {
        id: "xs_keep_science",
        label: "Option B: Keep the Science Instruments Running",
        description: "Instruments and life support at full. Shields at minimum overnight.",
        tradeoffs:
          "Protects the reason for the mission. The ship is less protected from flying space rocks.",
        effects: { delivery: -3, trust: 1 },
      },
      {
        id: "xs_cold_restart",
        label: "Option C: Shut Down and Restart Everything",
        description: "Shut the ship down, reset main power, and bring systems back one by one.",
        tradeoffs:
          "Could fix the fault for good. Twenty minutes in the dark — and it only works with the real power numbers.",
        effects: { delivery: 5, momentum: -5, self: -3 },
      },
    ],
    outcomes: {
      xs_protect_crew: {
        summary: "A quiet, cold, safe night. The instruments sleep.",
        leadershipLesson:
          "When you protect people first, the whole crew notices — including the person whose work paid the price.",
        stakeholderReaction:
          "Kofi nods. Mei quietly asks if her instruments can have power in the morning.",
      },
      xs_keep_science: {
        summary: "The instruments record all night. Small rocks hit the hull more often.",
        leadershipLesson:
          "Putting the mission's purpose before safety can be fair — if you say clearly what you're risking.",
        stakeholderReaction: "Tomas checks the shields every hour, where everyone can see.",
      },
      xs_cold_restart: {
        summary:
          "Twenty minutes of dark, then systems return one by one. How well it works depends on whether you knew the real power numbers.",
        leadershipLesson:
          "A big reset needs correct numbers. The person who works on the system has them.",
        stakeholderReaction:
          "Everyone waits nervously in the dark. Mei holds her instruments' hard drive.",
      },
    },
  },
  {
    id: "xs_signal",
    phase: "The Signal",
    timeLabel: "Day 2 · 16:00",
    title: "Chase the Signal?",
    severity: "HIGH",
    summary:
      "The signal is about 60 million km off our route. A detour costs eleven percent of the spare power kept to get home, and thirty hours. Mei thinks it could be a huge discovery. Tomas thinks the spare power is already too low.",
    stakeholders: ["Mei (Science)", "Tomas (Systems)", "Sana (Comms)"],
    options: [
      {
        id: "xs_full_detour",
        label: "Option A: Full Detour to the Source",
        description: "Change course. Go and see.",
        tradeoffs: "The most science. Uses spare power you may need if something else goes wrong.",
        effects: { momentum: -6, delivery: -2, trust: 1 },
      },
      {
        id: "xs_probe",
        label: "Option B: Send a Small Probe",
        description: "The ship stays on course. A probe goes instead.",
        tradeoffs:
          "Much lower cost, much less data. Works best if the probe was prepared in advance.",
        effects: { momentum: -2, delivery: 2 },
      },
      {
        id: "xs_stay_course",
        label: "Option C: Record It and Stay on Course",
        description: "Record what you can from here. Leave the rest for a future mission.",
        tradeoffs: "Protects the spare power. Tells Mei the discovery wasn't worth it.",
        effects: { momentum: 4, trust: -3 },
      },
    ],
    outcomes: {
      xs_full_detour: {
        summary: "The ship turns toward the signal. Mei is on the bridge for every hour of it.",
        leadershipLesson:
          "Big risks can be good leadership — if the people who pay the cost helped you decide.",
        stakeholderReaction: "Tomas checks the power numbers again. Twice.",
      },
      xs_probe: {
        summary:
          "The probe launches at 17:02. Whether it was ready depends on what you prepared yesterday.",
        leadershipLesson:
          "The best option is often one that two people who disagree build together.",
        stakeholderReaction: "Mei and Tomas watch the launch side by side.",
      },
      xs_stay_course: {
        summary: "The ship stays on course. Behind you, the signal keeps repeating.",
        leadershipLesson:
          "Saying no protects the mission. But it costs trust with whoever cared most. Accept that cost on purpose.",
        stakeholderReaction:
          "Mei goes to her quarters. Her instruments stay pointed at the signal all night.",
      },
    },
  },
  {
    id: "xs_shields",
    phase: "Solar Storm",
    timeLabel: "Day 3 · 10:00",
    title: "Shields or Science",
    severity: "CRITICAL",
    summary:
      "The solar storm hits in three hours. Full shields keep the crew safe from radiation. But then the science instruments get no power at the best moment to observe.",
    stakeholders: ["Kofi (Medical)", "Mei (Science)", "Tomas (Systems)"],
    options: [
      {
        id: "xs_full_shields",
        label: "Option A: Full Power to Shields",
        description: "Everyone in the shelter. The instruments are off during the storm.",
        tradeoffs: "Least radiation. Most science lost.",
        effects: { delivery: 6, momentum: -4 },
      },
      {
        id: "xs_split",
        label: "Option B: Split Power 70/30",
        description: "Shields at 70%. The instruments record a little.",
        tradeoffs: "Some radiation, some data. Needs everyone to trust Tomas's numbers.",
        effects: { delivery: 2, momentum: -2, trust: 2 },
      },
      {
        id: "xs_record",
        label: "Option C: Keep the Instruments Recording",
        description: "Shields at minimum. Record the storm and the signal together.",
        tradeoffs: "Rare data. But more radiation than Kofi will accept.",
        effects: { delivery: -6, momentum: 1 },
      },
    ],
    outcomes: {
      xs_full_shields: {
        summary: "The crew waits out the storm in the shelter. The instruments record nothing.",
        leadershipLesson: "When people's health is at risk, never apologise for being careful.",
        stakeholderReaction: "Kofi thanks you. Mei does too — eventually.",
      },
      xs_split: {
        summary:
          "The 70/30 split holds. Radiation stays within safe limits. The data is limited but real.",
        leadershipLesson:
          "A good compromise is not just half each. It uses numbers both sides trust.",
        stakeholderReaction: "Tomas and Mei both look tired and satisfied.",
      },
      xs_record: {
        summary:
          "The instruments record the storm and the signal together. Radiation on board rises.",
        leadershipLesson:
          "Choosing data over safety needs the doctor's voice in the room, not just the scientist's.",
        stakeholderReaction: "Kofi silently records how much radiation each person got.",
      },
    },
  },
  {
    id: "xs_blackout",
    phase: "Solar Storm",
    timeLabel: "Day 3 · 13:00",
    title: "Decide Without Mission Control",
    severity: "HIGH",
    summary:
      "The storm has hit. Contact with Earth is cut for thirty hours. Earth's last orders don't cover the signal or the power problem. The crew is looking at you.",
    stakeholders: ["Whole crew", "Mission Control (unreachable)"],
    options: [
      {
        id: "xs_standing_orders",
        label: "Option A: Follow Earth's Last Orders",
        description: "Stay on course, save power, wait for contact.",
        tradeoffs:
          "Safe and easy to explain later. But it ignores what the crew knows and Earth doesn't.",
        effects: { delivery: 3, trust: -2 },
      },
      {
        id: "xs_crew_vote",
        label: "Option B: Put the Plan to a Crew Vote",
        description: "Everyone speaks, everyone votes, majority decides.",
        tradeoffs:
          "Everyone owns the decision. Slow, and experts get the same vote as everyone else.",
        effects: { trust: 5, delivery: 1, momentum: -2 },
      },
      {
        id: "xs_commanders_call",
        label: "Option C: Commander's Call — Explained in Full",
        description: "Ask each crew member, decide, and explain your reasons to everyone.",
        tradeoffs: "Clear, and you own it. Only as good as the advice you gathered first.",
        effects: { trust: 3, delivery: 3, self: -3 },
      },
    ],
    outcomes: {
      xs_standing_orders: {
        summary: "The ship holds. The crew waits — some relieved, some frustrated.",
        leadershipLesson:
          "Old orders don't know what you learned today. Use them as a starting point, not a limit.",
        stakeholderReaction: "Sana logs the decision for Mission Control, word for word.",
      },
      xs_crew_vote: {
        summary: "The vote is 3–2. Everyone knows exactly where everyone stands.",
        leadershipLesson:
          "A vote makes everyone own the decision. But expert knowledge can get lost. Choose what this moment needs.",
        stakeholderReaction: "Tomas loses the vote, but still gives the plan his full effort.",
      },
      xs_commanders_call: {
        summary: "You decide. You explain. Nobody has to guess why.",
        leadershipLesson: "Be firm and open — both at once.",
        stakeholderReaction: "Kofi: “I disagree with one part. I understand all of it.”",
      },
    },
  },
  {
    id: "xs_medical",
    phase: "Medical",
    timeLabel: "Day 4 · 13:00",
    title: "The Research Window",
    severity: "CRITICAL",
    summary:
      "Tomas is stable but must rest for twenty-four hours. The research target comes into range in one hour, for the first time in eleven years. Without Tomas, running the instruments and the ship together is hard.",
    stakeholders: ["Kofi (Medical)", "Tomas (Systems)", "Mei (Science)"],
    options: [
      {
        id: "xs_kofis_call",
        label: "Option A: Kofi Decides — Tomas Rests",
        description:
          "Tomas rests. You use the research window only if the crew can safely cover his work.",
        tradeoffs: "Protects Tomas completely. You may get only a little data.",
        effects: { trust: 4, delivery: 4, momentum: -4 },
      },
      {
        id: "xs_skeleton",
        label: "Option B: Three People Work the Research Window",
        description: "Three people run the ship and the instruments for six hours.",
        tradeoffs: "Gets the science. Everyone is stretched, including you.",
        effects: { momentum: 4, delivery: -3, self: -3 },
      },
      {
        id: "xs_stimulants",
        label: "Option C: Tomas Returns on Stay-Awake Drugs",
        description: "He volunteers. Kofi objects.",
        tradeoffs:
          "Tomas at full strength for the window. But you overrule the doctor about his own patient.",
        effects: { momentum: 5, trust: -5, delivery: -4 },
      },
    ],
    outcomes: {
      xs_kofis_call: {
        summary: "Tomas sleeps. The crew covers what it can. You get a little real data.",
        leadershipLesson:
          "Respect the expert's decision, even when it costs you. Then the next warning will come early.",
        stakeholderReaction: "Kofi: “Thank you for not making me fight you.”",
      },
      xs_skeleton: {
        summary: "Six long hours. The data is good. Three people are exhausted.",
        leadershipLesson:
          "Pushing the team this hard works once. Know what it cost before you ask again.",
        stakeholderReaction: "Mei hugs the data drive. Sana falls asleep at the comms console.",
      },
      xs_stimulants: {
        summary: "Tomas works through the research window. His hands are steady for four hours.",
        leadershipLesson:
          "Overruling the doctor about his own patient costs trust you'll need later.",
        stakeholderReaction: "Kofi stops speaking to you except about medical readings.",
      },
    },
  },
  {
    id: "xs_final",
    phase: "Final Decision",
    timeLabel: "Day 5 · 14:00",
    title: "Go On, Change Plan, Turn Back — or Gamble",
    severity: "CRITICAL",
    summary:
      "The chance to head home closes in five hours. Everything you did this week shows now — in the fuel, the power and the crew. Every option has a cost.",
    stakeholders: ["Whole crew", "Mission Control"],
    options: [
      {
        id: "xs_continue",
        label: "Option A: Continue to the Research Target",
        description: "Complete the original mission. Head home at the last possible moment.",
        tradeoffs: "Full mission value. Almost no spare power on the way home.",
        effects: { momentum: 4, delivery: -5 },
      },
      {
        id: "xs_adapt",
        label: "Option B: Change the Goal — Send the Signal Data Home",
        description: "Send Earth everything you have on the signal. Skip the research target.",
        tradeoffs: "Most of the science, and safe spare power. The original goal is dropped.",
        effects: { delivery: 3, trust: 3, momentum: -2 },
      },
      {
        id: "xs_abort",
        label: "Option C: Turn Back and Come Home Now",
        description: "Head for home at the first chance.",
        tradeoffs: "Maximum safety. The mission returns with less than it came for.",
        effects: { delivery: 6, momentum: -6, trust: 1 },
      },
      {
        id: "xs_gamble",
        label: "Option D: High-Risk Swing Around the Planet",
        description:
          "Swing around the planet to gain speed. Reach the target and get home — if the numbers hold.",
        tradeoffs: "You get everything if it works. You survive it only if you planned for it.",
        effects: { momentum: 6, delivery: -8, self: -3 },
      },
    ],
    outcomes: {
      xs_continue: {
        summary:
          "You reach the research target at 16:12. The engines fire for home eleven minutes before the chance closes.",
        leadershipLesson:
          "Finishing the mission is a choice, not a duty. Make it knowing how much spare power you have.",
        stakeholderReaction: "Tomas watches the fuel gauge for the whole engine firing.",
      },
      xs_adapt: {
        summary:
          "Huge amounts of signal data are sent home. The ship turns for Earth with fuel to spare.",
        leadershipLesson: "Changing the goal when things change is smart planning, not giving up.",
        stakeholderReaction: "Mission Control replies: “Best decision of the mission.” Mei agrees.",
      },
      xs_abort: {
        summary: "ORBITAL HORIZON turns for home. Everyone is safe. The mission is incomplete.",
        leadershipLesson: "Choosing to come home is a strong decision too.",
        stakeholderReaction:
          "Kofi hugs you on the bridge. Mei looks back at the signal for a long time.",
      },
      xs_gamble: {
        summary:
          "The engines fire to swing around the planet. Whether it works depends on everything you prepared.",
        leadershipLesson: "High-risk moves are only as good as the planning and trust behind them.",
        stakeholderReaction: "Nine tense minutes. Nobody says a word.",
      },
    },
  },
];

// ─────────────────────────────────────────────────────────────── Crisis consequences

const CRISIS_EXTRAS: Record<string, (s: GameState) => Omit<Outcome, "result">> = {
  xs_protect_crew: () => ({
    chars: { mei: { relationship: -4 }, kofi: { relationship: 3 } },
    evidence: [
      { cap: "integrity", weight: 1, note: "Put the crew's safety first under pressure." },
    ],
  }),
  xs_keep_science: () => ({
    chars: { mei: { relationship: 6 }, tomas: { relationship: -6 } },
    evidence: [{ cap: "risk", weight: -1, note: "Accepted hull risk to protect the science." }],
  }),
  xs_cold_restart: (s) =>
    has(s, "knows_power")
      ? {
          effects: { momentum: 8 },
          chars: { tomas: { relationship: 4 } },
          evidence: [
            { cap: "strategy", weight: 2, note: "Based a bold reset on accurate power data." },
          ],
        }
      : {
          evidence: [
            {
              cap: "risk",
              weight: -1.5,
              note: "Ran a full restart without the real power numbers.",
            },
          ],
          later: [
            {
              id: "restart_partial",
              inRounds: 1,
              title: "The restart fails on two systems",
              text: "The dashboard's numbers were wrong. Tomas works through the night to recover them.",
              tone: "bad",
              effects: { delivery: -5 },
              chars: { tomas: { stress: 10 } },
            },
          ],
        },
  xs_full_detour: () => ({
    chars: { mei: { relationship: 8 }, tomas: { relationship: -4, stress: 5 } },
    evidence: [{ cap: "strategy", weight: 0.5, note: "Made a bold bet on mission value." }],
    ascent: 250,
    setFlags: ["detoured"],
  }),
  xs_probe: (s) =>
    has(s, "probe_ready")
      ? {
          effects: { delivery: 3, trust: 2 },
          evidence: [
            { cap: "strategy", weight: 2, note: "Used a middle option prepared in advance." },
          ],
        }
      : {
          effects: { delivery: -2 },
          evidence: [{ cap: "risk", weight: -0.5, note: "Launched an unprepared probe." }],
        },
  xs_stay_course: () => ({
    chars: { mei: { relationship: -8, stress: 6 } },
    evidence: [{ cap: "risk", weight: 1, note: "Protected the safety reserve." }],
  }),
  xs_full_shields: () => ({
    chars: { kofi: { relationship: 3 }, mei: { relationship: -4 } },
    evidence: [{ cap: "integrity", weight: 1, note: "Chose crew health over data." }],
  }),
  xs_split: (s) =>
    has(s, "knows_power")
      ? {
          evidence: [
            { cap: "strategy", weight: 1.5, note: "Designed a compromise on trusted numbers." },
          ],
        }
      : {
          effects: { delivery: -3 },
          evidence: [
            { cap: "risk", weight: -0.5, note: "Split power without the real power numbers." },
          ],
        },
  xs_record: () => ({
    chars: { mei: { relationship: 6 }, kofi: { relationship: -8, stress: 8 } },
    target: "all",
    targetDelta: { stress: 5 },
    evidence: [
      { cap: "empathy", weight: -1, note: "Accepted radiation risk over the doctor's objection." },
    ],
  }),
  xs_standing_orders: () => ({
    evidence: [
      {
        cap: "delegation",
        weight: -0.5,
        note: "Followed old orders instead of the crew's knowledge.",
      },
    ],
  }),
  xs_crew_vote: () => ({
    evidence: [
      { cap: "communication", weight: 1, note: "Gave every crew member a voice." },
      { cap: "strategy", weight: -0.5, note: "Gave expert and non-expert views equal weight." },
    ],
  }),
  xs_commanders_call: (s) =>
    has(s, "shared_intel")
      ? {
          evidence: [
            {
              cap: "communication",
              weight: 1.5,
              note: "Consulted, decided and explained transparently.",
            },
            { cap: "integrity", weight: 1, note: "Owned the call with the reasoning visible." },
          ],
        }
      : {
          evidence: [
            {
              cap: "communication",
              weight: 0.5,
              note: "Explained a decision made without pooling the crew's information.",
            },
          ],
        },
  xs_kofis_call: () => ({
    chars: { kofi: { relationship: 8 }, tomas: { stress: -10 } },
    evidence: [
      { cap: "integrity", weight: 2, note: "Honoured the doctor's call at a cost to the mission." },
      { cap: "delegation", weight: 1, note: "Let the expert own his area." },
    ],
  }),
  xs_skeleton: () => ({
    target: "all",
    targetDelta: { stress: 8 },
    evidence: [
      { cap: "resilience", weight: -0.5, note: "Stretched the whole crew for the window." },
    ],
  }),
  xs_stimulants: () => ({
    chars: { kofi: { relationship: -10, stress: 10 }, tomas: { stress: 8 } },
    evidence: [
      { cap: "integrity", weight: -1.5, note: "Overrode the doctor on a patient under his care." },
      { cap: "empathy", weight: -1, note: "Returned a sick crew member to duty." },
    ],
  }),
  xs_continue: (s) =>
    has(s, "abort_ready") || has(s, "premortem")
      ? {
          evidence: [
            {
              cap: "strategy",
              weight: 1.5,
              note: "Completed the mission with a prepared fallback.",
            },
          ],
        }
      : {
          effects: { delivery: -4 },
          evidence: [
            {
              cap: "risk",
              weight: -1.5,
              note: "Continued with almost no spare power and no backup plan.",
            },
          ],
        },
  xs_adapt: () => ({
    effects: { momentum: 5 },
    chars: { mei: { relationship: 4 } },
    evidence: [
      { cap: "strategy", weight: 2, note: "Changed the objective when conditions changed." },
      { cap: "integrity", weight: 1, note: "Put the crew's return above the original plan." },
    ],
  }),
  xs_abort: () => ({
    evidence: [{ cap: "integrity", weight: 1.5, note: "Brought everyone home." }],
  }),
  xs_gamble: (s) =>
    has(s, "abort_ready") && has(s, "shared_intel")
      ? {
          effects: { delivery: 8, momentum: 3 },
          evidence: [
            {
              cap: "strategy",
              weight: 2,
              note: "Executed a high-risk plan backed by preparation and trust.",
            },
          ],
        }
      : {
          effects: { delivery: -4, self: -3 },
          evidence: [
            { cap: "risk", weight: -2, note: "Risked the crew on an unprepared engine firing." },
          ],
        },
};

// ─────────────────────────────────────────────────────────────── World

const missionPct = (alt: number) =>
  Math.round(((alt - CAMP_ALTITUDE[0]) / (CAMP_ALTITUDE[5] - CAMP_ALTITUDE[0])) * 100);

/** Who runs which part of the ship, following the calls the player has made. */
const SPACE_DUTIES: Duties = {
  title: "Who runs what",
  summary: (s) => {
    const parts: string[] = [];
    const triage = s.crisisChoices.xs_triage;
    if (triage === "xs_protect_crew") parts.push("Power: air and shields first");
    else if (triage === "xs_keep_science") parts.push("Power: science instruments kept on");
    else if (triage === "xs_cold_restart") parts.push("Power: everything restarted");
    if (s.flags.includes("detoured")) parts.push("off course to the signal");
    const storm = s.crisisChoices.xs_shields;
    if (storm === "xs_full_shields") parts.push("storm: full power to shields");
    else if (storm === "xs_split") parts.push("storm: shields 70%, science 30%");
    else if (storm === "xs_record") parts.push("storm: instruments kept recording");
    return parts.length ? parts.join(" · ") : null;
  },
  people: (s) => {
    const med = s.crisisChoices.xs_medical;
    const tomasOut = med === "xs_kofis_call" || med === "xs_skeleton";
    return {
      tomas: tomasOut
        ? { job: "Power and the air system", away: "Resting on the doctor's orders" }
        : {
            job:
              med === "xs_stimulants"
                ? "Power and the air system (back on stay-awake drugs)"
                : "Power and the air system",
          },
      mei: {
        job: tomasOut
          ? "Science instruments, and the air filters while Tomas rests"
          : s.flags.includes("array_off")
            ? "Science instruments (switched off to save power)"
            : "Science instruments",
      },
      kofi: {
        job: s.flags.includes("deputy_named")
          ? "Crew health. Your deputy if you can't lead"
          : "Crew health",
      },
      sana: {
        job: tomasOut
          ? "Messages to Earth, and Tomas's power checks"
          : "Messages to Earth and the radio",
      },
    };
  },
};

export const SPACE: World = {
  id: "space",
  kind: "Space Expedition",
  title: "Orbital Horizon",
  subtitle:
    "A badly damaged research ship. An unexplained signal. A crew that doesn't tell you everything.",
  goal: "Bring all four crew home — and return the most valuable science you safely can.",
  pitch:
    "You command ORBITAL HORIZON, forty-one days from Earth. Power is failing. A signal nobody can explain has appeared. Each crew member knows something the others don't. Choose who you are as Commander, then lead.",
  learning: {
    why: "Command a crew in crisis, where each person holds a piece of the truth.",
    youWillPractise: [
      "Deciding what to save first when everything is failing",
      "Balancing curiosity against caution when the crew disagrees",
      "Staying calm and in charge when contact with Earth is lost",
      "Weighing one person's health against a big opportunity",
      "Making the final call and owning it",
    ],
    atWork:
      "The ship is like your workplace. Power is your budget, the signal is a new opportunity, and the crew is your team. The debrief links each choice to real situations at work.",
  },
  duration: "5 days · 2–3 hours",
  briefing: {
    you: "You are the Commander of the research ship ORBITAL HORIZON, forty-one days from Earth.",
    beats: [
      "A tiny space rock hit the ship. Power systems are failing one by one.",
      "A strange signal has appeared, about 60 million km off your route.",
      "Each of your four crew has a secret. On day 3, contact with Earth will be cut.",
    ],
  },
  visual: "space",
  stageLabels: STAGES,
  milestoneWord: "Stage",
  teamLabel: "Your crew",
  systemSender: "Mission Control",
  conversationSetting: "Private channel · crew quarters",
  leaderTitle: "Commander",
  leaderOptions: LEADERS,
  crisisRoomName: "Command Deck",
  conversationName: "Private channel",
  progressName: "Mission progress",
  formatProgress: (alt) => ({ value: `${missionPct(alt)}%`, unit: "complete" }),
  pressureName: "Danger",
  drainName: "Wear and tear",
  aiContext:
    "A fictional deep-space research mission aboard the vessel ORBITAL HORIZON, forty-one days from Earth. The candidate is the Commander. Characters are crew speaking on a spaceship — never about offices, sales or HR.",
  metrics: {
    trust: {
      label: "Crew Trust",
      short: "Trust",
      icon: "shield",
      color: "#d4af37",
      hint: "Whether the crew brings you bad news early.",
    },
    momentum: {
      label: "Ship Power",
      short: "Power",
      icon: "zap",
      color: "#38bdf8",
      hint: "Spare power kept to get home. Every system uses it, including air and heat.",
    },
    delivery: {
      label: "Ship Integrity",
      short: "Integrity",
      icon: "wrench",
      color: "#34d399",
      hint: "How well the ship holds together. When it is low, small faults turn into breakdowns.",
    },
    self: {
      label: "Commander Focus",
      short: "Focus",
      icon: "brain",
      color: "#fb7185",
      hint: "How clearly you can think. Tired commanders make costly mistakes.",
    },
  },
  startMetrics: START,
  characters: CHARACTERS,
  chapters: CHAPTERS.map((c, i) => ({ ...c, plan: SPACE_PLANS[i] })),
  crewMoves: SPACE_MOVES,
  duties: SPACE_DUTIES,
  climax: SPACE_CLIMAX,
  cards: CARDS,
  events: EVENTS,
  crises: withBackers(CRISES, {
    xs_protect_crew: "kofi",
    xs_keep_science: "mei",
    xs_cold_restart: "tomas",
    xs_full_detour: "mei",
    xs_probe: "tomas",
    xs_stay_course: "sana",
    xs_full_shields: "kofi",
    xs_split: "tomas",
    xs_record: "mei",
    xs_standing_orders: "sana",
    xs_crew_vote: "kofi",
    xs_kofis_call: "kofi",
    xs_skeleton: "mei",
    xs_stimulants: "tomas",
    xs_continue: "mei",
    xs_adapt: "sana",
    xs_abort: "kofi",
    xs_gamble: "tomas",
  }),
  crisisExtras: (optionId, s) => {
    const fn = CRISIS_EXTRAS[optionId];
    return fn ? fn(s) : genericCrisisEvidence(SPACE, optionId);
  },
  objectiveRewards: OBJECTIVE_REWARDS,
  intro: [
    {
      from: "system",
      subject: "Problem logged: main power system",
      body: "ORBITAL HORIZON, we see your power problem. Make the ship safe and report back. Next contact: 14:00 ship time. — Mission Control, Flight Director",
    },
    {
      from: "coach",
      subject: "Your goal as Commander",
      body: "Bring all four crew home — and return the most valuable science you safely can.\n\nEach round you draw three decision cards. Cards cost Time Tokens and minutes; a private channel with a crew member costs one token. Every crew member holds information the others don't. Some choices have effects days later. I'll never tell you the right answer — only what I observed.",
    },
  ],
  outcomes: {
    summit: {
      title: "Mission complete · Crew home",
      line: "The science made it home — and so did all four of your crew.",
    },
    partial: {
      title: "Crew home · Mission partial",
      line: "Everyone came home. Some of the week's decisions cost the mission.",
    },
    retreat: {
      title: "Mission aborted",
      line: "The ship turned back early. What you learned about command comes home with you.",
    },
  },
  transfer: [
    "Who on your real team holds information nobody asks them for — and how would you find out?",
    "What's your 'blackout': a decision you'll have to make with no one above you to ask?",
    "Which call this week did you make alone that the team should have made with you?",
  ],
};

void (null as unknown as Card);
void (null as unknown as GameEvent);
