import { useMemo, useState, type ReactNode } from "react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { GLOSSARY, type GlossaryTerm } from "@/engine/summit/glossary";
import type { WorldId } from "@/engine/summit/types";

import { useWorld } from "./meta";

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** One regex per world: every term, longest first, whole words only. */
const PATTERNS = new Map<WorldId, { re: RegExp; terms: Map<string, GlossaryTerm> }>();
function patternFor(world: WorldId) {
  let p = PATTERNS.get(world);
  if (!p) {
    const terms = new Map<string, GlossaryTerm>();
    for (const t of GLOSSARY[world]) for (const m of t.match) terms.set(m.toLowerCase(), t);
    const alts = [...terms.keys()].sort((a, b) => b.length - a.length).map(escape);
    p = { re: new RegExp(`(?<![\\w-])(${alts.join("|")})(?![\\w-])`, "gi"), terms };
    PATTERNS.set(world, p);
  }
  return p;
}

/**
 * Plain text with any specialist words underlined. Tap or hover one to see what it means,
 * so nobody has to leave the game to look it up. Each term is marked once per block.
 * Inside a button (a card, a choice) pass `inert`: the term is still marked, and its meaning
 * shows as a native tooltip, so tapping it still plays the card.
 */
export function Glossed({ text, inert }: { text: string; inert?: boolean }) {
  const world = useWorld();
  const parts = useMemo(() => {
    const { re, terms } = patternFor(world.id);
    const out: ReactNode[] = [];
    const used = new Set<GlossaryTerm>();
    let last = 0;
    for (const m of text.matchAll(re)) {
      const term = terms.get(m[0].toLowerCase());
      if (!term || used.has(term)) continue;
      used.add(term);
      out.push(text.slice(last, m.index));
      out.push(
        inert ? (
          <span
            key={m.index}
            title={term.explain}
            className="underline decoration-gold/60 decoration-dotted decoration-2 underline-offset-[3px]"
          >
            {m[0]}
          </span>
        ) : (
          <Term key={m.index} word={m[0]} term={term} />
        ),
      );
      last = m.index + m[0].length;
    }
    out.push(text.slice(last));
    return out;
  }, [text, inert, world.id]);
  return <>{parts}</>;
}

function Term({ word, term }: { word: string; term: GlossaryTerm }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        type="button"
        onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)}
        onClick={(e) => e.stopPropagation()}
        className="cursor-help underline decoration-gold/70 decoration-dotted decoration-2 underline-offset-[3px] hover:text-gold-soft"
        aria-label={`${word}: what this means`}
      >
        {word}
      </PopoverTrigger>
      <PopoverContent
        side="top"
        className="z-[80] w-64 border-gold/40 bg-background/95 p-3 text-left backdrop-blur-md"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <div className="hud-label text-[0.68rem] text-gold-soft">{term.match[0]}</div>
        <p className="mt-1 font-sans text-[0.86rem] leading-snug text-ivory/90">{term.explain}</p>
      </PopoverContent>
    </Popover>
  );
}
