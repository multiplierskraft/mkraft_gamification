import type { Climax, CrewMove, DayPlan } from "@/engine/summit/types";

/**
 * The Summit Window — each day's jobs. The leader hands them out before the day starts;
 * fit, stress and trust decide how each one goes. Metrics: momentum = Supplies,
 * delivery = Safety, self = Energy.
 */
export const EXPEDITION_PLANS: DayPlan[] = [
  {
    intro:
      "Day 1 at Base Camp. Three jobs must be done before the team climbs to Camp I. You have five people.",
    tasks: [
      {
        id: "xp1_route",
        label: "Find a safe path through the ice",
        detail: "Go ahead to the icefall and mark where tomorrow's ladders will go.",
        needs: "Someone who knows this ice well, and will tell you honestly what they see.",
        best: "nima",
        poor: "marcus",
        win: "{who} came back with a path through the ice and two places to avoid. Nobody else would have seen them.",
        slip: "{who} stayed on the old marked trail and said it was clear. That trail was marked last year.",
        effects: { delivery: 3, trust: 1 },
      },
      {
        id: "xp1_oxygen",
        label: "Count the oxygen and share out the loads",
        detail: "Check every oxygen bottle against the plan and decide what each person carries.",
        needs: "Someone patient with numbers, who will tell you if anything is short.",
        best: "marcus",
        poor: "nima",
        win: "{who} found the plan was two bottles short for summit day, and changed the loads to cover it.",
        slip: "{who} guessed instead of counting and said there was enough. The gap is still there.",
        effects: { momentum: 3, delivery: 1 },
      },
      {
        id: "xp1_radio",
        label: "Test the radios and the beacon",
        detail: "Check that every radio and the science beacon still work in freezing cold.",
        needs: "A hands-on technical person who tests gear hard now, so it doesn't fail later.",
        best: "lina",
        poor: "ananya",
        win: "{who} found a battery pack that dies below minus ten, and swapped it while a spare was left.",
        slip: "{who} switched everything on, saw the lights and ticked the list. Nothing was tested in the cold.",
        effects: { delivery: 2, self: 2 },
      },
    ],
  },
  {
    intro:
      "Day 2 at Camp I. Today you cross the icefall, where the ice moves every hour. Decide who leads, who checks health and who carries.",
    tasks: [
      {
        id: "xp2_lead",
        label: "Lead the team across the ladders",
        detail:
          "Set the speed over the ladders that cross deep cracks in the ice, and decide when to wait.",
        needs: "Someone calm, with nothing to prove by going fast.",
        best: "nima",
        poor: "dev",
        win: "{who} stopped the team at the third ladder for ten minutes. In the ninth minute, the ice wall above it fell.",
        slip: "{who} pushed the speed to save time. The team reached the top spread out and shaken.",
        effects: { delivery: 3, self: 1 },
      },
      {
        id: "xp2_watch",
        label: "Watch the team for altitude sickness",
        detail: "Check everyone at each rest stop, even the people who say they're fine.",
        needs: "Someone who knows the warning signs and won't just accept 'I'm fine'.",
        best: "ananya",
        poor: "marcus",
        win: "{who} noticed someone hiding a headache and slowed the team before it became a rescue.",
        slip: "{who} asked everyone how they felt. Everyone said fine. That was the whole check.",
        effects: { delivery: 2, trust: 2 },
      },
      {
        id: "xp2_cache",
        label: "Carry the spare oxygen up to Camp II",
        detail: "Take the summit-day oxygen up and store it where it can be found in a storm.",
        needs: "Someone strong and organised, who labels every single bottle.",
        best: "marcus",
        poor: "lina",
        win: "{who} stored every bottle, marked the spot and wrote the count on the tent wall.",
        slip: "{who} got the loads up but arrived exhausted, and buried them in the dark. Two bottles are missing.",
        effects: { momentum: 4 },
      },
    ],
  },
  {
    intro:
      "Day 3. The storm has trapped you at Camp II. Today's jobs are about protecting the camp and the people in it.",
    tasks: [
      {
        id: "xp3_anchor",
        label: "Keep the tents tied down",
        detail: "Go out every two hours and check every rope and anchor that holds the tents.",
        needs: "Someone who does a boring check properly, the sixth time as well as the first.",
        best: "marcus",
        poor: "dev",
        win: "{who} dug in two anchors that had started to slip. Both tents were still standing at dawn.",
        slip: "{who} checked twice, then decided the anchors were fine. One tent lost a pole in the night.",
        effects: { delivery: 3, momentum: 1 },
      },
      {
        id: "xp3_watch",
        label: "Listen to the radio for weather news",
        detail: "Take every forecast from Base Camp and track when the storm should end.",
        needs: "Someone patient with a weak signal, who writes everything down.",
        best: "lina",
        poor: "nima",
        win: "{who} caught a 03:00 forecast that moved the end of the storm four hours earlier.",
        slip: "{who} couldn't sit still by the radio and missed the 03:00 forecast.",
        effects: { momentum: 2, delivery: 2 },
      },
      {
        id: "xp3_spirit",
        label: "Keep everyone's spirits up",
        detail:
          "Five scared people share a tent built for three. Someone has to keep the mood steady.",
        needs: "Someone who can remind people why they came, without pretending it isn't scary.",
        best: "dev",
        poor: "marcus",
        win: "{who} got everyone talking about what the beacon's data will mean in ten years. The fear stayed, but it got smaller.",
        slip: "{who} kept listing out loud what was running out. By midnight nobody was talking.",
        effects: { trust: 3, self: 2 },
      },
    ],
  },
  {
    intro:
      "Day 4: the climb to High Camp, 7,400 m. Up here everyone thinks less clearly, including you. Give the safety jobs to the right people.",
    tasks: [
      {
        id: "xp4_health",
        label: "Check everyone's health every hour",
        detail: "Measure each climber's oxygen level, speech and balance, every hour.",
        needs: "Someone who trusts the readings more than what climbers say.",
        best: "ananya",
        poor: "nima",
        win: "{who} recorded every reading and showed the team the trend, not just the numbers. Nobody argued.",
        slip: "The climbers told {who} they were fine. {who} wrote down that they were fine.",
        effects: { delivery: 4, trust: 1 },
      },
      {
        id: "xp4_turn",
        label: "Set the time to turn back",
        detail: "Choose the hour the team turns back tomorrow, even if the top looks close.",
        needs: "Someone who has turned back below a summit before and isn't ashamed of it.",
        best: "nima",
        poor: "dev",
        win: "{who} set 11:00 and told the story of the one time he ignored a turn-back time. Everyone agreed out loud.",
        slip: "{who} set a time, then added 'unless we're close'. The team only heard the second part.",
        effects: { delivery: 2, trust: 2 },
      },
      {
        id: "xp4_stage",
        label: "Prepare the summit oxygen",
        detail: "Lay out, test and label every bottle and valve for tomorrow's climb.",
        needs: "Someone careful and organised, even when tired and cold.",
        best: "marcus",
        poor: "lina",
        win: "{who} found a valve that was freezing up and replaced it. Every bottle has a name on it.",
        slip: "{who} set out the bottles with numb hands and didn't test the valves. One of them leaks.",
        effects: { momentum: 3, delivery: 1 },
      },
    ],
  },
  {
    intro:
      "Summit day, from High Camp. Three roles decide whether the beacon is placed and whether everyone gets down safely.",
    tasks: [
      {
        id: "xp5_rope",
        label: "Lead the climb to the top",
        detail: "Go first on the rope, from High Camp to the summit ridge and back.",
        needs: "Your best judge of snow and weather, who will still turn back when told.",
        best: "nima",
        poor: "marcus",
        win: "{who} read the ridge well, kept the team moving and reached the top in time.",
        slip: "{who} was the slowest climber, and was in front. Half the time was gone before the ridge.",
        effects: { delivery: 3, momentum: 2 },
      },
      {
        id: "xp5_beacon",
        label: "Carry and set up the beacon",
        detail: "Take the science device to the top, fix it in place and check it is sending data.",
        needs: "Someone who knows the device and wants it set up properly, not just left there.",
        best: "dev",
        poor: "ananya",
        win: "{who} fixed the beacon in place in four minutes and got a clean first signal.",
        slip: "{who} got it there but couldn't get it to send. Time ran out while everyone waited at the top.",
        effects: { trust: 2, momentum: 2 },
      },
      {
        id: "xp5_camp",
        label: "Stay at High Camp and run the radio",
        detail:
          "Look after the radio and the spare oxygen. Call the team back if the weather turns.",
        needs: "A clear voice on the radio, trusted enough that the climbers will obey.",
        best: "lina",
        poor: "nima",
        win: "{who} tracked the team's times all morning and warned of the weather change twenty minutes early.",
        slip: "You left your best climber in a tent. {who} watched the ridge all morning instead of the radio.",
        effects: { delivery: 3, self: 1 },
      },
    ],
  },
];

export const EXPEDITION_MOVES: Record<string, { initiative: CrewMove; withdraw: CrewMove }> = {
  nima: {
    initiative: {
      text: "Nima went out before dawn and re-tied a section of rope that had come loose. He didn't mention it until you asked.",
      effects: { delivery: 2 },
    },
    withdraw: {
      text: "Nima now answers only what he is asked. He used to tell you what the mountain was doing.",
      effects: { delivery: -2 },
    },
  },
  ananya: {
    initiative: {
      text: "Ananya quietly checked everyone's health at breakfast. She gave you the results before you asked.",
      effects: { delivery: 2 },
    },
    withdraw: {
      text: "Ananya now writes her medical notes for the official record, not for you.",
      effects: { trust: -2 },
    },
  },
  marcus: {
    initiative: {
      text: "Marcus re-counted the oxygen overnight and found a way to free up one spare bottle.",
      effects: { momentum: 2 },
    },
    withdraw: {
      text: "Marcus now hands you the supply list without his comments. The comments were the useful part.",
      effects: { momentum: -2 },
    },
  },
  lina: {
    initiative: {
      text: "Lina repaired a failing antenna cable overnight. The morning forecast came through clearly.",
      effects: { delivery: 1, self: 1 },
    },
    withdraw: {
      text: "Lina fixes what breaks. She has stopped warning you about what will break next.",
      effects: { delivery: -2 },
    },
  },
  dev: {
    initiative: {
      text: "Dev rewrote the beacon checklist so anyone on the team could set it up. He gave everyone a copy.",
      effects: { trust: 2 },
    },
    withdraw: {
      text: "Dev has stopped asking if the summit climb will happen. He is planning as if it isn't your decision.",
      effects: { trust: -2 },
    },
  },
};

export const EXPEDITION_CLIMAX: Climax = {
  title: "The Descent",
  intro:
    "Whatever you decided at the top, everyone still has to get down. Most accidents happen on the way down, and these decisions come fast. How each one goes depends on how you led this week.",
  beats: [
    {
      id: "xk_radio",
      title: "The radio goes quiet",
      text: "High Camp can't reach the climbing team by radio. Four minutes of only static, and the wind is getting stronger.",
      seconds: 20,
      strong: (s) => s.chars.lina.relationship >= 55,
      because: {
        yes: "Lina trusts you, so she had already switched to the backup channel before anyone asked.",
        no: "Lina stopped offering ideas days ago, so she waited to be told.",
      },
      options: [
        {
          id: "xk_radio_hold",
          label: "Stay where you are until the radio works",
          yes: {
            text: "Lina gets you back on the backup channel in ninety seconds. You lose almost nothing.",
            effects: { delivery: 3 },
          },
          no: {
            text: "You wait eleven minutes in the wind for a fix that needed only one instruction. Everyone gets colder.",
            effects: { self: -4, momentum: -2 },
          },
        },
        {
          id: "xk_radio_move",
          label: "Keep going down, as planned",
          yes: {
            text: "You keep moving and Lina finds you on the backup channel on the way down.",
            effects: { momentum: 2, delivery: 1 },
          },
          no: {
            text: "Without the radio, you miss a turn in the safety ropes and have to climb back up.",
            effects: { delivery: -4, self: -2 },
          },
        },
      ],
    },
    {
      id: "xk_slow",
      title: "Someone is slowing down",
      text: "Dev has stumbled twice in ten minutes. He says he is fine.",
      seconds: 15,
      strong: (s) => s.metrics.trust >= 60,
      because: {
        yes: "This team has learned that telling you the truth is safe, so he told you.",
        no: "This team has learned to tell you they're fine, so he did.",
      },
      options: [
        {
          id: "xk_slow_stop",
          label: "Stop and check him properly",
          yes: {
            text: "He tells you at once: he can't feel his hands. Ananya has him on oxygen in two minutes.",
            effects: { delivery: 3, trust: 2 },
          },
          no: {
            text: "He says he's fine. You lose ten minutes and learn nothing.",
            effects: { momentum: -2, self: -2 },
          },
        },
        {
          id: "xk_slow_rope",
          label: "Tie him to you and keep moving",
          yes: {
            text: "He tells Nima he is struggling before you tie the rope. You move slowly together, and it works.",
            effects: { delivery: 2 },
          },
          no: {
            text: "He hides it until he falls. The rope holds. Nobody speaks for a long time.",
            effects: { delivery: -5, trust: -2 },
          },
        },
      ],
    },
    {
      id: "xk_oxygen",
      title: "One bottle short",
      text: "Marcus counts the stored oxygen bottles. There is one bottle fewer than there are climbers.",
      seconds: 15,
      strong: (s) => s.metrics.momentum >= 55,
      because: {
        yes: "You protected the supplies all week, so there was extra left to share.",
        no: "The supplies were used up during the week, so there was nothing extra left.",
      },
      options: [
        {
          id: "xk_oxygen_share",
          label: "Share the oxygen evenly",
          yes: {
            text: "There is enough extra. Shared evenly, everyone walks into High Camp.",
            effects: { delivery: 3, trust: 1 },
          },
          no: {
            text: "There isn't enough to share. Shared evenly, everyone runs out on the last steep section.",
            effects: { delivery: -4, self: -3 },
          },
        },
        {
          id: "xk_oxygen_give",
          label: "Give yours to the weakest climber",
          yes: {
            text: "You can afford it. You arrive tired, but they arrive safe.",
            effects: { trust: 3, self: -2 },
          },
          no: {
            text: "You give yours away with nothing spare. You reach camp last, and unwell.",
            effects: { trust: 2, self: -6, delivery: -1 },
          },
        },
      ],
    },
  ],
};
