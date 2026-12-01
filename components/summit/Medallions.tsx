import {
  Award,
  Check,
  Compass,
  Crown,
  Flame,
  Handshake,
  Lock,
  Mountain,
  Scale,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useState, type ReactNode } from "react";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  MEDALLIONS,
  medallionById,
  type MedallionDef,
  type MedallionIconId,
  type MedallionTier,
} from "@/engine/summit/medallions";
import { sfx } from "@/components/summit/sound";
import { cn } from "@/lib/utils";

const ICONS: Record<MedallionIconId, typeof Award> = {
  handshake: Handshake,
  "shield-check": ShieldCheck,
  compass: Compass,
  flame: Flame,
  crown: Crown,
  scale: Scale,
  sparkles: Sparkles,
  mountain: Mountain,
};

export const MEDALLION_TIER_CLASS: Record<MedallionTier, string> = {
  gold: "hud-medallion-gold",
  emerald: "hud-medallion-emerald",
  azure: "hud-medallion-azure",
  amber: "hud-medallion-amber",
  crimson: "hud-medallion-crimson",
  prismatic: "hud-medallion-prismatic",
};

export function MedallionIcon({ id, className }: { id: MedallionIconId; className?: string }) {
  const Icon = ICONS[id] ?? Award;
  return <Icon className={className} />;
}

/** Displays the exact simulation milestone criteria when hovering a locked medallion. */
export function MedallionCriteriaTooltip({
  def,
  side = "bottom",
  children,
}: {
  def: MedallionDef;
  side?: "top" | "bottom" | "left" | "right";
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent
        side={side}
        sideOffset={8}
        className="hud-panel z-[95] w-64 rounded-lg border border-gold/35 bg-[var(--surface)] px-3 py-2.5 text-left text-ivory shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-display text-[0.95rem] leading-tight text-ivory">{def.title}</span>
          <span className="inline-flex items-center gap-1 font-mono text-[0.62rem] uppercase tracking-wider text-muted-foreground">
            <Lock className="h-2.5 w-2.5" />
            Locked
          </span>
        </div>
        <div className="mt-0.5 text-[0.72rem] text-gold-soft">{def.cosmeticLabel}</div>
        <div className="mt-1.5 border-t border-[var(--hud-line)] pt-1.5">
          <div className="font-mono text-[0.62rem] uppercase tracking-wider text-muted-foreground">
            Unlock milestone
          </div>
          <p className="mt-0.5 text-[0.76rem] leading-snug text-ivory/90">{def.milestone}</p>
        </div>
      </TooltipContent>
    </Tooltip>
  );
}

export function MedallionBadge({
  def,
  unlocked = true,
  equipped = false,
  newlyUnlocked = false,
  size = "md",
  className,
}: {
  def: MedallionDef;
  unlocked?: boolean;
  equipped?: boolean;
  newlyUnlocked?: boolean;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}) {
  const dims =
    size === "xs" ? "h-6 w-6" : size === "sm" ? "h-8 w-8" : size === "lg" ? "h-11 w-11" : "h-9 w-9";
  const iconDims =
    size === "xs"
      ? "h-3 w-3"
      : size === "sm"
        ? "h-3.5 w-3.5"
        : size === "lg"
          ? "h-5 w-5"
          : "h-4 w-4";

  const badge = (
    <span
      tabIndex={unlocked ? undefined : 0}
      className={cn(
        "hud-medallion grid shrink-0 place-items-center",
        dims,
        unlocked ? MEDALLION_TIER_CLASS[def.tier] : "hud-medallion-locked cursor-help",
        equipped && unlocked && "hud-medallion-equipped",
        newlyUnlocked && unlocked && "hud-medallion-unlocked-glow",
        className,
      )}
      title={unlocked ? `${def.title} (${def.cosmeticLabel}) — ${def.milestone}` : undefined}
      aria-label={
        unlocked ? def.title : `${def.title} (locked) — Required milestone: ${def.milestone}`
      }
    >
      {unlocked ? (
        <MedallionIcon id={def.icon} className={iconDims} />
      ) : (
        <Lock className={cn(iconDims, "opacity-60")} />
      )}
    </span>
  );

  if (!unlocked) {
    return <MedallionCriteriaTooltip def={def}>{badge}</MedallionCriteriaTooltip>;
  }

  return badge;
}

export function HudMedallionBar({
  runUnlocked,
  crossRunUnlocked = [],
  recentUnlocked = [],
  equippedId,
  onEquip,
  onAcknowledgeRecent,
}: {
  runUnlocked: string[];
  crossRunUnlocked?: string[];
  recentUnlocked?: string[];
  equippedId?: string | null;
  onEquip?: (id: string | null) => void;
  onAcknowledgeRecent?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const unlockedSet = new Set([...runUnlocked, ...crossRunUnlocked]);
  const recentSet = new Set(recentUnlocked);
  const unlockedDefs = MEDALLIONS.filter((m) => unlockedSet.has(m.id));
  const lockedDefs = MEDALLIONS.filter((m) => !unlockedSet.has(m.id));
  const equipped =
    equippedId && unlockedSet.has(equippedId) ? medallionById(equippedId) : undefined;
  const shown = [...unlockedDefs, ...lockedDefs].slice(0, 3);
  const hasNew = recentUnlocked.some((id) => unlockedSet.has(id));

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <div className="hidden items-center -space-x-1.5 lg:flex">
        {shown.map((m) => {
          const isUnlocked = unlockedSet.has(m.id);
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                sfx("open");
                setOpen(true);
              }}
              className="rounded-full transition-transform hover:z-10 hover:scale-110 focus:z-10 focus:outline-none"
              aria-label={`Inspect ${m.title} medallion`}
            >
              <MedallionBadge
                def={m}
                unlocked={isUnlocked}
                equipped={equipped?.id === m.id}
                newlyUnlocked={recentSet.has(m.id)}
                size="xs"
              />
            </button>
          );
        })}
      </div>
      <Popover
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next && hasNew) onAcknowledgeRecent?.();
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            onClick={() => sfx("open")}
            className="group flex shrink-0 items-center gap-1.5 rounded-md px-1.5 py-1 text-left transition-colors hover:bg-white/5"
            aria-label={`Medallions: ${unlockedDefs.length} of ${MEDALLIONS.length} unlocked`}
            title="Cosmetic Medallions — click to inspect or equip HUD crest"
          >
            <span
              className={cn(
                "hud-medallion grid h-7 w-7 shrink-0 place-items-center",
                equipped
                  ? cn(MEDALLION_TIER_CLASS[equipped.tier], "hud-medallion-equipped")
                  : unlockedDefs.length > 0
                    ? MEDALLION_TIER_CLASS[unlockedDefs[0].tier]
                    : "text-muted-foreground",
                hasNew && "hud-medallion-unlocked-glow",
              )}
            >
              {equipped ? (
                <MedallionIcon id={equipped.icon} className="h-3.5 w-3.5" />
              ) : (
                <Award className="h-3.5 w-3.5" />
              )}
            </span>
            <span className="hidden min-w-0 leading-none xl:block">
              <span className="hud-num block text-xs text-ivory">
                {unlockedDefs.length}/{MEDALLIONS.length}
              </span>
              <span className="hud-label mt-0.5 block whitespace-nowrap text-[0.64rem] text-muted-foreground">
                {equipped ? equipped.title : "Medallions"}
              </span>
            </span>
          </button>
        </PopoverTrigger>
        <PopoverContent
          align="end"
          sideOffset={10}
          className="hud-panel z-50 w-[340px] max-w-[calc(100vw-24px)] rounded-xl border-gold/30 p-3 text-ivory shadow-2xl"
        >
          <div className="flex items-baseline justify-between gap-2 border-b border-[var(--hud-line)] pb-2">
            <div>
              <div className="hud-label text-xs text-gold">HUD Medallions</div>
              <p className="mt-0.5 text-[0.76rem] text-muted-foreground">
                Cosmetic crests unlocked by simulation milestones. Equip one to style your HUD dial.
              </p>
            </div>
            <span className="hud-num shrink-0 text-xs text-gold-soft">
              {unlockedDefs.length}/{MEDALLIONS.length}
            </span>
          </div>

          <ul className="mt-2.5 max-h-[340px] space-y-2 overflow-y-auto pr-0.5">
            {MEDALLIONS.map((m) => {
              const unlocked = unlockedSet.has(m.id);
              const inThisRun = runUnlocked.includes(m.id);
              const isEquipped = equipped?.id === m.id;
              return (
                <li
                  key={m.id}
                  className={cn(
                    "flex items-start gap-2.5 rounded-lg border p-2 transition-colors",
                    isEquipped
                      ? "border-gold/50 bg-gold/10"
                      : unlocked
                        ? "border-white/12 bg-white/[0.03]"
                        : "border-white/5 bg-black/20 opacity-75",
                  )}
                >
                  <MedallionBadge
                    def={m}
                    unlocked={unlocked}
                    equipped={isEquipped}
                    newlyUnlocked={recentSet.has(m.id)}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[0.82rem] font-medium text-ivory">
                        {m.title}
                      </span>
                      {unlocked && onEquip ? (
                        <button
                          type="button"
                          onClick={() => {
                            sfx(isEquipped ? "click" : "rise");
                            onEquip(isEquipped ? null : m.id);
                          }}
                          className={cn(
                            "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 font-mono text-[0.66rem] uppercase tracking-wider transition-colors",
                            isEquipped
                              ? "bg-gold/20 text-gold"
                              : "bg-white/10 text-ivory/80 hover:bg-gold/15 hover:text-gold",
                          )}
                        >
                          {isEquipped && <Check className="h-2.5 w-2.5" />}
                          {isEquipped ? "Equipped" : "Equip"}
                        </button>
                      ) : (
                        <span className="shrink-0 font-mono text-[0.65rem] uppercase tracking-wider text-muted-foreground">
                          {unlocked ? "Earned" : "Locked"}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 text-[0.72rem] text-gold-soft/90">
                      {m.cosmeticLabel}
                      {unlocked ? ` · ${inThisRun ? "This run" : "Career unlock"}` : ""}
                    </div>
                    <p className="mt-0.5 text-[0.74rem] leading-snug text-muted-foreground">
                      {m.milestone}
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        </PopoverContent>
      </Popover>
    </div>
  );
}

export function MedallionShowcase({
  unlockedIds,
  recentIds = [],
  equippedId,
  onEquip,
  compact = false,
}: {
  unlockedIds: string[];
  recentIds?: string[];
  equippedId?: string | null;
  onEquip?: (id: string | null) => void;
  compact?: boolean;
}) {
  const unlockedSet = new Set(unlockedIds);
  const recentSet = new Set(recentIds);
  return (
    <div className={cn("grid gap-2.5", compact ? "grid-cols-1" : "sm:grid-cols-2")}>
      {MEDALLIONS.map((m) => {
        const unlocked = unlockedSet.has(m.id);
        const isEquipped = unlocked && equippedId === m.id;
        return (
          <div
            key={m.id}
            className={cn(
              "flex items-start gap-3 rounded-lg border p-3 transition-colors",
              isEquipped
                ? "border-gold/50 bg-gold/10"
                : unlocked
                  ? "border-white/15 bg-white/[0.03]"
                  : "border-white/8 bg-black/20 opacity-65",
            )}
          >
            <MedallionBadge
              def={m}
              unlocked={unlocked}
              equipped={isEquipped}
              newlyUnlocked={recentSet.has(m.id)}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <div className="truncate font-display text-base leading-tight text-ivory">
                  {m.title}
                </div>
                {unlocked && onEquip ? (
                  <button
                    type="button"
                    onClick={() => {
                      sfx(isEquipped ? "click" : "rise");
                      onEquip(isEquipped ? null : m.id);
                    }}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded px-2 py-0.5 font-mono text-[0.68rem] uppercase tracking-wider transition-colors",
                      isEquipped
                        ? "bg-gold/20 text-gold"
                        : "bg-white/10 text-ivory/80 hover:bg-gold/15 hover:text-gold",
                    )}
                  >
                    {isEquipped && <Check className="h-3 w-3" />}
                    {isEquipped ? "Equipped" : "Equip"}
                  </button>
                ) : (
                  <span className="shrink-0 font-mono text-[0.68rem] uppercase tracking-wider text-muted-foreground">
                    {unlocked ? m.subtitle : "Locked"}
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-[0.76rem] text-gold-soft/85">{m.cosmeticLabel}</div>
              <p className="mt-0.5 text-[0.78rem] leading-snug text-muted-foreground">
                {m.milestone}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
