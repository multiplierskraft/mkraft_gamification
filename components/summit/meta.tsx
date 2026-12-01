import {
  AlertTriangle,
  Brain,
  Compass,
  Crown,
  Handshake,
  Radio,
  Swords,
  Users,
  type LucideIcon,
} from "lucide-react";
import { metricIcon } from "@/components/summit/icons";
import { createContext, useContext, type ButtonHTMLAttributes, type ReactNode } from "react";

import { sfx, type Sfx } from "@/components/summit/sound";
import type { CardKind, CharacterDef, CharId, MetricKey, Metrics } from "@/engine/summit/types";
import type { World } from "@/engine/summit/world";
import { EXPEDITION } from "@/engine/summit/worlds/expedition";
import { cn } from "@/lib/utils";

/** The active world pack — every HUD component reads its vocabulary, cast and metrics from here. */
export const WorldContext = createContext<World>(EXPEDITION);
export const useWorld = () => useContext(WorldContext);

export function useCharacter(id: CharId): CharacterDef | undefined {
  return useWorld().characters.find((c) => c.id === id);
}

export const METRIC_KEYS: MetricKey[] = ["trust", "momentum", "delivery", "self"];

export const KIND_UI: Record<
  CardKind,
  { label: string; icon: LucideIcon; color: string; art: string }
> = {
  people: {
    label: "People",
    icon: Users,
    color: "var(--kind-people)",
    art: "radial-gradient(120% 90% at 50% 10%, oklch(0.55 0.15 20 / 0.9), oklch(0.2 0.05 20) 70%)",
  },
  strategy: {
    label: "Strategy",
    icon: Compass,
    color: "var(--kind-strategy)",
    art: "radial-gradient(120% 90% at 50% 10%, oklch(0.55 0.13 245 / 0.9), oklch(0.18 0.05 250) 70%)",
  },
  execution: {
    label: "Execution",
    icon: Swords,
    color: "var(--kind-execution)",
    art: "radial-gradient(120% 90% at 50% 10%, oklch(0.55 0.12 160 / 0.9), oklch(0.18 0.05 165) 70%)",
  },
  stakeholder: {
    label: "Stakeholder",
    icon: Crown,
    color: "var(--kind-stakeholder)",
    art: "radial-gradient(120% 90% at 50% 10%, oklch(0.52 0.13 300 / 0.9), oklch(0.18 0.05 300) 70%)",
  },
  self: {
    label: "Self",
    icon: Brain,
    color: "var(--kind-self)",
    art: "radial-gradient(120% 90% at 50% 10%, oklch(0.58 0.1 200 / 0.9), oklch(0.18 0.04 210) 70%)",
  },
  risk: {
    label: "Risk",
    icon: AlertTriangle,
    color: "var(--kind-risk)",
    art: "radial-gradient(120% 90% at 50% 10%, oklch(0.6 0.13 70 / 0.9), oklch(0.2 0.05 60) 70%)",
  },
};

export const FROM_UI: Record<string, { name: string; icon: LucideIcon }> = {
  vp: { name: "VP, Revenue & HR", icon: Crown },
  coach: { name: "Learning Coach", icon: Handshake },
  system: { name: "Aurevia", icon: Compass },
};

export function fromName(world: World, from: string) {
  if (from === "system") return world.systemSender;
  return world.characters.find((c) => c.id === from)?.name ?? FROM_UI[from]?.name ?? from;
}

export function fromIcon(world: World, from: string): LucideIcon {
  if (from === "system" && world.id !== "workplace") return Radio;
  return FROM_UI[from]?.icon ?? Compass;
}

export function HudButton({
  sound = "click",
  className,
  onClick,
  onMouseEnter,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { sound?: Sfx | null }) {
  return (
    <button
      {...rest}
      className={cn("cursor-pointer disabled:cursor-not-allowed", className)}
      onMouseEnter={(e) => {
        if (!rest.disabled) sfx("hover");
        onMouseEnter?.(e);
      }}
      onClick={(e) => {
        if (rest.disabled) {
          sfx("deny");
          return;
        }
        if (sound) sfx(sound);
        onClick?.(e);
      }}
    >
      {children}
    </button>
  );
}

/** Direction and rough size of an effect, without the exact number. */
export function impactArrows(v: number) {
  return v > 0 ? (v >= 4 ? "▲▲" : "▲") : v <= -4 ? "▼▼" : "▼";
}

export function DeltaChips({
  effects,
  size = "sm",
  labeled,
}: {
  effects?: Partial<Metrics>;
  size?: "sm" | "xs";
  /** Name each vital ("Trust −3") instead of relying on its icon. */
  labeled?: boolean;
}) {
  const world = useWorld();
  if (!effects) return null;
  const entries = METRIC_KEYS.filter((k) => effects[k]);
  if (!entries.length) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {entries.map((k) => {
        const v = effects[k]!;
        const ui = world.metrics[k];
        const Icon = metricIcon(ui.icon);
        return (
          <span
            key={k}
            className={cn(
              "hud-num inline-flex items-center gap-1 rounded border px-1.5 py-0.5",
              size === "xs" ? "text-[0.72rem]" : "text-[0.8rem]",
              v > 0 ? "border-rise/40 bg-rise/10 text-rise" : "border-fall/40 bg-fall/10 text-fall",
            )}
            title={ui.label}
          >
            <Icon className="h-3 w-3" style={{ color: ui.color }} />
            {labeled && <span className="font-sans">{ui.short}</span>}
            {v > 0 ? "+" : "−"}
            {Math.abs(v)}
          </span>
        );
      })}
    </span>
  );
}

export function Portrait({
  id,
  size = 44,
  ring,
  className,
}: {
  id: CharId;
  size?: number;
  ring?: number;
  className?: string;
}) {
  const m = useCharacter(id);
  const r = size / 2 + 3;
  const c = 2 * Math.PI * r;
  return (
    <span
      className={cn("relative inline-grid shrink-0 place-items-center", className)}
      style={{ width: size + 8, height: size + 8 }}
    >
      {ring !== undefined && (
        <svg className="absolute inset-0 -rotate-90" viewBox={`0 0 ${size + 8} ${size + 8}`}>
          <circle
            cx={(size + 8) / 2}
            cy={(size + 8) / 2}
            r={r}
            fill="none"
            stroke="oklch(1 0 0 / 0.1)"
            strokeWidth="2"
          />
          <circle
            cx={(size + 8) / 2}
            cy={(size + 8) / 2}
            r={r}
            fill="none"
            stroke={ring >= 60 ? "var(--gold)" : ring >= 40 ? "#e0a84a" : "var(--danger)"}
            strokeWidth="2"
            strokeDasharray={c}
            strokeDashoffset={c * (1 - ring / 100)}
            strokeLinecap="round"
            style={{ transition: "stroke-dashoffset 0.8s ease" }}
          />
        </svg>
      )}
      <Avatar c={m} size={size} />
    </span>
  );
}

export function Pips({
  value,
  color,
  count = 10,
  animate,
}: {
  value: number;
  color: string;
  count?: number;
  /** Fill the pips one by one when first shown. */
  animate?: boolean;
}) {
  const filled = Math.round((value / 100) * count);
  return (
    <span className="flex gap-[2px]">
      {Array.from({ length: count }).map((_, i) => (
        <span
          key={i}
          className="h-1.5 w-2 rounded-[1px] transition-colors duration-500"
          style={{
            background: i < filled ? color : "oklch(1 0 0 / 0.1)",
            animation:
              animate && i < filled ? `pip-in 0.35s ease-out ${120 + i * 45}ms both` : undefined,
          }}
        />
      ))}
    </span>
  );
}

export function Ornament({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[var(--hud-line-strong)]" />
      <span className="hud-label text-[0.8rem] text-gold-soft">{children}</span>
      <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[var(--hud-line-strong)]" />
    </div>
  );
}

/** Photo when a world has portraits; otherwise a monogram medallion in the character's colour. */
export function Avatar({
  c,
  size,
  className,
}: {
  c: CharacterDef | undefined;
  size: number;
  className?: string;
}) {
  if (!c)
    return (
      <span
        className={cn("rounded-full bg-white/10", className)}
        style={{ width: size, height: size }}
      />
    );
  if (c.avatar)
    return (
      <img
        src={c.avatar}
        alt={c.name}
        width={size}
        height={size}
        className={cn("rounded-full object-cover object-top", className)}
        style={{ width: size, height: size, boxShadow: "inset 0 0 0 1px oklch(1 0 0 / 0.1)" }}
      />
    );
  return (
    <span
      role="img"
      aria-label={c.name}
      className={cn("grid place-items-center rounded-full font-display text-ivory", className)}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.38,
        background: `radial-gradient(circle at 35% 30%, color-mix(in oklab, ${c.color} 75%, white 10%), color-mix(in oklab, ${c.color} 35%, #0b0d12) 75%)`,
        boxShadow: `inset 0 0 0 1px oklch(1 0 0 / 0.18), 0 0 18px -6px ${c.color}`,
        letterSpacing: "0.04em",
      }}
    >
      {c.initials}
    </span>
  );
}
