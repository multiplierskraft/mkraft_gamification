import { ArrowRight, Crown, EyeOff, Lock, Plus, Users, X } from "lucide-react";
import { useState } from "react";

import { ContourField } from "@/components/summit/ContourField";
import { chapterOf, leaderOfDay } from "@/engine/summit/engine";
import type { CharId, GameState, PeerRating } from "@/engine/summit/types";
import { cn } from "@/lib/utils";

import { Avatar, HudButton, useWorld } from "./meta";

export type Seat = { name: string; seat: CharId };

/** Setup: who is in the room, and which crew seat each person holds. */
export function CrewLobby({ value, onChange }: { value: Seat[]; onChange: (v: Seat[]) => void }) {
  const w = useWorld();
  const [name, setName] = useState("");
  const taken = new Set(value.map((p) => p.seat));
  const free = w.characters.filter((c) => !taken.has(c.id));
  const add = () => {
    const n = name.trim();
    if (!n || !free.length || value.some((p) => p.name.toLowerCase() === n.toLowerCase())) return;
    onChange([...value, { name: n, seat: free[0].id }]);
    setName("");
  };
  return (
    <section className="mt-10">
      <div className="eyebrow flex items-center gap-1.5 text-gold">
        <Users className="h-3.5 w-3.5" /> Your crew · same room, one screen
      </div>
      <p className="mt-1 max-w-2xl text-[0.92rem] leading-relaxed text-ivory/80">
        Add everyone playing and give each person a seat. Each seat comes with private information
        only that player sees. A different player leads each day, and the rest of the crew rate how
        they were led.
      </p>

      <div className="mt-4 space-y-2">
        {value.map((p, i) => {
          const seat = w.characters.find((c) => c.id === p.seat);
          return (
            <div
              key={p.name}
              className="hud-panel flex flex-wrap items-center gap-3 rounded-xl p-2.5"
            >
              <Avatar c={seat} size={40} />
              <div className="min-w-0 flex-1">
                <div className="text-[0.98rem] font-semibold text-ivory">{p.name}</div>
                <div className="text-[0.82rem] text-muted-foreground">
                  Leads Day {i + 1}
                  {value.length < w.chapters.length ? ` and every ${value.length} days after` : ""}
                </div>
              </div>
              <label className="flex items-center gap-2 text-[0.84rem] text-muted-foreground">
                Seat
                <select
                  value={p.seat}
                  onChange={(e) =>
                    onChange(value.map((x) => (x === p ? { ...x, seat: e.target.value } : x)))
                  }
                  className="rounded-lg border border-white/20 bg-background px-2 py-1.5 text-[0.9rem] text-ivory"
                >
                  {w.characters
                    .filter((c) => c.id === p.seat || !taken.has(c.id))
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} · {c.role}
                      </option>
                    ))}
                </select>
              </label>
              <button
                type="button"
                aria-label={`Remove ${p.name}`}
                onClick={() => onChange(value.filter((x) => x !== p))}
                className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-white/10 hover:text-ivory"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>

      {free.length > 0 && (
        <form
          className="mt-3 flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Player's first name"
            aria-label="Player's first name"
            data-crew-name
            maxLength={20}
            className="w-56 rounded-full border border-white/20 bg-background px-4 py-2 text-[0.95rem] text-ivory placeholder:text-muted-foreground focus:border-gold focus:outline-none"
          />
          <HudButton
            type="submit"
            disabled={!name.trim()}
            className="flex items-center gap-1.5 rounded-full border border-white/25 px-4 py-2 text-[0.9rem] text-ivory hover:border-gold/60 disabled:text-muted-foreground"
          >
            <Plus className="h-4 w-4" /> Add player
          </HudButton>
          <span className="text-[0.84rem] text-muted-foreground">
            {value.length < 2
              ? "At least 2 players."
              : `${value.length} players. Empty seats are played by the game.`}
          </span>
        </form>
      )}
    </section>
  );
}

/** A small tag naming whose turn it is to lead. */
export function LeaderTag({ s, className }: { s: GameState; className?: string }) {
  const leader = leaderOfDay(s);
  if (!leader) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-gold/50 bg-gold/10 px-3 py-1 text-[0.86rem] text-ivory",
        className,
      )}
    >
      <Crown className="h-3.5 w-3.5 text-gold" />
      Leading today: <span className="font-semibold">{leader.name}</span>
    </span>
  );
}

/** Start of day: pass the device round so each player reads their seat's private brief alone. */
export function SecretBriefings({ s, onClose }: { s: GameState; onClose: () => void }) {
  const w = useWorld();
  const leader = leaderOfDay(s);
  const others = (s.crew?.players ?? []).filter((p) => p !== leader);
  const [i, setI] = useState(0);
  const [open, setOpen] = useState(false);
  const p = others[i];
  if (!p) return null;
  const seat = w.characters.find((c) => c.id === p.seat)!;
  const state = s.chars[p.seat];
  const next = () => {
    setOpen(false);
    if (i >= others.length - 1) onClose();
    else setI(i + 1);
  };
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-background p-5" role="dialog">
      <div className="hud-panel w-full max-w-xl rounded-2xl p-6">
        <div className="eyebrow text-gold">
          Private brief {i + 1} of {others.length}
        </div>
        {!open ? (
          <>
            <h2 className="mt-2 font-display text-4xl leading-tight text-ivory">
              Pass the screen to {p.name}
            </h2>
            <p className="mt-2 flex items-center gap-2 text-[0.95rem] text-ivory/80">
              <EyeOff className="h-4 w-4 text-gold" />
              Everyone else, including {leader?.name}, looks away.
            </p>
            <HudButton
              sound="open"
              data-brief="reveal"
              onClick={() => setOpen(true)}
              className="mt-6 flex items-center gap-2 rounded-full border border-gold bg-gold/90 px-6 py-3 text-background hover:bg-gold"
            >
              <Lock className="h-4 w-4" />
              <span className="hud-label text-sm font-semibold">I'm {p.name}. Show my brief</span>
            </HudButton>
          </>
        ) : (
          <>
            <div className="mt-3 flex items-center gap-3">
              <Avatar c={seat} size={52} />
              <div>
                <div className="font-display text-2xl leading-tight text-ivory">
                  {p.name}, you are {seat.name}
                </div>
                <div className="text-[0.88rem] text-muted-foreground">{seat.role}</div>
              </div>
            </div>
            <dl className="mt-4 space-y-3 text-[0.95rem] leading-snug">
              <div>
                <dt className="text-[0.8rem] font-semibold text-gold">Only you know this</dt>
                <dd className="text-ivory">{seat.hidden}</dd>
              </div>
              <div>
                <dt className="text-[0.8rem] font-semibold text-gold">What you want</dt>
                <dd className="text-ivory/90">{seat.motivation}</dd>
              </div>
              <div>
                <dt className="text-[0.8rem] font-semibold text-gold">
                  What you need from today's leader
                </dt>
                <dd className="text-ivory/90">{seat.needs}</dd>
              </div>
              <div>
                <dt className="text-[0.8rem] font-semibold text-gold">How you feel right now</dt>
                <dd className="text-ivory/90">
                  {state.mood}. Trust in the leader {state.relationship}/100, stress {state.stress}
                  /100.
                </dd>
              </div>
            </dl>
            <p className="mt-4 rounded-lg border border-white/10 p-3 text-[0.88rem] leading-snug text-muted-foreground">
              Play it honestly. Share what you know only if {leader?.name} makes it worth sharing:
              asks, listens, and doesn't punish bad news.
            </p>
            <HudButton
              sound="open"
              data-brief="hide"
              onClick={next}
              className="mt-5 flex items-center gap-2 rounded-full border border-gold bg-gold/90 px-6 py-3 text-background hover:bg-gold"
            >
              <span className="hud-label text-sm font-semibold">
                Hide it{i < others.length - 1 ? " and pass on" : ". Back to the day"}
              </span>
              <ArrowRight className="h-4 w-4" />
            </HudButton>
          </>
        )}
      </div>
    </div>
  );
}

const QUESTIONS = [
  { key: "listen" as const, label: "listened to me before deciding" },
  { key: "clear" as const, label: "was clear about the decision and why" },
];

/** End of day: every crew member rates how they were led today. */
export function PeerCheck({ s, onSave }: { s: GameState; onSave: (r: PeerRating[]) => void }) {
  const ch = chapterOf(s);
  const leader = leaderOfDay(s);
  const others = (s.crew?.players ?? []).filter((p) => p !== leader);
  const [ratings, setRatings] = useState<Record<string, Partial<PeerRating>>>({});
  const set = (from: string, patch: Partial<PeerRating>) =>
    setRatings((r) => ({ ...r, [from]: { ...r[from], ...patch } }));
  const ready = others.every((p) => ratings[p.name]?.listen && ratings[p.name]?.clear);
  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-background">
      <ContourField />
      <div className="relative z-10 mx-auto max-w-3xl px-6 pb-16 pt-20">
        <div className="eyebrow text-gold">{ch.day.split(" · ")[0]} · crew feedback</div>
        <h1 className="mt-2 font-display text-5xl leading-tight text-ivory">
          How did {leader?.name} lead today?
        </h1>
        <p className="mt-2 max-w-2xl text-[0.98rem] leading-relaxed text-ivory/80">
          Each crew member answers for themselves. Rate what happened at the table, not whether the
          mission is going well. Your ratings change how much your character trusts the leader
          tomorrow.
        </p>

        <div className="mt-6 space-y-3">
          {others.map((p) => (
            <div key={p.name} className="hud-panel rounded-xl p-4" data-peer={p.name}>
              <div className="text-[1.02rem] font-semibold text-ivory">{p.name}</div>
              {QUESTIONS.map((q) => (
                <div key={q.key} className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[0.92rem] text-ivory/85">
                    {leader?.name} {q.label}
                  </span>
                  <span className="flex gap-1.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        type="button"
                        aria-label={`${n} out of 5`}
                        aria-pressed={ratings[p.name]?.[q.key] === n}
                        onClick={() => set(p.name, { [q.key]: n })}
                        className={cn(
                          "h-9 w-9 rounded-full border text-[0.9rem] font-semibold transition-colors",
                          ratings[p.name]?.[q.key] === n
                            ? "border-gold bg-gold text-background"
                            : "border-white/20 text-ivory/80 hover:border-gold/60",
                        )}
                      >
                        {n}
                      </button>
                    ))}
                  </span>
                </div>
              ))}
              <input
                value={ratings[p.name]?.word ?? ""}
                onChange={(e) => set(p.name, { word: e.target.value })}
                placeholder={`One thing ${leader?.name} should keep doing or change (optional)`}
                aria-label={`${p.name}'s comment`}
                maxLength={140}
                className="mt-3 w-full rounded-lg border border-white/15 bg-background px-3 py-2 text-[0.92rem] text-ivory placeholder:text-muted-foreground focus:border-gold focus:outline-none"
              />
            </div>
          ))}
        </div>

        <HudButton
          sound="open"
          disabled={!ready}
          onClick={() =>
            onSave(
              others.map((p) => ({
                from: p.name,
                listen: ratings[p.name]!.listen!,
                clear: ratings[p.name]!.clear!,
                word: ratings[p.name]?.word?.trim() || undefined,
              })),
            )
          }
          className="mt-6 flex items-center gap-3 rounded-full border border-gold bg-gold/90 px-6 py-3 text-background hover:bg-gold disabled:border-white/15 disabled:bg-white/10 disabled:text-muted-foreground"
        >
          <span className="hud-label text-sm font-semibold">Save crew feedback</span>
          <ArrowRight className="h-4 w-4" />
        </HudButton>
      </div>
    </div>
  );
}

/** Debrief: what the crew said about each person's days in the leader's chair. */
export function CrewFeedback({ s }: { s: GameState }) {
  if (!s.crew) return null;
  const days = Object.entries(s.peer ?? {}).map(([d, v]) => ({ day: Number(d), ...v }));
  const avg = (ns: number[]) => (ns.length ? ns.reduce((a, n) => a + n, 0) / ns.length : 0);
  return (
    <ul className="mt-3 space-y-3">
      {s.crew.players.map((p) => {
        const led = days.filter((d) => d.leader === p.name);
        const all = led.flatMap((d) => d.ratings);
        const listen = avg(all.map((r) => r.listen));
        const clear = avg(all.map((r) => r.clear));
        const words = all.filter((r) => r.word);
        return (
          <li key={p.name} className="rounded-lg border border-white/10 bg-black/20 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[0.98rem] font-semibold text-ivory">{p.name}</span>
              <span className="text-[0.82rem] text-muted-foreground">
                {led.length
                  ? `Led ${led.map((d) => `Day ${d.day + 1}`).join(", ")}`
                  : "Didn't lead a day"}
              </span>
            </div>
            {all.length > 0 && (
              <>
                <div className="mt-2 grid gap-1 text-[0.88rem] text-ivory/85">
                  <span>
                    Listened before deciding:{" "}
                    <span className="hud-num text-gold">{listen.toFixed(1)}</span> / 5
                  </span>
                  <span>
                    Clear about the decision and why:{" "}
                    <span className="hud-num text-gold">{clear.toFixed(1)}</span> / 5
                  </span>
                </div>
                {words.map((r, i) => (
                  <p key={i} className="mt-1.5 text-[0.86rem] leading-snug text-muted-foreground">
                    “{r.word}” — {r.from}
                  </p>
                ))}
              </>
            )}
          </li>
        );
      })}
    </ul>
  );
}
