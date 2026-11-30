import { Trophy } from "lucide-react";

import { cn } from "@/lib/utils";

import { useStandings, type Entry } from "./leaderboard";

const ENDING_WORD = { bloom: "Bloomed", flicker: "Recovered", dark: "Withered" } as const;

const healthColor = (h: number) => (h >= 80 ? "#7fd1a3" : h >= 50 ? "#F2B84B" : "#E86A5A");

/** Where a run is: still playing, or how it ended. */
const progressOf = (e: Entry) =>
  e.ending ? ENDING_WORD[e.ending] : e.levels ? `Level ${e.levels} of 5 done` : "Just started";

/**
 * The leaderboard: one line per player, healthiest tree first, refreshed as people play.
 * Light on purpose (no 3D), so the dashboard can show it too.
 */
export function Standings({
  limit = 10,
  compact,
  className,
}: {
  limit?: number;
  /** Fewer details, for small spaces like the dashboard. */
  compact?: boolean;
  className?: string;
}) {
  const s = useStandings(limit);
  const rows = s
    ? [
        ...s.top.map((e, i) => ({ rank: i + 1, e })),
        ...(s.you && s.you.rank > s.top.length ? [{ rank: s.you.rank, e: s.you.entry }] : []),
      ]
    : [];
  const me = s?.you?.entry.playerId;
  return (
    <div className={className}>
      <p className="text-[0.75rem] text-white/50">
        {!s
          ? "Loading…"
          : s.shared
            ? "Every player, healthiest tree first. Updates after each level."
            : "Players on this device, healthiest tree first. Updates after each level."}
      </p>
      <ol className="mt-2.5 space-y-1 text-[0.85rem]">
        {rows.map(({ rank, e }) => (
          <li
            key={e.playerId}
            className={cn(
              "flex items-center gap-2.5 rounded-lg px-2.5 py-1.5",
              e.playerId === me ? "bg-[#F2B84B]/15 ring-1 ring-[#F2B84B]/50" : "bg-black/25",
            )}
          >
            <span className="w-6 shrink-0 text-center tabular-nums text-white/55">
              {rank <= 3 ? (
                <Trophy
                  className="mx-auto h-4 w-4"
                  style={{ color: ["#F2B84B", "#cfd6d4", "#c98b5a"][rank - 1] }}
                  aria-label={`${rank}`}
                />
              ) : (
                rank
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold">
                {e.name}
                {e.playerId === me && <span className="font-normal text-white/55"> (you)</span>}
              </span>
              {!compact && (
                <span className="block text-[0.72rem] text-white/50">{progressOf(e)}</span>
              )}
            </span>
            <span className="flex w-20 shrink-0 items-center gap-1.5" title="Heartwood health">
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                <span
                  className="block h-full rounded-full"
                  style={{ width: `${e.health}%`, background: healthColor(e.health) }}
                />
              </span>
              <span className="w-7 text-right tabular-nums">{e.health}</span>
            </span>
            {!compact && (
              <span className="w-16 shrink-0 text-right text-[0.78rem] tabular-nums text-white/55">
                {e.score} pts
              </span>
            )}
          </li>
        ))}
        {s && rows.length === 0 && (
          <li className="text-white/50">No one yet. Finish a level to join the board.</li>
        )}
      </ol>
    </div>
  );
}
