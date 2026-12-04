import {
  ArrowRight,
  ChevronsRight,
  ClipboardList,
  Footprints,
  Gem,
  Ghost,
  GraduationCap,
  Leaf,
  Search,
  Sprout,
  TreePine,
  Zap,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { cn } from "@/lib/utils";

import { cue } from "./audio";
import { CAST } from "./cast";
import { castRules } from "./level1";
import { C } from "./palette";
import { MushroomArt, Portrait } from "./Portraits";
import { PROFILES } from "./profiles";
import { LEVELS } from "./run";
import { serif } from "./ui";

type Slide = {
  title: [string, string];
  text: string;
  elder: [string, string];
  art?: ReactNode;
};

const SLIDES: Slide[] = [
  {
    title: ["The Forest", "is Fading"],
    text: "The Heartwood, the great ancient tree, has gone grey and lifeless. Its health is the whole forest's health: as it fades, rot spreads and the Gloom creeps in.",
    elder: [
      "I'm the Elder.",
      "Together, we will awaken the Heartwood, restore the light, and bring the forest back to life.",
    ],
  },
  {
    title: ["Meet the", "Grove"],
    text: "Five mushrooms each know something the grove needs. Some speak up first. Some are quiet, and hide at the edge of the glade.",
    elder: [
      "Every voice matters.",
      "The quiet ones often know the most. I'll have to make room for them.",
    ],
    art: (
      <div className="mt-6 flex flex-wrap gap-3">
        {CAST.map((c) => (
          <div key={c.id} className="flex w-[5.5rem] flex-col items-center text-center">
            <Portrait id={c.id} size={64} mood="happy" />
            <div className="mt-1.5 text-[0.85rem] font-semibold">{castRules(c.id).name}</div>
            <div className="text-[0.7rem] leading-tight text-white/55">{PROFILES[c.id].role}</div>
          </div>
        ))}
      </div>
    ),
  },
  {
    title: ["Trust is", "Light"],
    text: "When a mushroom feels safe, it glows, and its light runs along the roots to the Heartwood. Judge it, dismiss it or talk over it, and it goes dim.",
    elder: [
      "How I listen matters.",
      "Curious questions make it safe to speak. Quick judgements make it quiet.",
    ],
    art: (
      <div className="mt-6 flex items-center gap-4">
        <div className="flex flex-col items-center">
          <MushroomArt id="inkcap" className="h-24 w-24" mood="sad" lit={0.1} />
          <span className="text-[0.75rem] text-white/50">Afraid · dim</span>
        </div>
        <ArrowRight className="h-6 w-6" style={{ color: C.amber }} />
        <div className="flex flex-col items-center">
          <MushroomArt id="inkcap" className="h-24 w-24" mood="happy" lit={1} />
          <span className="text-[0.75rem]" style={{ color: "#7fd1c7" }}>
            Safe · glowing
          </span>
        </div>
      </div>
    ),
  },
  {
    title: ["Five Places,", "Five Skills"],
    text: "Each part of the forest opens when the last is done, and each one asks something new of you as a leader: whether you're a student, an intern, new to your first job or leading people already.",
    elder: ["One step at a time.", "Every place teaches me something about leading."],
    art: (
      <ol className="mt-6 grid max-w-lg gap-2 sm:grid-cols-2">
        {LEVELS.map((l) => (
          <li
            key={l.n}
            className="flex items-center gap-3 rounded-xl border border-white/10 bg-black/30 px-3 py-2 backdrop-blur-sm"
          >
            <span
              className="grid h-7 w-7 shrink-0 place-items-center rounded-full border text-[0.8rem]"
              style={{ borderColor: `${C.amber}88`, color: C.amber }}
            >
              {l.n}
            </span>
            <span>
              <span className="block text-[0.9rem] font-semibold leading-tight">{l.name}</span>
              <span className="block text-[0.75rem] text-white/55">{l.skill}</span>
            </span>
          </li>
        ))}
      </ol>
    ),
  },
  {
    title: ["Your Choices", "Carry Forward"],
    text: "Mushrooms you make feel safe will trust you later. Clues you earn now solve puzzles later. Your ending depends on all of it.",
    elder: ["One more thing.", "Before we start, here is the whole journey on one page."],
    art: (
      <div className="mt-6 flex flex-wrap gap-2">
        {(
          [
            [Leaf, "Trust", "Who will help you"],
            [Search, "Clues", "What you'll know"],
            [Zap, "Energy", "How far you can push"],
            [Gem, "Badges", "How well you led"],
          ] as const
        ).map(([Icon, k, v]) => (
          <div
            key={k}
            className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 px-3 py-2 backdrop-blur-sm"
          >
            <Icon className="h-4 w-4" style={{ color: C.amber }} />
            <span>
              <span className="block text-[0.85rem] font-semibold leading-tight">{k}</span>
              <span className="block text-[0.72rem] text-white/55">{v}</span>
            </span>
          </div>
        ))}
      </div>
    ),
  },
  {
    title: ["Before You", "Begin"],
    text: "The whole game on one page: what you're aiming for, how to keep the Heartwood healthy, what stands in your way and what you'll take with you.",
    elder: ["Ready when you are.", "Let's lead with trust, and bring the Heartwood back to life."],
    art: (
      <div className="mt-5 grid max-w-2xl gap-2 sm:grid-cols-2 xl:max-w-4xl xl:grid-cols-3">
        {(
          [
            [
              TreePine,
              "Your goal",
              "The Heartwood is grey and lifeless. Bring it back: bright, healthy and flowering. Its health, 0 to 100, is your score. It starts at 20.",
            ],
            [
              Footprints,
              "How to play",
              "Walk the forest (WASD, arrows or click). Find mushrooms, hold Space next to one to talk, and choose your answers with the arrow keys and Enter. Five places, one after another, 20 minutes each.",
            ],
            [
              Ghost,
              "What stands in your way",
              "The Gloom: ghouls, whisperers and a witch that feed on poor judgement. Let them grow and they bring landslides, floods and fire.",
            ],
            [
              GraduationCap,
              "What you'll learn",
              "Psychological safety, clear communication, resolving conflict, problem solving with the information available, and leading with confidence: in class, in a team or at work.",
            ],
            [
              Sprout,
              "To keep the Heartwood healthy",
              "Each level can heal it by up to 16, if you show its skill well. Every disaster the Gloom brings costs 4. Reach 50 and it recovers. Reach 80 and wake it in the last level, and it blooms.",
            ],
            [
              ClipboardList,
              "No second chances",
              "Choices can't be undone and levels can't be replayed. A level ends when it's done or its 20 minutes run out. What you leave undone, and any Gloom still around you, follows you into the next level.",
            ],
          ] as const
        ).map(([Icon, k, v]) => (
          <div
            key={k}
            className="rounded-xl border border-white/10 bg-black/35 px-3.5 py-3 backdrop-blur-sm"
          >
            <div className="flex items-center gap-2 text-[0.95rem] font-semibold">
              <Icon className="h-4 w-4" style={{ color: C.amber }} /> {k}
            </div>
            <p className="mt-1 text-[0.82rem] leading-snug text-white/75">{v}</p>
          </div>
        ))}
      </div>
    ),
  },
];

/** The story, a page at a time, over the sleeping grove. */
export function StorySlides({ onDone, doneLabel }: { onDone: () => void; doneLabel: string }) {
  const [i, setI] = useState(0);
  const last = i === SLIDES.length - 1;
  const s = SLIDES[i];
  const next = () => {
    cue("page");
    if (last) onDone();
    else setI(i + 1);
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") setI((n) => Math.max(0, n - 1));
      if (e.key === "Escape") onDone();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  return (
    <div
      className="absolute inset-0 z-30 flex flex-col overflow-y-auto"
      style={{
        color: C.ivory,
        background:
          "linear-gradient(90deg, rgba(5,18,16,0.94) 0%, rgba(5,18,16,0.78) 38%, rgba(5,18,16,0.1) 72%), linear-gradient(0deg, rgba(5,18,16,0.85) 0%, transparent 35%)",
      }}
      role="dialog"
      aria-label="Our story"
    >
      <div className="absolute right-4 top-4 z-10 sm:right-6 sm:top-6">
        <button
          type="button"
          onClick={onDone}
          className="flex items-center gap-1.5 rounded-full border border-[#7fd1c7]/40 bg-black/40 px-4 py-1.5 text-sm backdrop-blur-md hover:bg-white/10"
        >
          Skip <ChevronsRight className="h-4 w-4" />
        </button>
      </div>

      <div key={i} className="animate-rise-in flex-1 px-6 pt-8 sm:px-12 sm:pt-12">
        <div
          className="flex items-center gap-2 text-[0.8rem] font-semibold uppercase tracking-[0.3em]"
          style={{ color: C.ivory }}
        >
          <Leaf className="h-4 w-4" style={{ color: C.amber }} /> Our story
        </div>
        <div className="mt-2 h-px w-48 bg-gradient-to-r from-[#F2B84B]/60 to-transparent" />
        <h1 className="mt-5 text-5xl leading-[1.05] sm:text-6xl" style={serif}>
          {s.title[0]}
          <br />
          <span style={{ color: C.amber }}>{s.title[1]}</span>
        </h1>
        <p className="mt-5 max-w-md text-[1.05rem] leading-relaxed text-white/85">{s.text}</p>
        {s.art}
      </div>

      <div className="px-4 pb-5 pt-4 sm:px-10">
        <div
          key={`e${i}`}
          className="animate-fade-in mx-auto flex max-w-3xl items-center gap-4 rounded-3xl border border-white/15 px-5 py-4 backdrop-blur-md"
          style={{ background: "rgba(10,32,29,0.82)" }}
        >
          <Portrait id="elder" size={72} />
          <div>
            <div className="text-xl" style={{ ...serif, color: C.amber }}>
              {s.elder[0]}
            </div>
            <p className="mt-0.5 text-[0.98rem] leading-snug text-white/90">{s.elder[1]}</p>
          </div>
        </div>
        <div className="mx-auto mt-4 flex max-w-5xl items-center justify-between gap-4">
          <span className="w-24" />
          <div className="flex gap-2.5" role="tablist" aria-label="Story pages">
            {SLIDES.map((_, n) => (
              <button
                key={n}
                type="button"
                onClick={() => setI(n)}
                aria-label={`Page ${n + 1}`}
                aria-selected={n === i}
                role="tab"
                className={cn(
                  "h-2.5 w-2.5 rounded-full transition-all",
                  n === i ? "w-6 bg-[#F2B84B]" : "bg-white/25 hover:bg-white/45",
                )}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={next}
            autoFocus
            className="flex items-center gap-3 rounded-full px-7 py-3 text-base font-semibold text-[#0B2B2B] shadow-[0_0_30px_rgba(242,184,75,0.45)] transition-transform hover:-translate-y-0.5"
            style={{ background: `linear-gradient(180deg, #ffd98a, ${C.amber})`, ...serif }}
          >
            {last ? doneLabel : "Next"} <ArrowRight className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
