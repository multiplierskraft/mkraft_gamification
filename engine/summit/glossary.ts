import type { WorldId } from "@/engine/summit/types";

/** A word a player might not know, and a one-line plain explanation shown on tap or hover. */
export type GlossaryTerm = {
  /** The words to underline (first one is the display name). Matched whole-word, any case. */
  match: string[];
  explain: string;
};

const EXPEDITION: GlossaryTerm[] = [
  {
    match: ["acclimatise", "acclimatize", "acclimatisation", "acclimatization"],
    explain: "Spending time higher up so your body gets used to the thin air.",
  },
  {
    match: ["altitude sickness", "altitude headache"],
    explain: "Illness from thin air: headache, sickness, confusion. Going down is the cure.",
  },
  {
    match: ["HAPE"],
    explain: "Fluid in the lungs caused by thin air. It can kill. Going down is the cure.",
  },
  {
    match: ["icefall"],
    explain: "A steep, broken part of a glacier. It moves every day and is full of cracks.",
  },
  { match: ["serac", "seracs"], explain: "A huge block of ice that can fall without warning." },
  { match: ["crevasse", "crevasses"], explain: "A deep crack in the ice, crossed by ladder." },
  {
    match: ["fixed rope", "fixed ropes", "safety rope", "safety ropes"],
    explain: "Ropes tied to the mountain. Climbers clip onto them so a slip doesn't become a fall.",
  },
  { match: ["gully"], explain: "A narrow channel running down a slope." },
  { match: ["ridge"], explain: "The sharp top edge of a mountain." },
  { match: ["crampons"], explain: "Metal spikes strapped to boots to grip ice." },
  {
    match: ["harness"],
    explain: "Straps around the waist and legs that clip a climber to a rope.",
  },
  { match: ["ice axe"], explain: "A small axe used to balance, climb and stop a fall." },
  {
    match: ["short rope", "short-rope", "rope up"],
    explain: "Tying two climbers close together so one can hold the other.",
  },
  {
    match: ["break trail", "breaking trail"],
    explain: "Going first through deep snow. It is the most tiring job.",
  },
  {
    match: ["Base Camp"],
    explain: "The main tent camp at the foot of the mountain. Help and supplies are here.",
  },
  { match: ["High Camp"], explain: "The last tent stop before the top." },
  {
    match: ["death zone"],
    explain: "Above about 8,000 m. The air is so thin that the body gets weaker every hour.",
  },
  {
    match: ["oxygen bottle", "oxygen bottles", "canister", "canisters"],
    explain: "Bottled air for the highest part of the climb. It can't be replaced up high.",
  },
  {
    match: ["regulator", "valve"],
    explain: "The part that controls oxygen flow from the bottle. It can freeze or leak.",
  },
  {
    match: ["blood oxygen", "saturation", "oxygen level"],
    explain: "How much oxygen is in your blood. Under 80% is serious up high.",
  },
  {
    match: ["dexamethasone", "steroid"],
    explain: "A medicine that buys a few hours. It does not cure altitude illness.",
  },
  { match: ["frostbite"], explain: "Frozen skin and flesh, usually fingers and toes." },
  { match: ["whiteout"], explain: "Snow and cloud so thick you can't see where you are going." },
  {
    match: ["summit window", "weather window", "good-weather window"],
    explain: "The short stretch of good weather when a climb to the top is possible.",
  },
  {
    match: ["summit fever"],
    explain: "Wanting the top so badly that you stop seeing the danger.",
  },
  {
    match: ["turn-back time", "turnaround time"],
    explain: "A fixed hour. If you haven't reached the top by then, everyone goes down.",
  },
  { match: ["cache"], explain: "Supplies left on the mountain earlier, to pick up later." },
  { match: ["porters", "porter"], explain: "People hired to carry loads up the mountain." },
  {
    match: ["beacon"],
    explain: "The science device the team must carry to the top and switch on.",
  },
  {
    match: ["barometer", "air-pressure gauge"],
    explain: "A gauge that measures air pressure. A fast drop means a storm is coming.",
  },
];

const SPACE: GlossaryTerm[] = [
  {
    match: ["science array", "science instruments"],
    explain: "The ship's big set of science tools. They use the most power.",
  },
  {
    match: ["shields", "shielding"],
    explain: "Power-driven protection against radiation and small rocks in space.",
  },
  {
    match: ["life support"],
    explain: "The systems that keep the air, heat and water safe to live with.",
  },
  {
    match: ["CO₂", "CO2", "carbon dioxide"],
    explain: "The gas we breathe out. Too much in the air makes people tired and confused.",
  },
  { match: ["air filters", "scrubbers"], explain: "Machines that clean CO₂ out of the air." },
  {
    match: ["solar storm", "solar event", "solar flare"],
    explain: "A burst of radiation from the Sun. It is dangerous and blocks radio contact.",
  },
  {
    match: ["blackout"],
    explain: "A period when no messages can reach Earth or come back.",
  },
  {
    match: ["radiation"],
    explain: "Invisible energy from the Sun and space that harms the body over time.",
  },
  {
    match: ["Mission Control"],
    explain: "The team on Earth that supports the ship and gives its orders.",
  },
  {
    match: ["contact window"],
    explain: "The time slot when a message link to Earth is possible.",
  },
  {
    match: ["standing orders"],
    explain: "Earth's last instructions. They apply until new ones arrive.",
  },
  {
    match: ["spare power", "reserve", "safety reserve", "margin", "safety margin"],
    explain: "Spare power kept back so the ship can get home safely.",
  },
  {
    match: ["power budget"],
    explain: "How much power each system is allowed to use.",
  },
  {
    match: ["telemetry"],
    explain: "Data the ship sends to Earth automatically.",
  },
  {
    match: ["airlock"],
    explain: "The sealed door between the ship and open space.",
  },
  { match: ["bridge"], explain: "The ship's control room." },
  { match: ["galley"], explain: "The ship's kitchen." },
  { match: ["spacewalk", "EVA"], explain: "Working outside the ship in a spacesuit." },
  { match: ["hull"], explain: "The ship's outer skin." },
  { match: ["probe"], explain: "A small uncrewed craft sent ahead to look." },
  {
    match: ["engine burn", "burn", "engine firing"],
    explain: "Running the engines to change the ship's speed or direction.",
  },
  {
    match: ["slingshot"],
    explain: "Flying close to a planet so its gravity speeds the ship up.",
  },
  {
    match: ["re-entry", "re-enter the atmosphere"],
    explain: "Coming back down through Earth's air to land. It needs power and precision.",
  },
  {
    match: ["circuit breaker", "breaker"],
    explain: "A safety switch that cuts power when too much flows.",
  },
  { match: ["cold restart"], explain: "Turning a system fully off, then on again." },
];

const WORKPLACE: GlossaryTerm[] = [
  {
    match: ["procurement"],
    explain: "The client's buying team. They approve the purchase and the contract.",
  },
  {
    match: ["pipeline"],
    explain: "The list of deals the sales team is working on, and how likely each is to close.",
  },
  { match: ["forecast"], explain: "The team's best estimate of how much it will sell, and when." },
  {
    match: ["LMS"],
    explain: "Learning Management System: the tool that runs and tracks staff training.",
  },
  { match: ["L&D"], explain: "Learning and Development: the team that trains staff." },
  {
    match: ["HRBP"],
    explain: "HR Business Partner: the HR person who works with one team's leaders.",
  },
  {
    match: ["compliance", "audit"],
    explain: "Checking that the company follows the law and its own rules.",
  },
  { match: ["go/no-go", "go-no-go"], explain: "The final yes-or-no decision to launch." },
  {
    match: ["commission plan", "incentive plan"],
    explain: "The rules for how much extra sales people earn for what they sell.",
  },
  { match: ["reorg"], explain: "A reorganisation: changing who reports to whom." },
];

export const GLOSSARY: Record<WorldId, GlossaryTerm[]> = {
  expedition: EXPEDITION,
  space: SPACE,
  workplace: WORKPLACE,
};
