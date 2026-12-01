import { Mail, MailOpen, Repeat, X } from "lucide-react";
import { useEffect, useState } from "react";

import { getWorld } from "@/engine/summit/worlds";
import { fingerprint, fmtClock } from "@/engine/summit/engine";
import type { GameState } from "@/engine/summit/types";
import { cn } from "@/lib/utils";

import {
  Avatar as CharAvatar,
  DeltaChips,
  fromIcon,
  fromName,
  HudButton,
  METRIC_KEYS,
  useWorld,
} from "./meta";
import { MedallionShowcase } from "./Medallions";
import { ObjectivesPanel, type PanelId } from "./Overlays";

const TITLES: Record<PanelId, string> = {
  objectives: "Today",
  inbox: "Inbox",
  log: "Timeline",
  profile: "Skills",
};

/** The in-mission info drawer groups everything that isn't the current decision. */
const INFO_TABS: PanelId[] = ["objectives", "inbox", "log", "profile"];

export function SidePanel({
  id: initial,
  s,
  unlockedMedallions = [],
  recentMedallions = [],
  onEquipMedallion,
  onClose,
  onRead,
}: {
  id: PanelId;
  s: GameState | null;
  unlockedMedallions?: string[];
  recentMedallions?: string[];
  onEquipMedallion?: (id: string | null) => void;
  onClose: () => void;
  onRead: (msgId?: string) => void;
}) {
  const [id, setId] = useState<PanelId>(initial);
  const tabs = s && INFO_TABS.includes(initial) ? INFO_TABS : null;
  const unread = s?.inbox.filter((m) => !m.read).length ?? 0;
  return (
    <div className="fixed inset-0 z-[70] flex justify-end" onClick={onClose}>
      <div className="absolute inset-0 bg-black/50 animate-fade-in" />
      <aside
        className="hud-panel animate-toast-in relative flex h-full w-full max-w-md flex-col rounded-l-2xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={TITLES[id]}
      >
        <div className="flex items-center justify-between border-b border-[var(--hud-line)] px-5 py-4">
          {tabs ? (
            <div className="flex gap-1" role="tablist">
              {tabs.map((t) => (
                <button
                  key={t}
                  role="tab"
                  aria-selected={t === id}
                  onClick={() => setId(t)}
                  className={cn(
                    "relative rounded-full px-3 py-1 text-[0.84rem] transition-colors",
                    t === id ? "bg-gold/15 text-gold" : "text-muted-foreground hover:text-ivory",
                  )}
                >
                  {TITLES[t]}
                  {t === "inbox" && unread > 0 && (
                    <span className="ml-1 rounded-full bg-fall px-1.5 font-mono text-[0.7rem] text-background">
                      {unread}
                    </span>
                  )}
                </button>
              ))}
            </div>
          ) : (
            <h2 className="hud-label text-sm text-ivory">{TITLES[id]}</h2>
          )}
          <HudButton
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:text-ivory"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </HudButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {id === "objectives" && s && <ObjectivesPanel s={s} />}
          {id === "inbox" && s && <Inbox s={s} onRead={onRead} />}
          {id === "log" && s && <Timeline s={s} />}
          {id === "profile" && s && (
            <Profile
              s={s}
              unlockedMedallions={unlockedMedallions}
              recentMedallions={recentMedallions}
              onEquipMedallion={onEquipMedallion}
            />
          )}
        </div>
      </aside>
    </div>
  );
}

function Avatar({ from }: { from: string }) {
  const world = useWorld();
  const m = world.characters.find((c) => c.id === from);
  if (m) return <CharAvatar c={m} size={32} />;
  const Icon = fromIcon(world, from) ?? Mail;
  return (
    <span className="hud-medallion grid h-8 w-8 place-items-center text-gold">
      <Icon className="h-3.5 w-3.5" />
    </span>
  );
}

function Inbox({ s, onRead }: { s: GameState; onRead: (id?: string) => void }) {
  const world = useWorld();
  const [open, setOpen] = useState<string | null>(s.inbox[0]?.id ?? null);
  useEffect(() => {
    if (open) onRead(open);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  return (
    <div className="space-y-2">
      <div className="flex justify-end">
        <button
          onClick={() => onRead()}
          className="font-mono text-[0.72rem] uppercase tracking-wide text-muted-foreground hover:text-ivory"
        >
          Mark all read
        </button>
      </div>
      {s.inbox.map((m) => (
        <button
          key={m.id}
          onClick={() => setOpen(open === m.id ? null : m.id)}
          className={cn(
            "w-full rounded-lg border p-3 text-left transition-colors",
            open === m.id ? "border-gold/40 bg-gold/5" : "border-white/10 hover:bg-white/5",
          )}
        >
          <div className="flex items-start gap-3">
            <Avatar from={m.from} />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[0.84rem] text-muted-foreground">
                  {fromName(world, m.from)}
                </span>
                <span className="flex items-center gap-1 font-mono text-[0.7rem] text-muted-foreground">
                  {m.read ? (
                    <MailOpen className="h-3 w-3" />
                  ) : (
                    <span className="h-1.5 w-1.5 rounded-full bg-gold" />
                  )}
                  {fmtClock(m.clock)}
                </span>
              </div>
              <div className={cn("text-sm", m.read ? "text-ivory/80" : "font-semibold text-ivory")}>
                {m.subject}
              </div>
              {open === m.id && (
                <p className="mt-2 whitespace-pre-line text-[0.88rem] leading-relaxed text-ivory/80">
                  {m.body}
                </p>
              )}
            </div>
          </div>
        </button>
      ))}
    </div>
  );
}

function Timeline({ s }: { s: GameState }) {
  return (
    <ol className="relative space-y-0 border-l border-[var(--hud-line)] pl-4">
      {s.log.map((l) => (
        <li key={l.id} className="relative pb-4">
          <span
            className={cn(
              "absolute -left-[21px] top-1 h-2.5 w-2.5 rotate-45 border",
              l.kind === "consequence"
                ? "border-sky-300 bg-sky-300/30"
                : l.kind === "milestone"
                  ? "border-gold bg-gold"
                  : l.tone === "bad"
                    ? "border-fall bg-fall/40"
                    : l.tone === "good"
                      ? "border-rise bg-rise/40"
                      : "border-white/40 bg-background",
            )}
          />
          <div className="flex items-center gap-2 font-mono text-[0.7rem] uppercase tracking-wide text-muted-foreground">
            <span>
              D{l.chapter + 1} · {fmtClock(l.clock)}
            </span>
            <span>{l.kind}</span>
          </div>
          <div className="text-sm text-ivory">{l.title}</div>
          {l.causedBy && (
            <div className="mt-0.5 flex items-center gap-1 text-[0.8rem] text-sky-200/80">
              <Repeat className="h-3 w-3" /> echo of “{l.causedBy}”
            </div>
          )}
          <p className="mt-0.5 text-[0.84rem] leading-snug text-muted-foreground">{l.detail}</p>
          {l.effects && (
            <div className="mt-1">
              <DeltaChips effects={l.effects} size="xs" />
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}

export function FingerprintBars({ s, compact }: { s: GameState; compact?: boolean }) {
  const rows = fingerprint(s).map((r) => ({
    ...r,
    // Show the evidence that explains the level, not the loudest contrary moment.
    lead: r.evidence.find((e) => (r.score >= 55 ? e.weight > 0 : e.weight < 0)) ?? r.evidence[0],
  }));
  return (
    <div className="space-y-3">
      {rows.map((r) => (
        <div key={r.cap}>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm text-ivory">{r.label}</span>
            <span
              className={cn(
                "font-mono text-[0.72rem] uppercase tracking-wide",
                r.level === "Strong"
                  ? "text-rise"
                  : r.level === "Solid"
                    ? "text-gold-soft"
                    : r.level === "Not observed"
                      ? "text-muted-foreground"
                      : "text-amber-300",
              )}
            >
              {r.level}
            </span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
            <span
              className="block h-full rounded-full transition-[width] duration-700"
              style={{
                width: `${r.level === "Not observed" ? 0 : r.score}%`,
                background:
                  r.score >= 62 ? "var(--gold)" : r.score >= 45 ? "#e0a84a" : "var(--danger)",
              }}
            />
          </div>
          {!compact && r.lead && (
            <p className="mt-1 text-[0.8rem] leading-snug text-muted-foreground">
              <span className={r.lead.weight > 0 ? "text-rise" : "text-fall"}>
                {r.lead.weight > 0 ? "▲" : "▼"}
              </span>{" "}
              {r.lead.note} <span className="text-muted-foreground/60">— {r.lead.source}</span>
            </p>
          )}
        </div>
      ))}
    </div>
  );
}

function Profile({
  s,
  unlockedMedallions = [],
  recentMedallions = [],
  onEquipMedallion,
}: {
  s: GameState;
  unlockedMedallions?: string[];
  recentMedallions?: string[];
  onEquipMedallion?: (id: string | null) => void;
}) {
  const world = useWorld();
  const allMedallions = Array.from(new Set([...(s.medallions ?? []), ...unlockedMedallions]));
  return (
    <div className="space-y-5">
      <p className="text-[0.86rem] leading-relaxed text-muted-foreground">
        Built only from what you did — {s.evidence.length} observed behaviours so far. It sharpens
        as you climb.
      </p>
      <FingerprintBars s={s} />
      <div className="rounded-lg border border-white/10 p-3">
        <div className="eyebrow mb-2">Vitals now</div>
        <div className="grid grid-cols-2 gap-2">
          {METRIC_KEYS.map((k) => (
            <div key={k} className="flex items-center justify-between text-[0.86rem]">
              <span className="text-muted-foreground">{world.metrics[k].label}</span>
              <span className="hud-num text-ivory">{s.metrics[k]}</span>
            </div>
          ))}
        </div>
      </div>
      <div>
        <div className="eyebrow mb-2 flex items-center justify-between">
          <span>HUD Medallions</span>
          <span className="hud-num text-gold-soft">{allMedallions.length}/8</span>
        </div>
        <MedallionShowcase
          unlockedIds={allMedallions}
          recentIds={recentMedallions}
          equippedId={s.equippedMedallion}
          onEquip={onEquipMedallion}
          compact
        />
      </div>
    </div>
  );
}
