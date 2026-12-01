import { ChevronDown, ChevronUp, Repeat } from "lucide-react";
import { metricIcon } from "@/components/summit/icons";
import { useEffect, useState } from "react";

import { canAfford, cardById, chapterOf } from "@/engine/summit/engine";
import { sfx } from "@/components/summit/sound";
import type { Card, GameState } from "@/engine/summit/types";
import { cn } from "@/lib/utils";

import { Glossed } from "./Glossed";
import { WhereWeAre } from "./Recap";
import { cardReactions, HintButton, type Reaction } from "./Hints";
import {
  Avatar,
  HudButton,
  impactArrows,
  KIND_UI,
  METRIC_KEYS,
  Portrait,
  useCharacter,
  useWorld,
} from "./meta";

/**
 * A decision card: title, one line, cost, and what it is likely to move (direction and
 * rough size, not the exact points: those show once you choose).
 */
export function DecisionCard({
  card,
  disabled,
  playing,
  index,
  reactions,
  onPlay,
  onPreview,
}: {
  card: Card;
  reactions: Reaction[];
  disabled: boolean;
  playing: boolean;
  index: number;
  onPlay: () => void;
  onPreview: (c: Card | null) => void;
}) {
  const world = useWorld();
  const moves = METRIC_KEYS.filter((k) => card.effects?.[k]);
  const kind = KIND_UI[card.kind];
  const KindIcon = kind.icon;
  const rot = (index - 1) * 4;
  const portrait = useCharacter(card.char ?? "");

  return (
    <button
      type="button"
      data-disabled={disabled}
      onMouseEnter={() => {
        if (!disabled) sfx("hover");
        onPreview(card);
      }}
      onMouseLeave={() => onPreview(null)}
      onFocus={() => onPreview(card)}
      onBlur={() => onPreview(null)}
      onClick={() => {
        if (disabled) return sfx("deny");
        onPreview(null);
        onPlay();
      }}
      className={cn(
        "game-card group flex h-[262px] w-[196px] shrink-0 flex-col p-2.5 text-left",
        playing ? "animate-play-out" : "animate-deal-in",
      )}
      style={
        {
          "--deal-rot": `${rot}deg`,
          transform: `rotate(${rot}deg)`,
          animationDelay: playing ? "0s" : `${index * 0.09}s`,
        } as React.CSSProperties
      }
      aria-label={`${card.title}. ${card.flavor} Costs ${card.cost} time tokens.`}
    >
      <span
        className={cn(
          "hud-medallion absolute left-1/2 top-[-14px] grid h-8 w-8 -translate-x-1/2 place-items-center",
          disabled ? "text-fall" : "text-gold",
        )}
        title={`${card.cost} Time Token${card.cost === 1 ? "" : "s"}`}
      >
        <span className="hud-num text-sm font-semibold">{card.cost}</span>
      </span>

      <div
        className="relative mt-3 grid h-[92px] place-items-center overflow-hidden rounded-lg border border-white/10"
        style={{ background: kind.art }}
      >
        <div className="blueprint absolute inset-0 opacity-40" />
        {portrait ? (
          <span
            className="relative rounded-full border-2 shadow-xl"
            style={{ borderColor: kind.color }}
          >
            <Avatar c={portrait} size={72} />
          </span>
        ) : (
          <KindIcon
            className="relative h-10 w-10 text-white/85 drop-shadow-[0_4px_12px_rgba(0,0,0,0.6)]"
            strokeWidth={1.3}
          />
        )}
        <span
          className="hud-label absolute left-2 top-1.5 text-[0.68rem]"
          style={{ color: kind.color }}
        >
          {kind.label}
        </span>
      </div>

      <div className="mt-2.5 px-1">
        <h4 className="font-display text-[1.08rem] leading-tight text-ivory group-hover:text-gold-soft">
          {card.title}
        </h4>
        <p className="mt-1 line-clamp-2 text-[0.84rem] leading-snug text-muted-foreground">
          <Glossed text={card.flavor} inert />
        </p>
      </div>

      {(moves.length > 0 || reactions.length > 0) && (
        <div className="mt-auto px-1" aria-label="Likely impact">
          <div className="flex flex-wrap items-center gap-1">
            {moves.map((k) => {
              const v = card.effects![k]!;
              const ui = world.metrics[k];
              const Icon = metricIcon(ui.icon);
              return (
                <span
                  key={k}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[0.72rem]",
                    v > 0 ? "border-rise/40 bg-rise/10" : "border-fall/40 bg-fall/10",
                  )}
                  title={`${ui.label}: ${v > 0 ? "goes up" : "goes down"}${Math.abs(v) >= 4 ? " a lot" : ""}`}
                >
                  <Icon className="h-3 w-3" style={{ color: ui.color }} />
                  <span className="text-ivory/90">{ui.short}</span>
                  <span className={cn("font-mono font-bold", v > 0 ? "text-rise" : "text-fall")}>
                    {impactArrows(v)}
                  </span>
                </span>
              );
            })}
            {reactions.slice(0, 3).map((r) => (
              <span
                key={r.id}
                className={cn(
                  "inline-flex items-center gap-0.5 rounded-full border py-0.5 pl-0.5 pr-1.5",
                  r.dir > 0 ? "border-rise/40 bg-rise/10" : "border-fall/40 bg-fall/10",
                )}
                title={`${world.characters.find((c) => c.id === r.id)?.name ?? ""} would likely ${r.dir > 0 ? "trust you more" : "trust you less"}`}
              >
                <Portrait id={r.id} size={16} />
                <span
                  className={cn(
                    "font-mono text-[0.68rem] font-bold",
                    r.dir > 0 ? "text-rise" : "text-fall",
                  )}
                >
                  {impactArrows(r.dir * (r.strong ? 4 : 1))}
                </span>
              </span>
            ))}
          </div>
        </div>
      )}
      {card.later?.length ? (
        <span
          className={cn(
            "flex items-center gap-1 px-1 text-[0.72rem] text-sky-200/80",
            moves.length > 0 || reactions.length > 0 ? "mt-1.5" : "mt-auto",
          )}
          title="This choice may come back later"
        >
          <Repeat className="h-3 w-3" /> may echo later
        </span>
      ) : null}
    </button>
  );
}

export function CardHand({
  s,
  onPlay,
  onPreview,
  onHint,
  blocked,
}: {
  s: GameState;
  onPlay: (id: string) => void;
  onPreview: (c: Card | null) => void;
  onHint: () => void;
  blocked: boolean;
}) {
  const [playing, setPlaying] = useState<string | null>(null);
  const [hidden, setHidden] = useState(false);
  const [idle, setIdle] = useState(false);
  const cards = s.hand.map((id) => cardById(s, id)).filter((c): c is Card => Boolean(c));
  const ch = chapterOf(s);
  const scene = Math.min(s.roundInChapter, ch.rounds - 1);

  // Offer a hint if the player hesitates for 20 seconds on a hand.
  useEffect(() => {
    setIdle(false);
    const id = setTimeout(() => setIdle(true), 20000);
    return () => clearTimeout(id);
  }, [s.hand]);

  const play = (id: string) => {
    if (playing) return;
    setPlaying(id);
    sfx("play");
    setTimeout(() => {
      onPlay(id);
      setPlaying(null);
    }, 420);
  };

  return (
    <div className="pointer-events-none relative flex flex-col items-center">
      <div className="pointer-events-auto mb-2 max-w-2xl px-4 text-center">
        <WhereWeAre s={s} />
        <div className="hud-label text-[0.75rem] text-gold-soft">
          Scene {scene + 1} of {ch.rounds}
        </div>
        <p
          key={`${ch.index}-${scene}`}
          className="animate-rise-in mt-1 font-display text-lg leading-snug text-ivory/90 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]"
        >
          <Glossed text={ch.brief[scene] ?? ch.stakes} />
        </p>
        <h2
          key={`q-${ch.index}-${scene}`}
          className="animate-rise-in mx-auto mt-3 inline-flex items-center gap-2 rounded-full border border-gold/60 bg-background/80 px-5 py-1.5 font-display text-2xl text-gold shadow-[0_0_24px_oklch(0.78_0.11_82/0.25)] backdrop-blur-sm"
          style={{ animationDelay: "0.25s" }}
        >
          What do you do?
          <ChevronDown className="h-5 w-5 animate-bounce" aria-hidden />
        </h2>
      </div>
      <div className="pointer-events-auto mb-1 flex items-center gap-2">
        <HintButton s={s} cards={cards} onUse={onHint} pulse={idle && !blocked} />
        <HudButton
          onClick={() => setHidden((h) => !h)}
          className="hud-panel flex items-center gap-1.5 rounded-full px-3 py-1 text-[0.8rem] text-ivory/70 hover:text-ivory"
          aria-label={hidden ? "Show decisions" : "Hide decisions"}
        >
          {hidden ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </HudButton>
      </div>
      {!hidden && (
        <div
          key={s.hand.join()}
          className="pointer-events-auto flex items-end justify-center gap-4 px-2 pt-4"
        >
          {cards.map((c, i) => (
            <DecisionCard
              key={c.id}
              card={c}
              index={i}
              reactions={cardReactions(s, c)}
              playing={playing === c.id}
              disabled={blocked || !canAfford(s, c) || (playing !== null && playing !== c.id)}
              onPlay={() => play(c.id)}
              onPreview={onPreview}
            />
          ))}
        </div>
      )}
    </div>
  );
}
