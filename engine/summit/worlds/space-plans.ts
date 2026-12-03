import type { Climax, CrewMove, DayPlan } from "@/engine/summit/types";

/**
 * Orbital Horizon — each day's jobs. The Commander hands them out before the day starts;
 * fit, stress and trust decide how each one goes. Metrics: momentum = Power,
 * delivery = Ship Integrity, self = Commander Focus.
 */
export const SPACE_PLANS: DayPlan[] = [
  {
    intro: "The ship is damaged. Three things need an owner in the next few hours.",
    tasks: [
      {
        id: "sp1_fault",
        label: "Find the power fault",
        detail: "Find where the impact really damaged the power system, not where the screen says.",
        needs: "Someone who trusts the hardware more than the screens.",
        best: "tomas",
        poor: "sana",
        win: "{who} found the damaged connection behind a panel the system said was fine.",
        slip: "{who} followed the screen, reset what it flagged and said the fault was fixed. It wasn't.",
        effects: { momentum: 3, delivery: 2 },
      },
      {
        id: "sp1_array",
        label: "Choose which science instruments to switch off",
        detail: "The ship must save power. Decide which instruments go to sleep.",
        needs: "Someone who knows which instruments can restart and which can't.",
        best: "mei",
        poor: "tomas",
        win: "{who} shut down four instruments and kept the two that can't restart. Power saved, nothing lost.",
        slip: "To {who}, it was all just power use. One instrument that was switched off won't restart.",
        effects: { momentum: 2, trust: 2 },
      },
      {
        id: "sp1_status",
        label: "Send a status report to Mission Control",
        detail: "Send the first full update since the impact, so Earth can help.",
        needs: "Someone who is precise, even about what we don't know yet.",
        best: "sana",
        poor: "mei",
        win: "{who} sent the real numbers and the open questions. Mission Control sent a repair plan within the hour.",
        slip: "{who} started with the science and hid the power numbers. Mission Control thinks you're fine.",
        effects: { delivery: 2, trust: 1 },
      },
    ],
  },
  {
    intro:
      "The strange signal has split the crew. Before you decide anything, three questions need honest answers.",
    tasks: [
      {
        id: "sp2_signal",
        label: "Work out what the signal is",
        detail: "Find out what it might be, how sure we can be and what a closer look would show.",
        needs: "Someone who is honest about what the data does not show.",
        best: "mei",
        poor: "kofi",
        win: "{who} gave you three possible sources, the chance of each, and which one she hoped it was.",
        slip: "{who} gave you a summary of the readings. You still don't know what it is, or how sure anyone is.",
        effects: { trust: 2, self: 2 },
      },
      {
        id: "sp2_price",
        label: "Work out the cost of the detour",
        detail: "Find what a detour would cost in power, days and spare power kept to get home.",
        needs: "Someone who has no reason to want the answer to be yes.",
        best: "tomas",
        poor: "mei",
        win: "{who} gave you one number: eleven percent of your spare power, and what that spare power is for.",
        slip: "{who} wanted the answer to be yes, and it shows. The real cost is nearly double.",
        effects: { momentum: 3, delivery: 1 },
      },
      {
        id: "sp2_crew",
        label: "Check how the crew is coping",
        detail:
          "After six weeks in space, the ship has just been hit. Find out who isn't sleeping.",
        needs: "Someone the crew tells the truth to when the Commander isn't there.",
        best: "kofi",
        poor: "tomas",
        win: "{who} learned that two of the crew haven't slept properly since the rock hit, and one of them is making the power calls.",
        slip: "{who} asked each person if they were OK. Each one said yes and went back to work.",
        effects: { trust: 2, delivery: 2 },
      },
    ],
  },
  {
    intro:
      "A solar storm, a burst of radiation from the Sun, arrives in hours. The ship, the crew and the link to Earth each need one owner.",
    tasks: [
      {
        id: "sp3_harden",
        label: "Protect the ship before the solar storm",
        detail: "Shut down fragile electronics and get the safety switches ready.",
        needs: "Someone who knows which systems fail without warning.",
        best: "tomas",
        poor: "mei",
        win: "{who} cut off the two power lines most likely to spark. The storm hit both, and neither caught fire.",
        slip: "{who} protected the science instruments first. A life-support switch took the power surge.",
        effects: { delivery: 4, momentum: 1 },
      },
      {
        id: "sp3_shelter",
        label: "Run the radiation shelter",
        detail:
          "Count heads, track radiation and keep four people calm in a tiny room for the worst six hours.",
        needs: "Someone who stays in the room and keeps everyone calm.",
        best: "kofi",
        poor: "tomas",
        win: "{who} read out the radiation levels every half hour so nobody had to wonder, and kept everyone talking.",
        slip: "{who} left the shelter twice to check a switch. Both times the others stared at the door.",
        effects: { trust: 3, self: 1 },
      },
      {
        id: "sp3_link",
        label: "Keep contact with Earth during the blackout",
        detail:
          "Find any channel that still works during the storm, and keep Mission Control updated.",
        needs: "Someone who knows the backup channels and what is worth sending on them.",
        best: "sana",
        poor: "kofi",
        win: "{who} kept a slow link open for the whole storm. Mission Control never lost you.",
        slip: "{who} lost the link in the first ten minutes. Earth spent thirty hours not knowing if you were alive.",
        effects: { delivery: 2, trust: 1 },
      },
    ],
  },
  {
    intro:
      "Tomas is ill. His work still needs doing, the research window opens in seven hours, and you have three people.",
    out: [{ id: "tomas", why: "In the medical bay with CO₂ poisoning" }],
    tasks: [
      {
        id: "sp4_treat",
        label: "Treat Tomas and keep him resting",
        detail: "He will try to go back to work. Someone has to stop him.",
        needs: "Medical authority, and the strength to say no to a friend.",
        best: "kofi",
        poor: "mei",
        win: "{who} had Tomas stable by noon and told him clearly why he must stay in the medical bay.",
        slip: "{who} couldn't say no to him. Tomas was back at a console within two hours, hands shaking.",
        effects: { delivery: 3, trust: 2 },
      },
      {
        id: "sp4_cover",
        label: "Do Tomas's engineering work",
        detail: "Keep the power and air systems running without the engineer.",
        needs: "Whoever has worked beside Tomas the most.",
        best: "sana",
        poor: "kofi",
        win: "{who} has worked next to Tomas on the ship's systems for six weeks. She kept his systems steady and logged every change for him.",
        slip: "{who} was pulled between engineering and the medical bay, and did neither well. An air-system alarm went unanswered for twenty minutes.",
        effects: { momentum: 3, delivery: 1 },
      },
      {
        id: "sp4_window",
        label: "Get ready for the research window",
        detail:
          "Prepare the instruments, in case you decide to use this short chance for research.",
        needs: "Someone who can prepare fully and still accept a 'no'.",
        best: "mei",
        poor: "sana",
        win: "{who} had the instruments ready and told you she would switch them off the moment you said so.",
        slip: "{who} didn't know how to start the instruments in order. If the window is used, half of it will go on setup.",
        effects: { trust: 2, self: 2 },
      },
    ],
  },
  {
    intro:
      "The chance to head home opens in six hours. Three things must be true before you decide.",
    tasks: [
      {
        id: "sp5_maths",
        label: "Calculate fuel and power for each option",
        detail: "Show every option, with how much spare power it really leaves for getting home.",
        needs: "Someone who rounds the numbers against you, not in your favour.",
        best: "tomas",
        poor: "mei",
        win: "{who} put four options on one page with the spare power for each. The numbers alone ruled out two of them.",
        slip: "{who} rounded in favour of the science every time. You have less spare power than it looks.",
        effects: { momentum: 3, delivery: 2 },
      },
      {
        id: "sp5_data",
        label: "Save the science data you already have",
        detail: "Back up the data and send it to Earth, so the decision isn't about saving it.",
        needs: "Someone who knows which data can never be replaced.",
        best: "mei",
        poor: "kofi",
        win: "{who} sent the signal data to Earth first. Whatever you decide now, the discovery is already safe.",
        slip: "{who} backed up files in order of size. The signal data is still only on the ship.",
        effects: { trust: 2, self: 2 },
      },
      {
        id: "sp5_voices",
        label: "Talk to each crew member alone",
        detail: "Before you decide, find out what each person won't say in front of the others.",
        needs: "The person the crew already trusts with private worries.",
        best: "kofi",
        poor: "tomas",
        win: "{who} brought you one private thought from each person. One of them changed your options.",
        slip: "{who} asked each person for their vote. Nobody explained their reasons.",
        effects: { trust: 3, delivery: 1 },
      },
    ],
  },
];

export const SPACE_MOVES: Record<string, { initiative: CrewMove; withdraw: CrewMove }> = {
  tomas: {
    initiative: {
      text: "Tomas used his free time to fix a cooling pipe. You woke up with two percent more power than when you went to sleep.",
      effects: { momentum: 2 },
    },
    withdraw: {
      text: "Tomas's reports have become very short and very accurate. He no longer tells you what worries him.",
      effects: { delivery: -2 },
    },
  },
  mei: {
    initiative: {
      text: "Mei cut her own instrument time to save power. She told you which observation she gave up.",
      effects: { momentum: 1, trust: 1 },
    },
    withdraw: {
      text: "Mei has stopped updating you on the signal. She is recording it for Earth instead.",
      effects: { trust: -2 },
    },
  },
  kofi: {
    initiative: {
      text: "Kofi changed the sleep schedule overnight. The two most tired people no longer share the hardest shift.",
      effects: { self: 1, delivery: 1 },
    },
    withdraw: {
      text: "Kofi's medical summaries now arrive in writing, copied to Mission Control.",
      effects: { trust: -2 },
    },
  },
  sana: {
    initiative: {
      text: "Sana wrote three versions of today's report for Mission Control and marked the one she would send.",
      effects: { self: 2 },
    },
    withdraw: {
      text: "Sana passes on your messages word for word. She used to tell you how people would react to them.",
      effects: { momentum: -1, trust: -1 },
    },
  },
};

export const SPACE_CLIMAX: Climax = {
  title: "Firing the Engines",
  intro:
    "Whatever you chose, the ship now fires its engines for home. During the firing, you face three quick decisions. There is no time for a meeting. How each goes depends on how you led this week.",
  beats: [
    {
      id: "sk_align",
      title: "Steering alarm",
      text: "The computer and Tomas disagree about the engine angle. The difference is half a degree.",
      seconds: 20,
      strong: (s) => s.chars.tomas.relationship >= 55,
      because: {
        yes: "Tomas trusts you, so he gave you the number he believed, not the one that was safe to say.",
        no: "Tomas has stopped telling you what he really thinks, so you got a vague reply, not an answer.",
      },
      options: [
        {
          id: "sk_align_tomas",
          label: "Use Tomas's numbers",
          yes: {
            text: "Tomas gives you one number and stands by it. The engine firing goes perfectly.",
            effects: { delivery: 3, momentum: 2 },
          },
          no: {
            text: "Tomas gives you a range, not one number. You aim for the middle and waste fuel correcting it.",
            effects: { momentum: -3 },
          },
        },
        {
          id: "sk_align_computer",
          label: "Trust the computer",
          yes: {
            text: "Tomas tells you clearly that the computer is wrong, and why. You change course in time.",
            effects: { delivery: 2 },
          },
          no: {
            text: "Tomas doesn't argue. The computer was reading a damaged sensor.",
            effects: { delivery: -5, momentum: -2 },
          },
        },
      ],
    },
    {
      id: "sk_pass",
      title: "Mei asks for ninety seconds",
      text: "There is time for one last science observation during the firing. It costs power.",
      seconds: 15,
      strong: (s) => s.metrics.momentum >= 55,
      because: {
        yes: "You protected the spare power all week, so there was some left to spend.",
        no: "The spare power was used up during the week, so there was nothing left to give.",
      },
      options: [
        {
          id: "sk_pass_give",
          label: "Give her the ninety seconds",
          yes: {
            text: "The spare power is there. Mei gets her observation, and the crew sees you can say yes.",
            effects: { trust: 3, self: 1 },
          },
          no: {
            text: "There was no spare power. The observation uses power you need to land safely on Earth.",
            effects: { momentum: -5, delivery: -2 },
          },
        },
        {
          id: "sk_pass_refuse",
          label: "Refuse, and show her the number",
          yes: {
            text: "You had the spare power and said no anyway. Mei accepts it. She won't forget it.",
            effects: { trust: -2, delivery: 1 },
          },
          no: {
            text: "You show her the number. She switches off the instrument herself.",
            effects: { trust: 2, delivery: 2 },
          },
        },
      ],
    },
    {
      id: "sk_account",
      title: "“What happened out there?”",
      text: "Mission Control is on the open channel. The whole crew can hear your answer.",
      seconds: 15,
      strong: (s) => !s.flags.includes("concealed") && s.metrics.trust >= 55,
      because: {
        yes: "You were honest with the crew all week, so the truth cost you nothing now.",
        no: "The crew remember what you hid this week, and they judged this answer by it.",
      },
      options: [
        {
          id: "sk_account_full",
          label: "Tell the full story, mistakes included",
          yes: {
            text: "Sana sends it exactly as you said it. The crew hear their Commander take responsibility for the week.",
            effects: { trust: 4, self: 2 },
          },
          no: {
            text: "You tell the whole truth. The crew notice it is the first time this week.",
            effects: { trust: 1, self: -2 },
          },
        },
        {
          id: "sk_account_summary",
          label: "Give a short summary now, details later",
          yes: {
            text: "A summary of an honest week is still honest. Nobody minds.",
            effects: { self: 1 },
          },
          no: {
            text: "Sana sends the summary. She knows what it leaves out, and so does everyone else.",
            effects: { trust: -4 },
          },
        },
      ],
    },
  ],
};
