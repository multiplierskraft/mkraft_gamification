import type {
  Card,
  Chapter,
  CharacterDef,
  Crisis,
  GameEvent,
  GameState,
  Metrics,
  Outcome,
} from "@/engine/summit/types";
import {
  charIds,
  clampProgress,
  genericCrisisEvidence,
  withBackers,
  type Duties,
  type World,
} from "@/engine/summit/world";
import {
  EXPEDITION_CLIMAX,
  EXPEDITION_MOVES,
  EXPEDITION_PLANS,
} from "@/engine/summit/worlds/expedition-plans";

/**
 * World B — "The Summit Window" (Expedition).
 * A fictional high-altitude research expedition on Mt. Kaelen (8,150 m).
 * Leadership is exercised through scarcity, asymmetric information and delayed consequences;
 * the workplace transfer happens in the debrief. Data only — rules live in engine.ts.
 */

const START: Metrics = { trust: 58, momentum: 74, delivery: 60, self: 66 };

const has = (s: GameState, f: string) => s.flags.includes(f);
const met = (s: GameState, id: string) => (s.chars[id]?.meetings ?? 0) > 0;

// ─────────────────────────────────────────────────────────────── Cast

const CHARACTERS: CharacterDef[] = [
  {
    id: "nima",
    name: "Nima",
    role: "Lead Scout",
    initials: "NI",
    color: "#56b6c2",
    relationship: 55,
    stress: 40,
    confidence: 82,
    mood: "Reserved",
    recent: "Came back from scouting the icefall and has said very little since.",
    motivation: "Respect for his judgement, and the freedom to use it",
    communicationStyle:
      "Says little, and says it exactly. If you go quiet, he thinks you don't care.",
    needs: "To be asked about the route, not told",
    stressors: "Leaders who ask after they've already decided",
    coachingTip:
      "Ask what he has seen before you share your plan. He only shares bad news if he thinks you might change course.",
    hidden:
      "A huge tower of ice above the north ridge moved overnight. He hasn't told you, because you seemed to have already chosen that route.",
    lines: {
      probe:
        "The north ridge is faster. But the ice tower above it moved in the night — I heard it. The south gully is slow, and it is safe.",
      warm: "You asked first. Good. Most leaders tell me the route and ask me to agree.",
      blame: "I told you what the mountain said. If you want a different answer, ask the mountain.",
      neutral:
        "The route is safe until noon. After that the snow goes soft. We should decide soon.",
    },
  },
  {
    id: "ananya",
    name: "Dr. Ananya Rao",
    role: "Expedition Medic",
    initials: "AR",
    color: "#e06c75",
    relationship: 64,
    stress: 45,
    confidence: 76,
    mood: "Watchful",
    recent: "Logged everyone's resting heart rate twice today.",
    motivation: "Bringing every climber home",
    communicationStyle: "Evidence first, cautious, direct when it matters",
    needs: "Authority to make medical calls without being overruled",
    stressors:
      "People pushing for the top at any cost ('summit fever'); being seen as the one who slows the team",
    coachingTip:
      "Give her the power to decide early. A medic who expects to be overruled waits too long to speak up.",
    hidden:
      "Dev's blood oxygen is falling faster than anyone else's. She wants one more reading before she tells you.",
    lines: {
      probe:
        "Dev's blood oxygen dropped to 78% overnight, lower than anyone else. It may be nothing. It may be the start of fluid in the lungs (HAPE). I want one more reading.",
      warm: "Thank you. I was afraid you'd call me 'the one slowing us down'.",
      blame:
        "I'm not the reason we're slow. The altitude is. My job is to make sure everyone walks back down.",
      neutral:
        "Everyone's health checks are normal for now. But people aren't drinking enough. Keep them drinking.",
    },
  },
  {
    id: "marcus",
    name: "Marcus Hale",
    role: "Logistics & Oxygen",
    initials: "MH",
    color: "#e5c07b",
    relationship: 60,
    stress: 52,
    confidence: 70,
    mood: "Guarded",
    recent: "Counted the oxygen on the supply list three times after dinner.",
    motivation: "A plan that doesn't fall apart",
    communicationStyle: "Talks in numbers and lists. Dislikes guesswork.",
    needs: "Changes explained to him before they happen",
    stressors: "Last-minute plan changes; being blamed for shortages he flagged",
    coachingTip: "Go through the numbers with him. He trusts a decision he helped work out.",
    hidden:
      "Two oxygen bottles failed their pressure tests. There are really twelve good bottles, not the fourteen on the supply list.",
    lines: {
      probe:
        "Two bottles failed their pressure tests. On paper we have fourteen. Really, we have twelve. That changes our summit plan.",
      warm: "Appreciated. I'd rather give you bad numbers early than good numbers that are wrong.",
      blame: "I warned you about the oxygen supplier in March. I won't take the blame for this.",
      neutral:
        "We have food for six days and fuel for five. Oxygen is the real limit — it always is.",
    },
  },
  {
    id: "lina",
    name: "Lina Okafor",
    role: "Comms & Technical",
    initials: "LO",
    color: "#c678dd",
    relationship: 62,
    stress: 38,
    confidence: 78,
    mood: "Focused",
    recent: "Spent the evening repairing the beacon's satellite circuit board.",
    motivation: "Equipment that works when it matters",
    communicationStyle: "Practical, a little impatient with vague plans",
    needs: "Time to test before it's needed",
    stressors: "Poor planning that she has to fix under pressure",
    coachingTip: "Tell her the limits and the deadline. Let her decide how.",
    hidden:
      "The beacon's satellite link stops working below −30 °C. At the summit, someone may have to warm it by hand before setting it up.",
    lines: {
      probe:
        "The satellite link stops working below minus thirty degrees. At the top, someone must warm it inside their suit for ten minutes. We haven't planned time for that.",
      warm: "Thanks for asking before it broke. That's rarer than you'd think.",
      blame: "The equipment is fine. The plan didn't give us time to use it properly.",
      neutral:
        "Radios are charged. The weather forecast updates every six hours. The next one comes at 18:00.",
    },
  },
  {
    id: "dev",
    name: "Dev Malhotra",
    role: "Research Lead",
    initials: "DM",
    color: "#98c379",
    relationship: 66,
    stress: 58,
    confidence: 84,
    mood: "Driven",
    recent: "Talked about renewing his research grant at dinner. Twice.",
    motivation: "Getting the beacon working this season — his research grant depends on it",
    communicationStyle: "Energetic and persuasive. Plays down his own health risks.",
    needs: "To feel the mission matters to you as much as it does to him",
    stressors: "Delays; any hint that the goal will be dropped",
    coachingTip:
      "Treat the person and the mission separately. Ask how *he* is, not how the project is.",
    hidden:
      "His research funding depends on the beacon working this season. He will push harder than is safe — and hide symptoms to do it.",
    lines: {
      probe:
        "If the beacon isn't live by Friday, the programme loses three years of funding. I'm fine. A bit of a cough. Everyone has a cough up here.",
      warm: "…Honestly? I'm scared of being the reason this fails. Thank you for asking about me and not just the beacon.",
      blame: "You think I'm the problem? I'm the reason we're here at all.",
      neutral:
        "The beacon's ready. Lina's done brilliant work. We just need the good weather to hold.",
    },
  },
];

// ─────────────────────────────────────────────────────────────── Chapters

const CHAPTERS: Chapter[] = [
  {
    index: 0,
    focus: ["communication", "delegation"],
    camp: "Camp I · Icefall",
    codename: "Formation",
    title: "Base Camp",
    day: "Day 1 · Base Camp",
    startClock: 6 * 60,
    deadlineClock: 18 * 60,
    rounds: 3,
    tokens: 3,
    weather: 0.15,
    brief: [
      "Day 1 at Base Camp, 2,800 m. You lead five climbers on Mt. Kaelen (8,150 m). The goal: put a climate-research beacon on the summit by Day 5.",
      "Base Camp is your last chance to get supplies. Above here, oxygen is the tightest limit. Each of your five specialists knows something the others don't.",
      "Today you climb from Base Camp to Camp I, at the foot of the icefall. Tonight the team decides how to carry the loads.",
    ],
    stakes: "Success is the beacon on the summit — and all five climbers home.",
    crises: ["xc_loadout"],
    objectives: [
      {
        id: "x_o1_meet",
        label: "Talk with two specialists before you commit",
        progress: (s) => clampProgress(charIds(s).filter((id) => met(s, id)).length, 2),
        reward: "+4 Trust",
      },
      {
        id: "x_o1_roles",
        label: "Make everyone's role clear",
        progress: (s) => [has(s, "roles_assigned") ? 1 : 0, 1],
        reward: "+3 Safety",
      },
      {
        id: "x_o1_supplies",
        label: "Leave Base Camp with Supplies ≥ 55",
        progress: (s) => [s.metrics.momentum >= 55 ? 1 : 0, 1],
        reward: "+3 Supplies",
      },
    ],
    practice: "Your people hold the information you need. Go and ask them.",
  },
  {
    index: 1,
    focus: ["risk", "strategy"],
    camp: "Camp II · Glacier Shelf",
    codename: "Icefall",
    title: "The Icefall",
    day: "Day 2 · The Icefall",
    startClock: 4 * 60,
    deadlineClock: 14 * 60,
    rounds: 3,
    tokens: 3,
    weather: 0.3,
    brief: [
      "04:00 at Camp I. Head torches on. Today you cross the icefall: a slope of cracked ice that moves every day. You climb ladders over deep cracks, under huge towers of ice.",
      "Before you leave Camp I: Nima scouted the route yesterday and came back very quiet. Dev wants to move fast. Marcus is counting the oxygen again.",
      "There are two routes up the icefall to Camp II. Pick one before the sun softens the snow and makes it unsafe.",
    ],
    stakes: "Time is short, the ice is dangerous, and honest information is hard to get.",
    crises: ["xc_route"],
    objectives: [
      {
        id: "x_o2_scout",
        label: "Hear what Nima really thinks of the route",
        progress: (s) => [has(s, "knows_serac") || has(s, "scouted") || met(s, "nima") ? 1 : 0, 1],
        reward: "+4 Safety",
      },
      {
        id: "x_o2_comms",
        label: "Set regular team check-ins",
        progress: (s) => [has(s, "radio_schedule") || has(s, "shared_intel") ? 1 : 0, 1],
        reward: "+3 Trust",
      },
      {
        id: "x_o2_energy",
        label: "Reach camp with Leader Energy ≥ 45",
        progress: (s) => [s.metrics.self >= 45 ? 1 : 0, 1],
        reward: "+4 Energy",
      },
    ],
    practice: "Ask before you decide — especially the person who's gone quiet.",
  },
  {
    index: 2,
    focus: ["resilience", "coaching"],
    camp: "Camp III · The Ledge",
    codename: "Storm",
    title: "Storm at Camp II",
    day: "Day 3 · The Storm",
    startClock: 6 * 60,
    deadlineClock: 16 * 60,
    rounds: 3,
    tokens: 3,
    weather: 0.75,
    brief: [
      "Day 3 at Camp II, 5,400 m. A storm arrived six hours early. The wind is 70 km/h. The tents are holding, for now.",
      "You are stuck at Camp II. Every hour you wait uses fuel and oxygen. Every hour you climb puts the team at risk.",
      "Inside the tents at Camp II, people are short-tempered. It's the first time the whole team has been truly afraid.",
    ],
    stakes: "The storm will pass. People will remember how you led inside the tent.",
    crises: ["xc_storm", "xc_oxygen"],
    objectives: [
      {
        id: "x_o3_intel",
        label: "Bring everyone's information together",
        progress: (s) => [has(s, "shared_intel") ? 1 : 0, 1],
        reward: "+4 Safety",
      },
      {
        id: "x_o3_talk",
        label: "Hold one tent talk during the storm",
        progress: (s) => clampProgress(s.meetingsThisChapter.length, 1),
        reward: "+4 Trust",
      },
      {
        id: "x_o3_rest",
        label: "Don't take the whole night watch yourself",
        progress: (s) => [has(s, "hero_mode") ? 0 : 1, 1],
        reward: "+3 Energy",
      },
    ],
    practice: "In a crisis, make it safe to share bad news quickly.",
  },
  {
    index: 3,
    focus: ["integrity", "empathy"],
    camp: "High Camp · Thin Air",
    codename: "Thin Air",
    title: "The Climb to High Camp",
    day: "Day 4 · High Camp",
    startClock: 5 * 60,
    deadlineClock: 15 * 60,
    rounds: 3,
    tokens: 3,
    weather: 0.6,
    brief: [
      "Day 4. You climb from Camp III (6,500 m) to High Camp (7,400 m). The air is very thin. Clear thinking fails first — yours too.",
      "On the climb to High Camp, Ananya has been watching Dev all morning. Dev says he's fine.",
      "Tomorrow you go above 8,000 m, the 'death zone', where the body can't recover. Many expeditions fail because of decisions made tonight.",
    ],
    stakes: "Up here, being honest about how people feel is what keeps everyone safe.",
    crises: ["xc_hape"],
    objectives: [
      {
        id: "x_o4_medic",
        label: "Let the medic make the medical calls",
        progress: (s) => [has(s, "medic_veto") || has(s, "checked_sats") ? 1 : 0, 1],
        reward: "+5 Safety",
      },
      {
        id: "x_o4_turn",
        label: "Set a turn-back time before summit day",
        progress: (s) => [has(s, "turnaround_set") ? 1 : 0, 1],
        reward: "+4 Trust",
      },
      {
        id: "x_o4_honest",
        label: "Be honest about your own health",
        progress: (s) => [has(s, "hid_symptom") ? 0 : 1, 1],
        reward: "+3 Energy",
      },
    ],
    practice: "Decide when you will stop, before you need to.",
  },
  {
    index: 4,
    focus: ["strategy", "risk"],
    camp: "Summit · Kaelen",
    codename: "Summit",
    title: "Summit Day",
    day: "Day 5 · Summit Day",
    startClock: 1 * 60,
    deadlineClock: 11 * 60,
    rounds: 3,
    tokens: 3,
    weather: 0.45,
    brief: [
      "01:00 at High Camp. The good-weather window lasts until about 11:00. After that, very strong winds return to the summit.",
      "You leave High Camp in the dark. This week's trust, supplies and tiredness all climb with you — and what people did or didn't tell you.",
      "Near the summit, remember: the goal is the beacon on top. Real success is everyone back at High Camp tonight.",
    ],
    stakes: "Reaching the top is a choice. Getting back down is not.",
    crises: ["xc_summit"],
    objectives: [
      {
        id: "x_o5_voice",
        label: "Make sure anyone can call 'turn back'",
        progress: (s) => [has(s, "anyone_can_call") || has(s, "premortem") ? 1 : 0, 1],
        reward: "+4 Safety",
      },
      {
        id: "x_o5_credit",
        label: "Share the moment with the team",
        progress: (s) => [has(s, "shared_credit") || has(s, "thanked_team") ? 1 : 0, 1],
        reward: "+4 Trust",
      },
      {
        id: "x_o5_all",
        label: "Every relationship at 50 or higher",
        progress: (s) =>
          clampProgress(charIds(s).filter((id) => s.chars[id].relationship >= 50).length, 5),
        reward: "+5 Supplies",
      },
    ],
    practice: "Decide with the team. Take responsibility yourself.",
  },
];

const OBJECTIVE_REWARDS: Record<string, Partial<Metrics>> = {
  x_o1_meet: { trust: 4 },
  x_o1_roles: { delivery: 3 },
  x_o1_supplies: { momentum: 3 },
  x_o2_scout: { delivery: 4 },
  x_o2_comms: { trust: 3 },
  x_o2_energy: { self: 4 },
  x_o3_intel: { delivery: 4 },
  x_o3_talk: { trust: 4 },
  x_o3_rest: { self: 3 },
  x_o4_medic: { delivery: 5 },
  x_o4_turn: { trust: 4 },
  x_o4_honest: { self: 3 },
  x_o5_voice: { delivery: 4 },
  x_o5_credit: { trust: 4 },
  x_o5_all: { momentum: 5 },
};

// ─────────────────────────────────────────────────────────────── Cards

const CARDS: Card[] = [
  // ── Day 1 · Base Camp
  {
    id: "x1_roles",
    chapters: [0],
    kind: "strategy",
    title: "Assign Roles Out Loud",
    flavor:
      "Who leads on route, medicine, supplies, radio and research — and who decides when they disagree.",
    cost: 1,
    minutes: 45,
    effects: { delivery: 4, trust: 2 },
    evidence: [
      {
        cap: "delegation",
        weight: 1,
        note: "Made roles, and who decides what, clear from the start.",
      },
      { cap: "communication", weight: 1, note: "Said the plan out loud to everyone at once." },
    ],
    setFlags: ["roles_assigned"],
    later: [
      {
        id: "roles_pay",
        inRounds: 3,
        title: "Clear roles pay off on the ladders",
        text: "Nobody waits to be told who goes first. The icefall crossing is calm and quick.",
        tone: "good",
        effects: { delivery: 3, momentum: 2 },
      },
    ],
    ascent: 160,
    result:
      "Marcus looks relieved. Dev asks who decides if the medic and the mission disagree. Good question.",
  },
  {
    id: "x1_gear_check",
    chapters: [0, 1],
    kind: "risk",
    char: "lina",
    title: "Full Gear Check for Everyone",
    flavor: "Boot spikes, harnesses, oxygen valves, radios. Nobody leaves until it's done.",
    cost: 1,
    minutes: 60,
    effects: { delivery: 4, momentum: -1 },
    chars: { lina: { relationship: 4 } },
    evidence: [{ cap: "risk", weight: 2, note: "Checked equipment before the risk arrived." }],
    setFlags: ["gear_checked"],
    ascent: 120,
    result:
      "A worn strap on Lina's boot spikes (crampons) and a stuck oxygen valve. Both fixed at Base Camp, not at 7,000 m.",
  },
  {
    id: "x1_ask_marcus",
    chapters: [0, 1],
    kind: "people",
    char: "marcus",
    title: "Walk the Supply Numbers with Marcus",
    flavor: "“Show me the real numbers, not the official list.”",
    cost: 1,
    minutes: 30,
    chars: { marcus: { relationship: 5, stress: -4 } },
    evidence: [
      { cap: "risk", weight: 1, note: "Asked for real numbers behind the plan." },
      {
        cap: "communication",
        weight: 1,
        note: "Went to the one specialist who had the information.",
      },
    ],
    setFlags: ["knows_oxygen"],
    ascent: 120,
    result:
      "Two bottles failed pressure tests. There are twelve good oxygen bottles, not fourteen.",
  },
  {
    id: "x1_acclimatise",
    chapters: [0],
    kind: "self",
    title: "Extra Hike to Adjust to Altitude",
    flavor: "Climb high, then sleep lower so bodies adjust. It costs a day of food.",
    cost: 1,
    minutes: 90,
    effects: { self: 5, trust: 1, momentum: -3 },
    target: "all",
    targetDelta: { stress: -3 },
    evidence: [
      { cap: "resilience", weight: 1, note: "Invested in the team's physical reserve." },
      { cap: "risk", weight: 1, note: "Traded supplies for time to adjust to altitude." },
    ],
    setFlags: ["acclimatised"],
    ascent: 100,
    result: "Everyone sleeps better. Dev grumbles about the lost day.",
  },
  {
    id: "x1_leave_early",
    chapters: [0],
    kind: "execution",
    title: "Leave Base Camp Early",
    flavor: "Skip the rest day and beat the other teams to the icefall.",
    cost: 0,
    minutes: 20,
    effects: { momentum: 2, delivery: -3, self: -3 },
    evidence: [{ cap: "risk", weight: -1.5, note: "Cut altitude adjustment short for speed." }],
    later: [
      {
        id: "altitude_headaches",
        inRounds: 3,
        title: "Two climbers wake with altitude headaches",
        text: "Ananya puts both on rest. The time you saved is gone — and then some.",
        tone: "bad",
        effects: { delivery: -4, momentum: -2 },
        target: "all",
        targetDelta: { stress: 5 },
        unless: "acclimatised",
      },
    ],
    ascent: 260,
    result: "You're the first team to reach the icefall. Your climbers are quieter than usual.",
  },
  {
    id: "x1_dinner",
    chapters: [0],
    kind: "people",
    title: "Shared Dinner: Why Are You Here?",
    flavor: "Everyone answers. You go first.",
    cost: 1,
    minutes: 60,
    effects: { trust: 5 },
    target: "all",
    targetDelta: { relationship: 3 },
    evidence: [
      { cap: "empathy", weight: 1, note: "Made room for people to share why they came." },
      { cap: "communication", weight: 1, note: "Showed openness by going first." },
    ],
    setFlags: ["knows_dev_pressure"],
    ascent: 120,
    result: "Dev talks about the grant — twice. Ananya watches him while he talks.",
  },
  {
    id: "x1_solo_plan",
    chapters: [0],
    kind: "strategy",
    title: "Plan the Route Alone Tonight",
    flavor: "You've read the reports. You know this mountain.",
    cost: 0,
    minutes: 60,
    effects: { delivery: 2, self: -3 },
    chars: { nima: { relationship: -5 } },
    evidence: [
      { cap: "delegation", weight: -1, note: "Planned the route without the scout." },
      {
        cap: "communication",
        weight: -1,
        note: "Decided before asking the people with the information.",
      },
    ],
    setFlags: ["solo_plan"],
    ascent: 80,
    result: "A tidy plan. Nima reads it and says nothing.",
  },
  {
    id: "x1_ask_nima",
    chapters: [0, 1],
    kind: "people",
    char: "nima",
    title: "Ask Nima What Worries Him",
    flavor: "Not the route. What worries him.",
    cost: 0,
    minutes: 20,
    chars: { nima: { relationship: 5 } },
    evidence: [
      { cap: "empathy", weight: 1, note: "Asked a quiet expert about his concerns." },
      { cap: "risk", weight: 1, note: "Found a hazard before choosing a route." },
    ],
    setFlags: ["knows_serac"],
    ascent: 100,
    result: "“The ice tower on the north ridge moved last night. I heard it.”",
  },

  // ── Day 2 · The Icefall
  {
    id: "x2_fix_ropes",
    chapters: [1],
    kind: "risk",
    title: "Fix Safety Ropes First",
    flavor: "An hour now, or a fall into a crack later.",
    cost: 1,
    minutes: 60,
    effects: { delivery: 5, momentum: -2 },
    evidence: [{ cap: "risk", weight: 2, note: "Spent time on safety before facing the danger." }],
    setFlags: ["ropes_fixed"],
    ascent: 170,
    result: "Every ladder has a safety rope. The team moves steadily, not quickly.",
  },
  {
    id: "x2_night_push",
    chapters: [1],
    kind: "execution",
    title: "Move Fast Through the Icefall",
    flavor: "Less time under the ice towers means less risk.",
    cost: 0,
    minutes: 30,
    effects: { delivery: -4, self: -3 },
    evidence: [{ cap: "risk", weight: -1, note: "Chose speed over safety in the icefall." }],
    later: [
      {
        id: "ladder_shift",
        inRounds: 2,
        title: "A ladder shifts under Lina",
        text: "Her harness catches her. She is bruised and shaken, and quiet for the rest of the day.",
        tone: "bad",
        effects: { delivery: -4, trust: -2 },
        chars: { lina: { stress: 12, relationship: -4 } },
        unless: "ropes_fixed",
      },
    ],
    ascent: 280,
    result: "You get through very fast. At the top, Lina's hands are shaking.",
  },
  {
    id: "x2_rotate_lead",
    chapters: [1, 2],
    kind: "execution",
    title: "Rotate the Lead Climber",
    flavor: "Everyone takes twenty minutes at the front, clearing the path. Nobody burns out.",
    cost: 1,
    minutes: 30,
    effects: { trust: 2 },
    target: "all",
    targetDelta: { stress: -3 },
    evidence: [{ cap: "delegation", weight: 2, note: "Shared the hardest work across the team." }],
    setFlags: ["delegated_today"],
    ascent: 170,
    result: "Each swap costs a minute. Nobody is exhausted at camp.",
  },
  {
    id: "x2_send_nima",
    chapters: [1],
    kind: "execution",
    char: "nima",
    title: "Send Nima Ahead to Scout",
    flavor: "He chooses the path. You follow it.",
    cost: 1,
    minutes: 45,
    effects: { delivery: 3 },
    chars: { nima: { relationship: 4, confidence: 6 } },
    evidence: [
      { cap: "delegation", weight: 1.5, note: "Let the scout choose the path." },
      { cap: "risk", weight: 1, note: "Got fresh information before deciding." },
    ],
    setFlags: ["scouted", "delegated_today"],
    ascent: 160,
    result: "Nima radios back: the south gully is safe; the north ridge is not.",
  },
  {
    id: "x2_radio_schedule",
    chapters: [1, 2],
    kind: "people",
    char: "lina",
    title: "Radio Check Every Two Hours",
    flavor: "Everyone reports: position, condition, one concern.",
    cost: 0,
    minutes: 15,
    effects: { delivery: 2, trust: 1 },
    chars: { lina: { relationship: 2 } },
    evidence: [
      { cap: "communication", weight: 1.5, note: "Made a regular time to share bad news." },
    ],
    setFlags: ["radio_schedule"],
    ascent: 90,
    result: "The first check-in finds a cold toe and a low battery. Small problems, caught early.",
  },
  {
    id: "x2_carry_extra",
    chapters: [1, 2],
    kind: "self",
    title: "Carry Extra Load Yourself",
    flavor: "Lead by example. Take the heaviest pack.",
    cost: 0,
    minutes: 30,
    effects: { momentum: 3, self: -5 },
    evidence: [
      { cap: "delegation", weight: -1, note: "Carried the team's load alone." },
      { cap: "resilience", weight: -1, note: "Spent own energy early in the climb." },
    ],
    ascent: 120,
    result: "The team is impressed. You're exhausted by noon.",
  },
  {
    id: "x2_talk_dev",
    chapters: [1, 2],
    kind: "people",
    char: "dev",
    title: "Quiet Word with Dev About Pace",
    flavor: "“How are *you* doing — not the project?”",
    cost: 1,
    minutes: 20,
    chars: { dev: { relationship: 4, stress: -5 } },
    evidence: [
      { cap: "empathy", weight: 1, note: "Separated the person from the mission." },
      { cap: "coaching", weight: 1, note: "Asked instead of instructing." },
    ],
    setFlags: ["dev_talked"],
    ascent: 120,
    result: "He laughs, then admits he isn't sleeping.",
  },
  {
    id: "x2_ration",
    chapters: [1, 2],
    kind: "execution",
    title: "Cut Rations by a Quarter",
    flavor: "Stretch the supplies. Everyone will manage.",
    cost: 0,
    minutes: 10,
    effects: { momentum: 6, self: -2, trust: -3 },
    target: "all",
    targetDelta: { stress: 4 },
    evidence: [{ cap: "empathy", weight: -1, note: "Cut rations without consulting the team." }],
    later: [
      {
        id: "weak_on_lines",
        inRounds: 3,
        title: "Climbers weakening on the ropes",
        text: "Two climbers are moving at half speed. Ananya says they aren't eating enough.",
        tone: "bad",
        effects: { delivery: -4 },
      },
    ],
    ascent: 80,
    result: "Supplies stretch. Dinner is quiet.",
  },

  // ── Day 3 · The Storm
  {
    id: "x3_share_intel",
    chapters: [2],
    kind: "people",
    title: "Tent Huddle: What Does Each of Us Know?",
    flavor: "Everyone says the one thing they know that others might not.",
    cost: 1,
    minutes: 30,
    effects: { delivery: 4, trust: 3 },
    evidence: [
      {
        cap: "communication",
        weight: 2,
        note: "Brought everyone's separate knowledge into one conversation.",
      },
      { cap: "risk", weight: 1, note: "Built a shared picture before deciding." },
    ],
    setFlags: ["shared_intel", "knows_oxygen", "knows_serac"],
    ascent: 180,
    result:
      "The ice tower, the oxygen count, the satellite link, Dev's health: for the first time you see it all together. It's worse than anyone thought. It's better to know.",
  },
  {
    id: "x3_weather",
    chapters: [2, 3],
    kind: "risk",
    char: "lina",
    title: "Ask Lina for the Latest Forecast",
    flavor: "It updates every six hours. How long will the good weather really last?",
    cost: 1,
    minutes: 20,
    effects: { delivery: 3 },
    chars: { lina: { relationship: 3 } },
    evidence: [{ cap: "risk", weight: 1.5, note: "Decided on current data, not hope." }],
    setFlags: ["weather_known"],
    ascent: 130,
    result: "The storm will stop for six hours tomorrow, from 04:00. Then it gets worse.",
  },
  {
    id: "x3_dig_in",
    chapters: [2],
    kind: "execution",
    title: "Reinforce the Tents Before Dark",
    flavor: "Snow walls, extra tent ropes, everyone outside for forty minutes.",
    cost: 1,
    minutes: 45,
    effects: { delivery: 4, self: -2 },
    evidence: [{ cap: "risk", weight: 1, note: "Protected the team's shelter in advance." }],
    ascent: 120,
    result: "At 02:00 the wind peaks. Every tent holds.",
  },
  {
    id: "x3_story",
    chapters: [2, 3],
    kind: "people",
    title: "Tell the Story of Why This Matters",
    flavor: "Not a pep talk. The real reason.",
    cost: 0,
    minutes: 20,
    effects: { trust: 3, self: 1 },
    evidence: [
      { cap: "communication", weight: 1, note: "Reminded a stressed team why the work matters." },
    ],
    ascent: 90,
    result: "Dev tells them what the beacon will measure. People listen differently afterwards.",
  },
  {
    id: "x3_melt_shifts",
    chapters: [2],
    kind: "execution",
    char: "marcus",
    title: "Put Marcus in Charge of Water",
    flavor: "Up here, water comes from melting snow. His system, his call.",
    cost: 1,
    minutes: 30,
    effects: { momentum: 3, delivery: 1 },
    chars: { marcus: { relationship: 4, confidence: 5 } },
    evidence: [
      { cap: "delegation", weight: 1.5, note: "Gave a specialist ownership of a critical system." },
    ],
    setFlags: ["delegated_today"],
    ascent: 130,
    result: "A schedule on the tent wall. Everyone drinks two litres.",
  },
  {
    id: "x3_night_watch",
    chapters: [2, 3],
    kind: "self",
    title: "Stay Up All Night on Watch",
    flavor: "Someone has to. It might as well be you.",
    cost: 0,
    minutes: 0,
    effects: { delivery: 2, self: -7 },
    evidence: [
      { cap: "resilience", weight: -2, note: "Stayed awake all night instead of sharing watch." },
      { cap: "delegation", weight: -1, note: "Didn't trust the team with the watch." },
    ],
    setFlags: ["hero_mode"],
    later: [
      {
        id: "misread_altimeter",
        inRounds: 2,
        title: "You misread the altitude",
        text: "Short of sleep, you stop for camp 200 m too low. The team pitches tents on a slope at risk of avalanche.",
        tone: "bad",
        effects: { delivery: -4, trust: -2 },
      },
    ],
    ascent: 80,
    result: "The storm is loud all night. By dawn, your head is heavy with tiredness.",
  },
  {
    id: "x3_sleep_shift",
    chapters: [2, 3],
    kind: "self",
    title: "Take a Sleep Shift — Trust the Schedule",
    flavor: "Four hours. Nima has the watch.",
    cost: 0,
    minutes: 30,
    effects: { self: 6 },
    chars: { nima: { relationship: 2 } },
    evidence: [
      {
        cap: "resilience",
        weight: 1.5,
        note: "Rested so your judgement stays clear through the storm.",
      },
      { cap: "delegation", weight: 0.5, note: "Trusted the team with the watch." },
    ],
    setFlags: ["rested"],
    ascent: 80,
    result: "You wake to a calm voice on the radio. Everything's fine.",
  },
  {
    id: "x3_overrule_marcus",
    chapters: [2, 3],
    kind: "stakeholder",
    char: "marcus",
    title: "Overrule Marcus on the Oxygen Numbers",
    flavor: "His numbers are too conservative. We'll manage.",
    cost: 0,
    minutes: 10,
    requiresFlag: "knows_oxygen",
    effects: { momentum: 2 },
    chars: { marcus: { relationship: -8, stress: 8 } },
    evidence: [
      { cap: "empathy", weight: -1, note: "Dismissed a specialist's concern." },
      { cap: "risk", weight: -1.5, note: "Ignored the data on oxygen, which keeps people alive." },
    ],
    setFlags: ["overruled_marcus"],
    later: [
      {
        id: "marcus_silent",
        inRounds: 3,
        title: "Marcus stops sharing supply updates",
        text: "You only learn the fuel is low when the stove starts to die.",
        tone: "bad",
        effects: { momentum: -5, delivery: -2 },
      },
    ],
    ascent: 80,
    result: "Marcus says “Understood.” He writes something in his notebook.",
  },

  // ── Day 4 · High Camp
  {
    id: "x4_pulse_ox",
    chapters: [3],
    kind: "risk",
    char: "ananya",
    title: "Oxygen-Level Check for Everyone",
    flavor: "Including you. Especially you.",
    cost: 1,
    minutes: 20,
    effects: { delivery: 3 },
    chars: { ananya: { relationship: 4 } },
    evidence: [
      { cap: "risk", weight: 2, note: "Measured the team's condition instead of assuming it." },
    ],
    setFlags: ["checked_sats"],
    ascent: 150,
    result:
      "Dev's blood oxygen is 74%, the lowest on the team. Ananya looks worried. Now it's a fact, not a feeling.",
  },
  {
    id: "x4_turnaround",
    chapters: [3, 4],
    kind: "strategy",
    title: "Set a Firm Turn-Back Time, Out Loud",
    flavor: "“If we're not on top by 11:00, we turn around. No discussion.”",
    cost: 1,
    minutes: 15,
    effects: { delivery: 5, trust: 2 },
    evidence: [
      {
        cap: "strategy",
        weight: 2,
        note: "Set a turn-back time before the pressure to reach the top hit.",
      },
      { cap: "communication", weight: 1, note: "Made the rule public so anyone can enforce it." },
    ],
    setFlags: ["turnaround_set"],
    ascent: 170,
    result: "Ananya nods. Dev looks at his watch and starts counting the hours.",
  },
  {
    id: "x4_short_rope",
    chapters: [3, 4],
    kind: "people",
    title: "Rope Up with the Weakest Climber",
    flavor: "Tie onto one rope with the weakest climber. Move together.",
    cost: 1,
    minutes: 30,
    effects: { delivery: 2, self: -3 },
    target: "most_stressed",
    targetDelta: { stress: -12, relationship: 5 },
    evidence: [
      { cap: "empathy", weight: 1.5, note: "Physically supported the most stressed climber." },
    ],
    ascent: 140,
    result: "You move more slowly. Nobody is left behind.",
  },
  {
    id: "x4_hide_symptom",
    chapters: [3],
    kind: "self",
    title: "Don't Mention Your Own Headache",
    flavor: "The leader can't be the problem. Not today.",
    cost: 0,
    minutes: 0,
    effects: { self: -4, momentum: 1 },
    evidence: [
      { cap: "integrity", weight: -1, note: "Hid own symptoms from the medic." },
      { cap: "resilience", weight: -1.5, note: "Hid exhaustion instead of dealing with it." },
    ],
    setFlags: ["hid_symptom"],
    later: [
      {
        id: "ananya_spots",
        inRounds: 2,
        title: "Ananya sees you stumbling",
        text: "You stumble twice on flat ground. She stops the team. Twenty minutes lost — and some trust.",
        tone: "bad",
        effects: { trust: -3, delivery: -4 },
      },
    ],
    ascent: 120,
    result: "You keep moving. The headache gets worse.",
  },
  {
    id: "x4_ask_dev",
    chapters: [3],
    kind: "people",
    char: "dev",
    title: "Ask Dev How He Really Feels",
    flavor: "Away from the others. No mission talk.",
    cost: 1,
    minutes: 20,
    chars: { dev: { relationship: 5, stress: -4 } },
    evidence: [
      { cap: "empathy", weight: 1.5, note: "Created space for a driven person to admit weakness." },
      { cap: "integrity", weight: 0.5, note: "Put the person before the goal." },
    ],
    setFlags: ["dev_honest"],
    ascent: 130,
    result: "“My chest feels wet when I breathe.” He's never said that to anyone.",
  },
  {
    id: "x4_extra_o2",
    chapters: [3, 4],
    kind: "self",
    title: "Open an Extra Oxygen Bottle for Yourself",
    flavor: "A clearer head for the decisions ahead.",
    cost: 0,
    minutes: 10,
    effects: { self: 5, momentum: -6 },
    evidence: [{ cap: "risk", weight: -0.5, note: "Used shared reserves for own comfort." }],
    ascent: 100,
    result: "Your head clears. Marcus updates the count without comment.",
  },
  {
    id: "x4_medic_veto",
    chapters: [3],
    kind: "strategy",
    char: "ananya",
    title: "Give Ananya the Final Say on Health",
    flavor: "“If you say someone must go down, they go down. That includes me.”",
    cost: 1,
    minutes: 10,
    effects: { delivery: 3, trust: 2 },
    chars: { ananya: { relationship: 6, confidence: 8 } },
    evidence: [
      { cap: "delegation", weight: 2, note: "Gave the expert the final say in her area." },
      { cap: "integrity", weight: 1, note: "Followed the same rule themself." },
    ],
    setFlags: ["medic_veto"],
    ascent: 160,
    result: "Ananya exhales. “Thank you. That changes how early I'll speak.”",
  },
  {
    id: "x4_skip_rest",
    chapters: [3],
    kind: "execution",
    title: "Skip the Rest Stop",
    flavor: "This high up, every hour counts.",
    cost: 0,
    minutes: 0,
    effects: { self: -4, delivery: -3 },
    evidence: [{ cap: "risk", weight: -1, note: "Skipped rest at very high altitude." }],
    ascent: 220,
    result: "You reach High Camp an hour early. Two people fall asleep before the stove is lit.",
  },

  // ── Day 5 · Summit Day
  {
    id: "x5_anyone_calls",
    chapters: [4],
    kind: "people",
    title: "Anyone Can Call “Turn Back”",
    flavor: "No explanation needed. No discussion on the rope.",
    cost: 1,
    minutes: 15,
    effects: { trust: 5, delivery: 3 },
    evidence: [
      { cap: "communication", weight: 1.5, note: "Gave everyone a say in whether to go on." },
      { cap: "integrity", weight: 1, note: "Shared the authority to stop." },
    ],
    setFlags: ["anyone_can_call"],
    ascent: 170,
    result: "Silence, then Lina: “Thank you. I'd have been afraid to say it.”",
  },
  {
    id: "x5_premortem",
    chapters: [4],
    kind: "risk",
    title: "Before We Go: What Could Go Wrong?",
    flavor: "“Imagine it's tonight and something went wrong. What was it?”",
    cost: 1,
    minutes: 30,
    effects: { delivery: 4 },
    evidence: [
      { cap: "risk", weight: 2, note: "Asked 'what could go wrong?' before summit day." },
      { cap: "strategy", weight: 1, note: "Planned for the ways it could fail." },
    ],
    setFlags: ["premortem"],
    ascent: 180,
    result:
      "Three answers: the satellite link, climbing down in the dark, and Dev. Each one gets a person in charge.",
  },
  {
    id: "x5_thank",
    chapters: [4],
    kind: "people",
    title: "Thank Each Climber by Name",
    flavor: "One sentence each. Something only they did.",
    cost: 1,
    minutes: 15,
    effects: { trust: 3 },
    target: "all",
    targetDelta: { relationship: 4 },
    evidence: [{ cap: "empathy", weight: 1.5, note: "Gave specific, individual recognition." }],
    setFlags: ["thanked_team"],
    ascent: 130,
    result: "Marcus pretends it's the wind making his eyes water.",
  },
  {
    id: "x5_credit_dev",
    chapters: [4],
    kind: "people",
    char: "dev",
    title: "Let Dev Place the Beacon",
    flavor: "It's his life's work. Let him place it himself.",
    cost: 0,
    minutes: 5,
    blockedByFlag: "dev_evacuated",
    chars: { dev: { relationship: 6, confidence: 5 } },
    evidence: [
      { cap: "coaching", weight: 1, note: "Created a moment of ownership for a team member." },
      { cap: "integrity", weight: 1, note: "Gave credit to the person whose work it is." },
    ],
    setFlags: ["shared_credit"],
    ascent: 120,
    result: "Dev can't speak for a second.",
  },
  {
    id: "x5_summit_fever",
    chapters: [4],
    kind: "execution",
    title: "Ignore the Clock — We're So Close",
    flavor: "The summit is right there.",
    cost: 0,
    minutes: 0,
    effects: { momentum: 4 },
    evidence: [
      { cap: "risk", weight: -2, note: "Broke the turn-back time to reach the top." },
      { cap: "integrity", weight: -1, note: "Broke a rule they had set for everyone." },
    ],
    setFlags: ["summit_fever"],
    later: [
      {
        id: "dark_descent",
        inRounds: 1,
        title: "Descending in the dark",
        text: "You climb down in the dark at 7,900 m. Lina loses a glove. Everyone gets down, but only just.",
        tone: "bad",
        effects: { delivery: -8, self: -4, trust: -3 },
      },
    ],
    ascent: 280,
    result: "We are climbing higher, and it is getting late. Soon it will be dark.",
  },
  {
    id: "x5_still",
    chapters: [4],
    kind: "self",
    title: "Two Minutes of Stillness",
    flavor: "Before the rope moves, you breathe.",
    cost: 0,
    minutes: 5,
    effects: { self: 5 },
    evidence: [{ cap: "resilience", weight: 1, note: "Paused before the biggest decision." }],
    setFlags: ["rested"],
    ascent: 70,
    result: "The mountain is very quiet. So are you.",
  },
  {
    id: "x5_backup",
    chapters: [3, 4],
    kind: "strategy",
    char: "lina",
    title: "Prepare a Lower Backup Beacon",
    flavor: "If you can't reach the top, a spare beacon lower down still sends data.",
    cost: 1,
    minutes: 30,
    effects: { delivery: 3, momentum: -2 },
    chars: { lina: { relationship: 3 } },
    evidence: [
      {
        cap: "strategy",
        weight: 2,
        note: "Built a backup plan that saves most of the goal.",
      },
      { cap: "risk", weight: 1, note: "Reduced dependence on a single outcome." },
    ],
    setFlags: ["backup_beacon"],
    ascent: 120,
    result:
      "Lina sets up the spare beacon. “Seventy percent of the science, with none of the summit risk.”",
  },

  {
    id: "x_cache",
    chapters: [1, 3],
    kind: "execution",
    char: "marcus",
    title: "Recover the Supply Cache",
    flavor: "Marcus left fuel and oxygen here on an earlier practice climb.",
    cost: 1,
    minutes: 40,
    effects: { momentum: 7, self: -2 },
    chars: { marcus: { relationship: 2 } },
    evidence: [
      { cap: "strategy", weight: 1, note: "Replenished critical reserves before they ran out." },
    ],
    ascent: 60,
    result: "Two full oxygen bottles and fuel for three days. Marcus allows himself a small smile.",
  },

  // ── Universal
  {
    id: "u_tea",
    chapters: [0, 1, 2, 3, 4],
    kind: "people",
    title: "Brew Tea for the Quietest Climber",
    flavor: "Whoever you've heard from least.",
    cost: 0,
    minutes: 15,
    target: "lowest_relationship",
    targetDelta: { relationship: 5, stress: -3 },
    evidence: [{ cap: "empathy", weight: 1, note: "Sought out the least-heard team member." }],
    ascent: 80,
    result: "In fifteen minutes, one real worry comes out.",
  },
  {
    id: "u_radio_base",
    chapters: [0, 1, 2, 3, 4],
    kind: "stakeholder",
    title: "Radio Base Camp with a Status",
    flavor: "Position, condition, plan, next check-in.",
    cost: 0,
    minutes: 10,
    effects: { momentum: 1, delivery: 1 },
    evidence: [
      { cap: "communication", weight: 0.75, note: "Updated base camp without being asked." },
    ],
    ascent: 70,
    result: "Base Camp replies. Someone down there knows where you are.",
  },
  {
    id: "u_break_trail",
    chapters: [0, 1, 2, 3, 4],
    kind: "execution",
    title: "Clear the Path Yourself",
    flavor: "Knee-deep snow. You're strong. Go.",
    cost: 0,
    minutes: 30,
    effects: { self: -3 },
    evidence: [
      { cap: "delegation", weight: -1, note: "Did the physical work instead of rotating it." },
    ],
    ascent: 160,
    result: "Progress. Your legs will remember this tomorrow.",
  },
];

// ─────────────────────────────────────────────────────────────── Events

const EVENTS: GameEvent[] = [
  {
    id: "xe_serac",
    chapters: [1],
    severity: "minor",
    from: "nima",
    title: "Ice tower collapses on the north ridge",
    text: "A tower of ice the size of a house falls across the north route at 09:12.",
    weight: 3,
    outcome: { effects: { self: -2 }, result: "Nobody was on it. Everyone saw it." },
    tone: "warn",
  },
  {
    id: "xe_gear_fail",
    chapters: [1, 2, 3],
    severity: "minor",
    from: "lina",
    title: "Lina's boot-spike strap snaps",
    text: "It happens on a steep slope. She stops her own fall with her ice axe. Fixing it with frozen fingers takes twenty minutes.",
    weight: 4,
    blockedByFlag: "gear_checked",
    outcome: {
      effects: { delivery: -3 },
      chars: { lina: { stress: 8 } },
      result: "Gear that wasn't checked at Base Camp failed high on the mountain.",
    },
    tone: "bad",
  },
  {
    id: "xe_whiteout",
    chapters: [2, 3],
    severity: "minor",
    from: "system",
    title: "Whiteout: you can only see five metres",
    text: "Snow and cloud hide everything except the rope in front of you.",
    weight: 3,
    outcome: { effects: { delivery: -2, self: -2 }, result: "Everything takes twice as long." },
    tone: "warn",
  },
  {
    id: "xe_base_check",
    chapters: [1, 2, 3, 4],
    severity: "minor",
    from: "system",
    title: "Base Camp: “Report your position”",
    text: "They haven't heard from you in six hours. They are getting ready to start a search.",
    weight: 2,
    blockedByFlag: "radio_schedule",
    outcome: {
      effects: { momentum: -2, self: -1 },
      result: "You spend twenty minutes calming Base Camp down.",
    },
    tone: "warn",
  },
  {
    id: "xe_quiet_dinner",
    chapters: [1, 2, 3],
    severity: "minor",
    from: "system",
    title: "Nobody talks at dinner",
    text: "Five people, one stove, no words.",
    weight: 3,
    when: (s) => s.metrics.trust < 50,
    outcome: { effects: { trust: -2, self: -2 }, result: "Low trust shows up as silence first." },
    tone: "warn",
  },
  {
    id: "xe_clear_dawn",
    chapters: [1, 2, 3, 4],
    severity: "minor",
    from: "system",
    title: "A perfectly clear dawn",
    text: "The summit ridge glows orange. Someone laughs for the first time in two days.",
    weight: 2,
    when: (s) => s.metrics.delivery >= 70,
    outcome: {
      effects: { self: 3, trust: 2 },
      result: "Good preparation makes good luck more likely.",
    },
    tone: "good",
  },
  {
    id: "xe_nima_warning",
    chapters: [1, 2],
    severity: "minor",
    from: "nima",
    title: "Nima: “You didn't ask me about the ridge.”",
    text: "He says it to Marcus, not to you. Marcus tells you later.",
    weight: 3,
    requiresFlag: "solo_plan",
    blockedByFlag: "knows_serac",
    outcome: {
      effects: { trust: -3 },
      chars: { nima: { relationship: -4 } },
      evidence: [
        {
          cap: "communication",
          weight: -0.5,
          note: "An expert's warning went to others instead of the leader.",
        },
      ],
      result: "The warning reached the team, but not you.",
    },
    tone: "bad",
  },
  {
    id: "xe_empty",
    chapters: [1, 2, 3, 4],
    severity: "critical",
    from: "coach",
    title: "You're running on empty",
    text: "You've tied the same knot three times. You snapped at Marcus over nothing.",
    weight: 8,
    when: (s) => s.metrics.self < 35,
    choices: [
      {
        id: "rest",
        label: "Stop. Eat and drink for twenty minutes.",
        detail: "Nima leads while you recover.",
        minutes: 20,
        effects: { self: 10 },
        chars: { nima: { relationship: 2 } },
        evidence: [{ cap: "resilience", weight: 2, note: "Noticed own exhaustion and recovered." }],
        setFlags: ["rested"],
        result: "You come back slower, but thinking clearly.",
      },
      {
        id: "push",
        label: "Push on. No time.",
        detail: "You'll rest at camp.",
        effects: { delivery: -2, self: -3, trust: -2 },
        evidence: [
          { cap: "resilience", weight: -2, note: "Ignored clear signs of exhaustion at altitude." },
        ],
        result: "Your judgement is now the team's biggest risk.",
      },
    ],
  },
  {
    id: "xe_dev_alone",
    chapters: [2, 3],
    severity: "critical",
    from: "dev",
    title: "Dev wants to go ahead alone",
    text: "“Let me take the beacon up to the next camp tonight. I'm the fastest. I'll wait for you there.”",
    weight: 5,
    blockedByFlag: "dev_talked",
    choices: [
      {
        id: "private",
        label: "Talk it through privately",
        detail: "Ask what's driving the urgency.",
        minutes: 20,
        effects: { trust: 2 },
        chars: { dev: { relationship: 3, stress: -4 } },
        setFlags: ["dev_talked"],
        evidence: [
          { cap: "coaching", weight: 1.5, note: "Asked about the reason behind a risky request." },
        ],
        result: "It's the grant. He says it out loud for the first time. He stays.",
      },
      {
        id: "order",
        label: "Order him to stay with the team",
        detail: "No solo climbing. Final.",
        effects: { delivery: 3 },
        chars: { dev: { relationship: -6, stress: 6 } },
        evidence: [
          { cap: "communication", weight: -0.5, note: "Ended a conversation with an order." },
        ],
        result: "He stays. He's not talking to you.",
      },
      {
        id: "let_go",
        label: "Let him go — with Nima",
        detail: "Two fast climbers ahead of the storm.",
        effects: { momentum: 2, delivery: -5 },
        chars: { nima: { stress: 10 } },
        evidence: [{ cap: "risk", weight: -1.5, note: "Split the team with a storm coming." }],
        later: [
          {
            id: "split_team",
            inRounds: 2,
            title: "The split team loses radio contact",
            text: "Four hours of silence from Dev and Nima. They're fine, but the waiting wears you out.",
            tone: "bad",
            effects: { self: -5, trust: -2 },
          },
        ],
        result: "Two head torches disappear up the slope.",
      },
    ],
  },
  {
    id: "xe_regulator",
    chapters: [3, 4],
    severity: "critical",
    from: "marcus",
    title: "Marcus: an oxygen valve is leaking",
    text: "Lina's oxygen valve is hissing. She has maybe two hours of oxygen left.",
    weight: 5,
    choices: [
      {
        id: "share",
        label: "Give Lina your own oxygen",
        detail: "You swap bottles and climb on less.",
        effects: { self: -5, trust: 4 },
        chars: { lina: { relationship: 6, stress: -6 } },
        evidence: [
          { cap: "empathy", weight: 1.5, note: "Gave up their own reserve for a team member." },
          { cap: "integrity", weight: 0.5, note: "Absorbed the cost personally." },
        ],
        result: "Lina stares at you, then clips it on.",
      },
      {
        id: "redistribute",
        label: "Share out the reserves evenly",
        detail: "Everyone gives a little.",
        minutes: 20,
        effects: { momentum: -4, delivery: 2 },
        evidence: [
          { cap: "strategy", weight: 1, note: "Spread a shortage across the team fairly." },
        ],
        result: "Marcus works out the numbers. Everyone has just enough.",
      },
      {
        id: "hope",
        label: "Tape the valve and keep going",
        detail: "It might hold.",
        effects: { momentum: 1 },
        evidence: [{ cap: "risk", weight: -2, note: "Risked an oxygen failure on hope alone." }],
        later: [
          {
            id: "tape_fails",
            inRounds: 1,
            title: "The tape fails at 7,800 m",
            text: "Lina runs short of oxygen on the ropes. Ananya gets her down. The team is shaken.",
            tone: "bad",
            effects: { delivery: -7, trust: -4 },
            chars: { lina: { stress: 15, relationship: -6 } },
          },
        ],
        result: "The hissing stops, for now.",
      },
    ],
  },
  {
    id: "xe_load_argument",
    chapters: [1, 2],
    severity: "critical",
    from: "marcus",
    title: "Nima and Marcus argue over the loads",
    text: "Nima wants lighter packs to move fast. Marcus wants the reserve oxygen carried. They start shouting.",
    weight: 4,
    when: (s) => s.metrics.trust < 62,
    choices: [
      {
        id: "facts",
        label: "Put the numbers and the route side by side",
        detail: "Get both experts to solve it together.",
        minutes: 20,
        effects: { trust: 3, delivery: 2 },
        chars: { nima: { relationship: 3 }, marcus: { relationship: 3 } },
        evidence: [
          { cap: "empathy", weight: 1, note: "Turned an argument into joint problem-solving." },
        ],
        result: "Dev and Nima, the two strongest, carry the reserve bottles. Both can accept that.",
      },
      {
        id: "side",
        label: "Side with Marcus",
        detail: "Safety first.",
        effects: { delivery: 2 },
        chars: { nima: { relationship: -6 }, marcus: { relationship: 3 } },
        evidence: [
          {
            cap: "communication",
            weight: -0.5,
            note: "Picked a side without dealing with the other concern.",
          },
        ],
        result: "Nima shrugs and picks up the heavy pack.",
      },
      {
        id: "ignore",
        label: "Let them sort it out",
        detail: "They're professionals.",
        effects: { trust: -3, delivery: -2 },
        evidence: [{ cap: "empathy", weight: -1, note: "Avoided a conflict on the team." }],
        result: "They sort it out by not speaking to each other.",
      },
    ],
  },
];

// ─────────────────────────────────────────────────────────────── Command Tent crises

const CRISES: Crisis[] = [
  {
    id: "xc_loadout",
    phase: "Camp I",
    timeLabel: "Day 1 · 19:00",
    title: "Sharing the Loads",
    severity: "HIGH",
    summary:
      "You are at Camp I. Tomorrow you cross the icefall. Tonight the team decides how to carry the oxygen — you can't get more up here. Everyone has an opinion. Only Marcus knows the real count.",
    stakeholders: ["Marcus (Logistics)", "Dev (Research)", "Ananya (Medic)"],
    options: [
      {
        id: "x_equal",
        label: "Option A: Equal Reserves for Everyone",
        description:
          "Every climber carries the same number of spare oxygen bottles. No one is worth less than anyone else.",
        tradeoffs:
          "Fair and trusted. But heavy packs slow the team, and nobody has enough oxygen to try for the top alone.",
        effects: { trust: 5, momentum: -3, delivery: 2 },
      },
      {
        id: "x_frontload",
        label: "Option B: Most Oxygen to Dev and Nima",
        description:
          "Your two strongest climbers, Dev and Nima, carry most of the spare oxygen. The others support them.",
        tradeoffs:
          "Best chance of reaching the summit. But on day one, it tells three people they are only support.",
        effects: { momentum: 4, trust: -4, delivery: 1 },
      },
      {
        id: "x_carry_extra",
        label: "Option C: Carry Extra — Move Slower",
        description: "Take every bottle, even the two that failed testing. Accept a slower pace.",
        tradeoffs:
          "More oxygen on paper. But you'll be slower in the icefall, and two bottles may not work.",
        effects: { delivery: 5, momentum: -4, self: -3 },
      },
    ],
    outcomes: {
      x_equal: {
        summary:
          "Packs are heavy, but nobody feels ranked. Dev worries out loud about the oxygen numbers.",
        leadershipLesson: "Fairness is a resource too. It builds trust you will need later.",
        stakeholderReaction: "Ananya nods. Marcus balances every pack to the gram.",
      },
      x_frontload: {
        summary: "Dev and Nima carry the spare oxygen. Lina and Marcus look at each other.",
        leadershipLesson: "Putting the goal first can quietly tell people where they rank.",
        stakeholderReaction: "Lina: “So we're the porters.” She says it like a joke.",
      },
      x_carry_extra: {
        summary: "Every bottle goes in. The packs are very heavy.",
        leadershipLesson: "A backup you haven't checked is not a real backup.",
        stakeholderReaction: "Marcus: “Two of those bottles failed testing. You know that, right?”",
      },
    },
  },
  {
    id: "xc_route",
    phase: "The Icefall",
    timeLabel: "Day 2 · 09:30",
    title: "The Icefall Route",
    severity: "CRITICAL",
    summary:
      "There are two ways up the icefall to Camp II. The north ridge is three hours faster, but it passes under towers of ice that can fall. The south gully is slower and safe from ice. But rocks fall there after noon.",
    stakeholders: ["Nima (Scout)", "Dev (Research)", "The whole team"],
    options: [
      {
        id: "x_north",
        label: "Option A: North Ridge — Fast, Under the Ice",
        description: "Cross under the ice quickly, one at a time. No stopping.",
        tradeoffs:
          "Saves three hours of oxygen and food. If the ice tower moves again, one mistake could kill someone.",
        effects: { momentum: 5, delivery: -5 },
      },
      {
        id: "x_south",
        label: "Option B: South Gully — Slow and Steady",
        description:
          "Longer and steeper. You must be out before rocks start falling in the afternoon.",
        tradeoffs: "Costs supplies and energy. Avoids the biggest danger: falling ice.",
        effects: { delivery: 5, momentum: -4, self: -2 },
      },
      {
        id: "x_wait",
        label: "Option C: Wait a Day — Nima Scouts Both",
        description: "Stay at Camp I for a day. Nima checks both routes and decides.",
        tradeoffs:
          "Uses up a day of good weather. Puts the decision with the person who can see the ice.",
        effects: { delivery: 4, trust: 3, momentum: -5, self: 2 },
      },
    ],
    outcomes: {
      x_north: {
        summary:
          "The team moves fast under the ice. How it goes depends on what you knew before you chose.",
        leadershipLesson:
          "Speed is only a good plan if you've listened to the people who can see the risk.",
        stakeholderReaction: "Nima clips onto the rope without a word.",
      },
      x_south: {
        summary: "A long, hard day. Everyone reaches Camp II tired but unhurt.",
        leadershipLesson: "Choosing the slower path on purpose is a decision, not a loss of nerve.",
        stakeholderReaction: "Dev checks the forecast. Twice.",
      },
      x_wait: {
        summary:
          "Nima returns in the evening: the ridge is dangerous, the gully is good. The team fully trusts the route.",
        leadershipLesson:
          "Giving a decision to the person closest to the information is leadership, not avoiding responsibility.",
        stakeholderReaction: "Nima: “Tomorrow, the gully. I'll lead.”",
      },
    },
  },
  {
    id: "xc_storm",
    phase: "Storm at Camp II",
    timeLabel: "Day 3 · 11:00",
    title: "Storm Front",
    severity: "CRITICAL",
    summary:
      "You are at Camp II. The wind is 70 km/h and rising. The forecast shows a possible six-hour break tomorrow. Waiting uses supplies. Moving puts everyone at risk.",
    stakeholders: ["Whole team", "Marcus (Supplies)", "Lina (Weather)"],
    options: [
      {
        id: "x_hold",
        label: "Option A: Hold at Camp II",
        description: "Stay in the tents. Melt snow, rest and wait for the break.",
        tradeoffs: "Safe from the wind. Burns a day of fuel and oxygen you may need on summit day.",
        effects: { delivery: 5, momentum: -6, self: 2 },
      },
      {
        id: "x_descend",
        label: "Option B: Go Down to Camp I, Then Climb Back",
        description: "Go lower, where the air has more oxygen. Recover, then climb back up.",
        tradeoffs:
          "Best for people's health. Climbing the same ground twice costs energy and morale.",
        effects: { delivery: 6, momentum: -4, self: -4, trust: 2 },
      },
      {
        id: "x_gap",
        label: "Option C: Climb to Camp III When the Wind Drops",
        description:
          "Leave as soon as the wind drops. Try to reach Camp III before the next storm.",
        tradeoffs:
          "Keeps the summit chance alive. If the break ends early, you're stuck in the open below Camp III.",
        effects: { momentum: 5, delivery: -6, self: -2 },
      },
    ],
    outcomes: {
      x_hold: {
        summary:
          "Thirty hours in the tents, then the storm passes. Marcus counts the fuel and looks very worried.",
        leadershipLesson: "Waiting has a cost. Make sure you know what it is.",
        stakeholderReaction: "Ananya: “Everyone is still healthy. That matters.”",
      },
      x_descend: {
        summary:
          "You go down, then climb back up. Bodies recover. The mood drops, then rises again.",
        leadershipLesson: "Going back to move forward is hard to explain — and often right.",
        stakeholderReaction: "Dev is furious for an hour, then quietly thankful.",
      },
      x_gap: {
        summary:
          "You move in the break. Whether it lasts depends on Lina's forecast — and whether you asked for it.",
        leadershipLesson: "Bold moves need up-to-date data. Hope is not a forecast.",
        stakeholderReaction: "Lina watches the air-pressure gauge the whole way.",
      },
    },
  },
  {
    id: "xc_oxygen",
    phase: "Storm at Camp II",
    timeLabel: "Day 3 · 20:00",
    title: "The Oxygen Numbers",
    severity: "HIGH",
    summary:
      "The storm has cost a day. Marcus shows the numbers: there isn't enough oxygen for all five to reach the top. Someone, or everyone, must change plans.",
    stakeholders: ["Marcus (Logistics)", "Whole team"],
    options: [
      {
        id: "x_tell_all",
        label: "Option A: Tell Everyone the Real Numbers",
        description: "Write the numbers on the tent wall. Decide together who goes to the top.",
        tradeoffs: "Hard conversation, possible disappointment. Nobody is surprised later.",
        effects: { trust: 5, momentum: -1, self: -2 },
      },
      {
        id: "x_self_ration",
        label: "Option B: Quietly Ration Your Own Oxygen",
        description: "Take less yourself. Don't burden the team.",
        tradeoffs:
          "Keeps spirits up today. Tomorrow your thinking suffers — and the team doesn't know why.",
        effects: { self: -6, momentum: 3 },
      },
      {
        id: "x_cut_one",
        label: "Option C: Cut One Climber from the Summit Team Now",
        description: "Decide tonight. One person stays at High Camp.",
        tradeoffs: "The numbers work. The person you cut will remember how you did it.",
        effects: { delivery: 4, momentum: 4, trust: -4 },
      },
    ],
    outcomes: {
      x_tell_all: {
        summary:
          "Lina offers to stay at High Camp and run the satellite link. Nobody had to ask her.",
        leadershipLesson: "Shared truth lets people make the sacrifice themselves.",
        stakeholderReaction: "Marcus: “First time a leader has read my spreadsheet out loud.”",
      },
      x_self_ration: {
        summary: "You use less oxygen. Nobody knows.",
        leadershipLesson: "Struggling in silence protects feelings, but it hides the risk.",
        stakeholderReaction: "Ananya notices your lips are blue at dinner.",
      },
      x_cut_one: {
        summary: "You choose Marcus. He accepts it calmly. Too calmly.",
        leadershipLesson: "The right answer, decided alone, can still be the wrong way to decide.",
        stakeholderReaction: "Marcus: “Understood.” Nothing else all evening.",
      },
    },
  },
  {
    id: "xc_hape",
    phase: "High Camp",
    timeLabel: "Day 4 · 16:00",
    title: "Ananya's Warning",
    severity: "CRITICAL",
    summary:
      "At High Camp, Ananya takes you aside. Dev's blood oxygen is down to 71%, and his lungs crackle. It's early fluid in the lungs (HAPE). Dev says he's fine. The summit is tomorrow, and this expedition exists because of him.",
    stakeholders: ["Ananya (Medic)", "Dev (Research Lead)", "Whole team"],
    options: [
      {
        id: "x_evacuate",
        label: "Option A: Send Dev Down with Ananya Tonight",
        description:
          "Going down is the only cure. They go down to Camp III; the climb continues without them.",
        tradeoffs: "Saves Dev. The team loses its medic and its research lead for summit day.",
        effects: { delivery: 6, trust: 3, momentum: -4 },
      },
      {
        id: "x_dex",
        label: "Option B: Give Medicine, Continue, Check Hourly",
        description: "Give him medicine (a steroid) and extra oxygen. Check him again at 01:00.",
        tradeoffs:
          "Keeps the team together. If he gets worse above 8,000 m, rescue is almost impossible.",
        effects: { momentum: 4, delivery: -5 },
      },
      {
        id: "x_dev_decides",
        label: "Option C: Let Dev Decide — It's His Research",
        description: "He's an adult and knows the stakes.",
        tradeoffs:
          "Respects his right to choose. But it gives a medical decision to the person least able to make it.",
        effects: { momentum: 3, trust: -2, delivery: -6 },
      },
    ],
    outcomes: {
      x_evacuate: {
        summary:
          "Dev argues, then cries, then goes down. By midnight he is at Camp III, and his blood oxygen is back up to 85%.",
        leadershipLesson:
          "Sometimes leadership means making the decision someone can't make for themselves.",
        stakeholderReaction: "Ananya grips your arm: “Thank you for not making me fight you.”",
      },
      x_dex: {
        summary: "Dev improves overnight — a little. Everyone is watching him now.",
        leadershipLesson: "Treating a warning sign with drugs doesn't make the danger go away.",
        stakeholderReaction: "Ananya sleeps with her stethoscope on.",
      },
      x_dev_decides: {
        summary: "Dev decides to continue. Of course he does.",
        leadershipLesson:
          "Respecting someone's choice is different from letting a sick person make a medical decision.",
        stakeholderReaction: "Ananya stops speaking to you, except about health readings.",
      },
    },
  },
  {
    id: "xc_summit",
    phase: "Summit Day",
    timeLabel: "Day 5 · 09:00",
    title: "Summit or Turn Back",
    severity: "CRITICAL",
    summary:
      "You are 300 m below the summit. The wind is rising earlier than forecast. The team is looking at you, and at each other.",
    stakeholders: ["Whole team", "The research programme"],
    options: [
      {
        id: "x_pair",
        label: "Option A: Strongest Two Go Up — Turn Back at 11:00",
        description:
          "Two go up with the beacon. Everyone else waits on the ridge and guards the ropes.",
        tradeoffs:
          "Best chance of reaching the goal, with a firm safety rule. Not everyone stands on top.",
        effects: { trust: 3, delivery: 3, momentum: 5 },
      },
      {
        id: "x_all",
        label: "Option B: Whole Team Pushes Together",
        description: "We came up together, so we go to the top together.",
        tradeoffs:
          "Powerful if everyone is strong. But the slowest climber sets the pace, and time is running out.",
        effects: { trust: 5, delivery: -4, momentum: 2 },
      },
      {
        id: "x_turn",
        label: "Option C: Turn Back — Set Up the Beacon Lower",
        description:
          "Set up the beacon on the ridge below the top. Go down while the weather is good.",
        tradeoffs:
          "Everyone comes home. You get only part of the science, unless you prepared a backup.",
        effects: { delivery: 6, momentum: -6, trust: 2 },
      },
    ],
    outcomes: {
      x_pair: {
        summary:
          "Two climbers reach the summit at 10:41. The beacon blinks green. Everyone is back at High Camp before dark.",
        leadershipLesson:
          "A rule you set before the pressure comes is what gets you through the pressure.",
        stakeholderReaction: "Cheers come over the radio from High Camp.",
      },
      x_all: {
        summary:
          "The whole team moves up together. Whether it works depends on who was really strong enough.",
        leadershipLesson: "Including everyone is a good value. It still has to fit the conditions.",
        stakeholderReaction: "Everyone clips in. Nobody says what they're thinking.",
      },
      x_turn: {
        summary:
          "The beacon starts sending data from the ridge at 7,950 m. Everyone walks back into High Camp.",
        leadershipLesson: "Turning back is a summit decision too.",
        stakeholderReaction: "Ananya hugs you. Dev stares at the summit for a long time.",
      },
    },
  },
];

// ─────────────────────────────────────────────────────────────── Crisis consequences

const CRISIS_EXTRAS: Record<string, (s: GameState) => Omit<Outcome, "result">> = {
  x_equal: () => ({
    evidence: [
      { cap: "empathy", weight: 1, note: "Shared scarce oxygen fairly across the team." },
      { cap: "integrity", weight: 1, note: "Treated everyone as equally important." },
    ],
  }),
  x_frontload: () => ({
    chars: { lina: { relationship: -5 }, marcus: { relationship: -4 } },
    evidence: [
      { cap: "strategy", weight: 1, note: "Used resources to give the goal the best chance." },
      { cap: "empathy", weight: -1, note: "Ranked teammates publicly on day one." },
    ],
  }),
  x_carry_extra: (s) =>
    s.flags.includes("knows_oxygen")
      ? {
          evidence: [
            { cap: "risk", weight: -1, note: "Relied on oxygen bottles known to be faulty." },
          ],
        }
      : { evidence: [{ cap: "risk", weight: 0.5, note: "Carried the biggest possible reserve." }] },
  x_north: (s) =>
    s.flags.includes("knows_serac") || s.flags.includes("scouted")
      ? {
          evidence: [
            {
              cap: "risk",
              weight: -2,
              note: "Took the route under the ice after being warned about it.",
            },
          ],
          chars: { nima: { relationship: -8, stress: 10 } },
          later: [
            {
              id: "serac_near_miss",
              inRounds: 1,
              title: "Near-miss under the ice towers",
              text: "Ice rattles down 20 m behind the last climber. Nima doesn't look at you for an hour.",
              tone: "bad",
              effects: { trust: -5, self: -3 },
            },
          ],
        }
      : {
          evidence: [
            {
              cap: "risk",
              weight: -1,
              note: "Chose the fastest route without asking the scout.",
            },
          ],
          later: [
            {
              id: "serac_near_miss",
              inRounds: 1,
              title: "Near-miss under the ice towers",
              text: "Ice falls across the route minutes after the team passes. Nima: “I would have told you, if you'd asked.”",
              tone: "bad",
              effects: { trust: -3, self: -3 },
              chars: { nima: { relationship: -4 } },
            },
          ],
        },
  x_south: () => ({
    evidence: [
      { cap: "risk", weight: 1.5, note: "Chose the slower route to remove a major hazard." },
    ],
    chars: { nima: { relationship: 3 } },
  }),
  x_wait: () => ({
    chars: { nima: { relationship: 8, confidence: 8 } },
    evidence: [
      { cap: "delegation", weight: 2, note: "Handed the route decision to the scout." },
      { cap: "risk", weight: 1, note: "Traded time for certainty." },
    ],
  }),
  x_hold: () => ({
    evidence: [{ cap: "risk", weight: 1, note: "Spent supplies to stay safe." }],
  }),
  x_descend: () => ({
    evidence: [
      { cap: "strategy", weight: 1.5, note: "Went back down to protect the team's health." },
      { cap: "resilience", weight: 1, note: "Accepted a hard, unpopular reset." },
    ],
    target: "all",
    targetDelta: { stress: -6 },
  }),
  x_gap: (s) =>
    s.flags.includes("weather_known")
      ? {
          effects: { delivery: 5 },
          evidence: [
            { cap: "strategy", weight: 1.5, note: "Timed a bold move using the latest forecast." },
          ],
        }
      : {
          evidence: [
            {
              cap: "risk",
              weight: -1.5,
              note: "Moved in a break in the storm without the latest forecast.",
            },
          ],
          later: [
            {
              id: "caught_ledge",
              inRounds: 1,
              title: "Caught in the open",
              text: "The break ends two hours early. The team spends the night in the open, without tents. Everyone gets early frostbite on their fingers.",
              tone: "bad",
              effects: { delivery: -6, self: -4 },
              target: "all",
              targetDelta: { stress: 8 },
            },
          ],
        },
  x_tell_all: () => ({
    chars: { marcus: { relationship: 6 }, lina: { relationship: 3 } },
    evidence: [
      { cap: "integrity", weight: 2, note: "Shared hard numbers with the whole team." },
      { cap: "communication", weight: 1, note: "Let the team solve the shortage together." },
    ],
    setFlags: ["team_chose"],
  }),
  x_self_ration: () => ({
    evidence: [
      { cap: "resilience", weight: -1.5, note: "Hid that they were short of oxygen." },
      { cap: "communication", weight: -1, note: "Solved a team problem in secret." },
    ],
    setFlags: ["hid_symptom"],
  }),
  x_cut_one: () => ({
    chars: { marcus: { relationship: -10, stress: 8 } },
    evidence: [
      { cap: "strategy", weight: 1, note: "Resolved the shortage decisively." },
      { cap: "empathy", weight: -1.5, note: "Cut a team member without involving them." },
    ],
  }),
  x_evacuate: () => ({
    chars: { ananya: { relationship: 8 }, dev: { relationship: -2, stress: -10 } },
    evidence: [
      { cap: "integrity", weight: 2, note: "Put a life above the goal." },
      { cap: "risk", weight: 1.5, note: "Acted on an early medical warning." },
    ],
    setFlags: ["dev_evacuated"],
  }),
  x_dex: (s) =>
    s.flags.includes("medic_veto")
      ? {
          chars: { ananya: { relationship: -3 } },
          evidence: [
            {
              cap: "risk",
              weight: -1,
              note: "Carried on despite an early warning, even though the medic had the final say.",
            },
          ],
        }
      : {
          chars: { ananya: { relationship: -6, stress: 8 } },
          evidence: [
            {
              cap: "risk",
              weight: -1.5,
              note: "Used drugs to hide a warning sign and keep the goal alive.",
            },
          ],
          later: [
            {
              id: "dev_worse",
              inRounds: 2,
              title: "Dev gets worse on summit morning",
              text: "At 02:00 he can't stand. A night rescue at 7,600 m. Everyone gets down. Nobody reaches the summit.",
              tone: "bad",
              effects: { delivery: -8, self: -5, trust: -3 },
            },
          ],
        },
  x_dev_decides: () => ({
    chars: { ananya: { relationship: -10, stress: 10 }, dev: { relationship: 4 } },
    evidence: [
      { cap: "integrity", weight: -1.5, note: "Left a medical decision to the patient." },
      {
        cap: "delegation",
        weight: -1,
        note: "Gave the decision to the person least able to make it.",
      },
    ],
  }),
  x_pair: (s) =>
    s.flags.includes("turnaround_set")
      ? {
          evidence: [
            {
              cap: "strategy",
              weight: 2,
              note: "Reached the summit within a safety rule agreed in advance.",
            },
          ],
        }
      : {
          effects: { delivery: -3 },
          evidence: [
            {
              cap: "risk",
              weight: -0.5,
              note: "Split the team for the summit without a turn-back time set in advance.",
            },
          ],
        },
  x_all: (s) => {
    const weak = charIds(s).some((id) => s.chars[id].stress >= 70);
    return weak
      ? {
          effects: { delivery: -5, self: -3 },
          evidence: [
            { cap: "risk", weight: -1.5, note: "Took an exhausted climber into the summit push." },
          ],
        }
      : {
          effects: { momentum: 3 },
          evidence: [
            { cap: "empathy", weight: 1.5, note: "Kept the whole team together to the top." },
          ],
        };
  },
  x_turn: (s) =>
    s.flags.includes("backup_beacon")
      ? {
          effects: { momentum: 5 },
          evidence: [
            { cap: "integrity", weight: 1.5, note: "Turned back with everyone safe." },
            {
              cap: "strategy",
              weight: 1.5,
              note: "Had a backup ready that saved most of the goal.",
            },
          ],
        }
      : { evidence: [{ cap: "integrity", weight: 1.5, note: "Turned back with everyone safe." }] },
};

// ─────────────────────────────────────────────────────────────── World

/** Who carries what up the mountain, following the calls the player has made. */
const EXPEDITION_DUTIES: Duties = {
  title: "Who's carrying what",
  summary: (s) => {
    const load = s.crisisChoices.xc_loadout;
    const base =
      load === "x_equal"
        ? "12 good oxygen bottles, shared equally"
        : load === "x_frontload"
          ? "12 good oxygen bottles, most with Dev and Nima"
          : load === "x_carry_extra"
            ? "All 14 oxygen bottles carried (2 failed testing)"
            : "Oxygen: 14 bottles on the list, 12 tested good";
    const o2 = s.crisisChoices.xc_oxygen;
    const extra =
      o2 === "x_tell_all"
        ? "Everyone knows the real count"
        : o2 === "x_self_ration"
          ? "You're secretly on less"
          : o2 === "x_cut_one"
            ? "One climber stays at High Camp"
            : null;
    return extra ? `${base} · ${extra}` : base;
  },
  people: (s) => {
    const load = s.crisisChoices.xc_loadout;
    const devDown = s.flags.includes("dev_evacuated");
    const share =
      load === "x_equal"
        ? "an equal share of spare oxygen"
        : load === "x_carry_extra"
          ? "extra oxygen bottles"
          : null;
    const withShare = (base: string, heavy = false) =>
      heavy && load === "x_frontload"
        ? `${base}, plus most of the spare oxygen`
        : share
          ? `${base}, plus ${share}`
          : base;
    return {
      nima: { job: withShare("Finds the route and leads on the rope", true) },
      ananya: devDown
        ? { job: "Medic", away: "Took Dev down to Camp III" }
        : { job: withShare("Medic: checks everyone's health. Carries the medical kit") },
      marcus: { job: withShare("Counts and hands out the oxygen. Carries spare valves") },
      lina: {
        job: withShare(
          devDown
            ? "Radios, the satellite link and now the beacon"
            : s.flags.includes("backup_beacon")
              ? "Radios, the satellite link and the backup beacon"
              : "Radios and the beacon's satellite link",
        ),
      },
      dev: devDown
        ? { job: "Research lead", away: "Sent down to Camp III (fluid in the lungs)" }
        : { job: withShare("Research lead. Carries the beacon", true) },
    };
  },
};

export const EXPEDITION: World = {
  id: "expedition",
  kind: "Expedition",
  title: "The Summit Window",
  subtitle: "Lead five climbers up a mountain before the weather turns.",
  goal: "Get the research beacon to the summit by Day 5 — and bring all five climbers home safely.",
  pitch:
    "You are the expedition leader on Mt. Kaelen, a fictional 8,150 m peak. You have five days, limited oxygen and a storm on the way. Each climber knows something you don't. Your job: get that information, make the hard calls, and keep the team's trust.",
  learning: {
    why: "Lead a team where every call has real stakes, and see how trust, honesty and timing decide the outcome.",
    youWillPractise: [
      "Giving clear roles, so everyone knows who decides what",
      "Weighing speed against safety when you don't have all the facts",
      "Keeping a scared, tired team together under pressure",
      "Asking for the uncomfortable truth about how people are really doing",
      "Making the final call, including when to turn back",
    ],
    atWork:
      "The mountain stands in for your workplace: oxygen is your budget, the weather is your deadline and the climbers are your team. The debrief links each decision back to situations you face at work.",
  },
  duration: "5 days · 2–3 hours",
  briefing: {
    you: "You are the Expedition Leader. You lead five climbers on Mt. Kaelen, 8,150 m.",
    beats: [
      "A climate-research beacon must reach the summit before the good weather ends on Day 5.",
      "You can't get more oxygen or supplies. And a storm is coming.",
      "Each specialist knows something the others don't. The team only succeeds if that information reaches you.",
    ],
  },
  visual: "mountain",
  stageLabels: [
    "Base Camp",
    "Camp I · Icefall",
    "Camp II · Glacier Shelf",
    "Camp III · The Ledge",
    "High Camp · Thin Air",
    "Summit · Kaelen",
  ],
  milestoneWord: "Camp",
  systemSender: "Kaelen Base Station",
  conversationSetting: "Inside the tent · the wind outside",
  teamLabel: "Your rope team",
  leaderTitle: "Expedition Leader",
  crisisRoomName: "Command Tent",
  conversationName: "Tent talk",
  progressName: "Altitude",
  formatProgress: (alt) => ({ value: alt.toLocaleString(), unit: "metres" }),
  pressureName: "Storm",
  drainName: "Thin air",
  aiContext:
    "A fictional high-altitude research expedition on Mt. Kaelen (8,150 m). The candidate is the Expedition Leader. Characters are climbers speaking in tents, on ropes and at camps — never about offices, sales or HR.",
  metrics: {
    trust: {
      label: "Team Trust",
      short: "Trust",
      icon: "shield",
      color: "#d4af37",
      hint: "Whether people tell you bad news early.",
    },
    momentum: {
      label: "Supplies",
      short: "Supplies",
      icon: "package",
      color: "#38bdf8",
      hint: "Oxygen, fuel and food. You can't get more above Base Camp.",
    },
    delivery: {
      label: "Safety Margin",
      short: "Safety",
      icon: "lifebuoy",
      color: "#34d399",
      hint: "How much room the team has before a mistake becomes an accident.",
    },
    self: {
      label: "Leader Energy",
      short: "Energy",
      icon: "heart",
      color: "#fb7185",
      hint: "Your own physical and mental strength. High up, clear thinking is the first thing to go.",
    },
  },
  startMetrics: START,
  characters: CHARACTERS,
  chapters: CHAPTERS.map((c, i) => ({ ...c, plan: EXPEDITION_PLANS[i] })),
  crewMoves: EXPEDITION_MOVES,
  duties: EXPEDITION_DUTIES,
  climax: EXPEDITION_CLIMAX,
  cards: CARDS,
  events: EVENTS,
  crises: withBackers(CRISES, {
    x_equal: "ananya",
    x_frontload: "dev",
    x_carry_extra: "marcus",
    x_north: "dev",
    x_south: "marcus",
    x_wait: "nima",
    x_hold: "marcus",
    x_descend: "ananya",
    x_gap: "dev",
    x_tell_all: "marcus",
    x_cut_one: "dev",
    x_evacuate: "ananya",
    x_dex: "lina",
    x_dev_decides: "dev",
    x_pair: "nima",
    x_all: "dev",
    x_turn: "ananya",
  }),
  crisisExtras: (optionId, s) => {
    const fn = CRISIS_EXTRAS[optionId];
    return fn ? fn(s) : genericCrisisEvidence(EXPEDITION, optionId);
  },
  objectiveRewards: OBJECTIVE_REWARDS,
  intro: [
    {
      from: "system",
      subject: "Expedition permit: Mt. Kaelen research beacon",
      body: "Permit granted for a leader and five climbers. Good weather expected: Day 5, about 01:00–11:00. Base Camp radio on channel 3. Good luck. — Kaelen Base Station",
    },
    {
      from: "coach",
      subject: "Your goal on the mountain",
      body: "Get the research beacon to the summit by Day 5 — and bring all five climbers home safely.\n\nEach round you draw three decision cards. Cards cost Time Tokens and minutes. A tent talk costs one token. Each specialist knows something the others don't. Some choices have effects days later. I'll never tell you the right answer — only what I saw.",
    },
  ],
  outcomes: {
    summit: {
      title: "Beacon on the summit · Everyone home",
      line: "The beacon is live at 8,150 m and you walked into High Camp tonight with all five climbers.",
    },
    partial: {
      title: "Everyone home · Goal partly met",
      line: "The team climbed high and got home safely. But the week's decisions cost you the summit or some of the science.",
    },
    retreat: {
      title: "The expedition turned back",
      line: "The mountain won this time. But you take home what you learned about leading under pressure.",
    },
  },
  transfer: [
    "Where at work do you have an 'oxygen' — a resource you can't replace in the middle of a project?",
    "Who on your real team holds information that nobody asks them for?",
    "What is your 'turn-back time' at work — a rule you set before the pressure hits?",
  ],
};

void (null as unknown as Card);
