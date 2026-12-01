import {
  ArrowLeft,
  BookOpen,
  Check,
  Home,
  Menu,
  RotateCcw,
  Volume2,
  VolumeX,
  Wind,
  X,
} from "lucide-react";
import { useState } from "react";

import { useSoundSettings } from "@/components/summit/useGame";
import { canGoBack, chapterOf } from "@/engine/summit/engine";
import type { GameState } from "@/engine/summit/types";
import { cn } from "@/lib/utils";

import { HudButton, useWorld } from "./meta";

export function GlobalNav({
  s,
  onHome,
  onRestart,
  onBriefing,
  onBack,
}: {
  s: GameState;
  onHome: () => void;
  onBack?: () => void;
  onRestart?: () => void;
  onBriefing?: () => void;
}) {
  const snd = useSoundSettings();
  const world = useWorld();
  const [confirmExit, setConfirmExit] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmRestart, setConfirmRestart] = useState(false);

  const isTitle = s.phase === "title";
  const ch = s.chapter ? chapterOf(s) : null;

  const phaseLabel: Record<string, string> = {
    briefing: "Mission Briefing",
    setup: "Crew & Leader Setup",
    baseline: "Leadership Baseline",
    chapter_intro: ch ? `${ch.day.split(" · ")[0]} · Overview` : "Next Chapter",
    plan: ch ? `${ch.day.split(" · ")[0]} · Action Plan` : "Daily Plan",
    play: ch ? `${ch.day.split(" · ")[0]} · In Session` : "In Session",
    crisis: world.crisisRoomName,
    camp_reached: `${world.milestoneWord} Reached`,
    climax: "Climax Decision",
    journal: "Executive Journal",
    debrief: "Mission Debrief",
  };

  const currentLabel = phaseLabel[s.phase] ?? s.phase;

  return (
    <>
      <header
        role="navigation"
        aria-label="Global Mission Navigation"
        className="fixed inset-x-0 top-0 z-[60] flex h-14 items-center justify-between border-b border-white/10 bg-background/85 px-3 backdrop-blur-md sm:px-6 animate-fade-in"
      >
        {/* Left: Home / Base Camp & Mission breadcrumbs */}
        <div className="flex items-center gap-2 sm:gap-3">
          {onBack && canGoBack(s) && (
            <button
              type="button"
              onClick={onBack}
              className="flex items-center gap-1.5 rounded-lg border border-gold/40 bg-gold/10 px-2.5 py-1.5 text-xs font-medium text-gold transition-all hover:bg-gold/20"
              aria-label="Back to the previous step"
              title="Back to the previous step"
            >
              <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
              <span className="font-mono text-[0.72rem] uppercase tracking-wider">Back</span>
            </button>
          )}
          {!isTitle ? (
            <button
              type="button"
              onClick={() => setConfirmExit(true)}
              className="flex items-center gap-2 rounded-lg border border-white/10 bg-surface/70 px-2.5 py-1.5 text-xs font-medium text-ivory/90 transition-all hover:border-gold/40 hover:bg-gold/10 hover:text-gold"
              aria-label="Return to Base Camp (Home)"
              title="Return to Base Camp / Home"
            >
              <Home className="h-3.5 w-3.5 text-gold shrink-0" />
              <span className="hidden font-mono text-[0.72rem] uppercase tracking-wider sm:inline">
                Base Camp
              </span>
            </button>
          ) : (
            <div className="flex items-center gap-2 font-display text-sm tracking-wide text-ivory">
              <span className="hud-label text-gold text-xs">MultipliersKraft</span>
              <span className="hidden text-muted-foreground sm:inline">· The Summit Window</span>
            </div>
          )}

          {!isTitle && (
            <>
              <span className="h-4 w-px bg-white/15" />
              <div className="flex items-center gap-1.5 text-xs">
                <span className="hud-label hidden text-gold-soft lg:inline">{world.title}</span>
                <span className="hidden text-muted-foreground lg:inline">›</span>
                <span className="rounded-full border border-gold/30 bg-gold/10 px-2.5 py-0.5 font-mono text-[0.72rem] text-gold">
                  {currentLabel}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Right: Audio Controls & Options Menu */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Ambient Background Music Toggle */}
          <button
            type="button"
            onClick={snd.toggleAmbient}
            className={cn(
              "flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-mono transition-all",
              snd.ambient
                ? "border-gold/40 bg-gold/10 text-gold shadow-[0_0_10px_-2px_var(--gold)]"
                : "border-white/10 bg-surface/60 text-muted-foreground hover:border-white/20 hover:text-ivory",
            )}
            title={
              snd.ambient
                ? "Mission soundscape: ON (Click to pause)"
                : "Mission soundscape: OFF (Click to play)"
            }
            aria-label={snd.ambient ? "Pause ambient audio" : "Play ambient audio"}
          >
            <Wind className={cn("h-3.5 w-3.5 shrink-0", snd.ambient && "animate-pulse")} />
            <span className="hidden text-[0.72rem] uppercase md:inline">
              {snd.ambient ? "Ambient On" : "Ambient Off"}
            </span>
          </button>

          {/* Sound FX Toggle */}
          <button
            type="button"
            onClick={snd.toggleMute}
            className={cn(
              "flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-mono transition-all",
              snd.muted
                ? "border-fall/40 bg-fall/10 text-fall"
                : "border-white/10 bg-surface/60 text-muted-foreground hover:border-white/20 hover:text-ivory",
            )}
            title={
              snd.muted ? "Sound FX: MUTED (Click to unmute)" : "Sound FX: ACTIVE (Click to mute)"
            }
            aria-label={snd.muted ? "Unmute sound effects" : "Mute sound effects"}
          >
            {snd.muted ? (
              <VolumeX className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <Volume2 className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="hidden text-[0.72rem] uppercase md:inline">
              {snd.muted ? "SFX Muted" : "SFX On"}
            </span>
          </button>

          {!isTitle && (
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 bg-surface/60 text-muted-foreground transition-colors hover:border-gold/40 hover:text-ivory"
              title="Mission Options & Navigation"
              aria-label="Mission Options"
            >
              <Menu className="h-4 w-4" />
            </button>
          )}
        </div>
      </header>

      {/* Confirmation Modal to Exit to Base Camp */}
      {confirmExit && (
        <div
          className="fixed inset-0 z-[70] grid place-items-center bg-black/75 p-4 backdrop-blur-sm animate-fade-in"
          onClick={() => setConfirmExit(false)}
        >
          <div
            className="hud-panel w-full max-w-md rounded-2xl p-6 shadow-2xl border border-white/15"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Exit to Base Camp"
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2">
                <Home className="h-4 w-4 text-gold" />
                <h3 className="font-display text-lg text-ivory">Return to Base Camp?</h3>
              </div>
              <button
                type="button"
                onClick={() => setConfirmExit(false)}
                className="text-muted-foreground hover:text-ivory"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-ivory/80">
              Your mission progress is saved automatically. You can safely return to Base Camp now
              and resume your climb whenever you're ready.
            </p>

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setConfirmExit(false)}
                className="rounded-lg border border-white/15 bg-surface/60 px-4 py-2 text-xs font-semibold text-ivory hover:bg-white/10"
              >
                Keep Playing
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmExit(false);
                  onHome();
                }}
                className="flex items-center justify-center gap-2 rounded-lg border border-gold bg-gold/90 px-4 py-2 text-xs font-semibold text-background hover:bg-gold"
              >
                <Check className="h-3.5 w-3.5" />
                Save & Go to Base Camp
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Options & Help Modal */}
      {menuOpen && (
        <div
          className="fixed inset-0 z-[70] grid place-items-center bg-black/75 p-4 backdrop-blur-sm animate-fade-in"
          onClick={() => setMenuOpen(false)}
        >
          <div
            className="hud-panel w-full max-w-md rounded-2xl p-6 shadow-2xl border border-white/15"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Mission Options"
          >
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div>
                <span className="hud-label text-gold text-xs">{world.title}</span>
                <h3 className="font-display text-lg text-ivory">Navigation & Settings</h3>
              </div>
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="text-muted-foreground hover:text-ivory"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              <HudButton
                onClick={() => {
                  setMenuOpen(false);
                  setConfirmExit(true);
                }}
                className="flex w-full items-center gap-3 rounded-lg border border-white/10 px-4 py-2.5 text-left text-ivory/90 hover:border-gold/40 hover:bg-gold/10 hover:text-ivory"
              >
                <Home className="h-4 w-4 text-gold" />
                <span className="hud-label text-xs">Save & Return to Base Camp</span>
              </HudButton>

              {onBriefing && (
                <HudButton
                  onClick={() => {
                    setMenuOpen(false);
                    onBriefing();
                  }}
                  className="flex w-full items-center gap-3 rounded-lg border border-white/10 px-4 py-2.5 text-left text-ivory/90 hover:border-gold/40 hover:bg-gold/10 hover:text-ivory"
                >
                  <BookOpen className="h-4 w-4 text-gold" />
                  <span className="hud-label text-xs">Replay Mission Briefing</span>
                </HudButton>
              )}

              <HudButton
                onClick={snd.toggleAmbient}
                className="flex w-full items-center justify-between rounded-lg border border-white/10 px-4 py-2.5 text-left text-ivory/90 hover:border-gold/40 hover:bg-gold/10 hover:text-ivory"
              >
                <div className="flex items-center gap-3">
                  <Wind className="h-4 w-4 text-gold" />
                  <span className="hud-label text-xs">Ambient Background Sound</span>
                </div>
                <span className="font-mono text-xs text-gold">
                  {snd.ambient ? "ENABLED" : "PAUSED"}
                </span>
              </HudButton>

              <HudButton
                onClick={snd.toggleMute}
                className="flex w-full items-center justify-between rounded-lg border border-white/10 px-4 py-2.5 text-left text-ivory/90 hover:border-gold/40 hover:bg-gold/10 hover:text-ivory"
              >
                <div className="flex items-center gap-3">
                  {snd.muted ? (
                    <VolumeX className="h-4 w-4 text-fall" />
                  ) : (
                    <Volume2 className="h-4 w-4 text-gold" />
                  )}
                  <span className="hud-label text-xs">Sound Effects</span>
                </div>
                <span className="font-mono text-xs text-gold">
                  {snd.muted ? "MUTED" : "ACTIVE"}
                </span>
              </HudButton>

              {onRestart && (
                <HudButton
                  onClick={() => {
                    if (confirmRestart) {
                      setMenuOpen(false);
                      onRestart();
                    } else {
                      setConfirmRestart(true);
                    }
                  }}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg border px-4 py-2.5 text-left transition-colors",
                    confirmRestart
                      ? "border-fall/60 bg-fall/15 text-fall"
                      : "border-white/10 text-ivory/90 hover:border-fall/40 hover:bg-fall/5",
                  )}
                >
                  <RotateCcw className="h-4 w-4 text-fall" />
                  <span className="hud-label text-xs">
                    {confirmRestart ? "Confirm: Restart Climb from Day 1" : "Restart Mission"}
                  </span>
                </HudButton>
              )}
            </div>

            <div className="mt-5 rounded-lg border border-white/10 bg-surface/40 p-3 text-xs leading-relaxed text-muted-foreground">
              You can return to Base Camp at any point. Your decisions, crew bonds, and altitude are
              persisted in real-time.
            </div>
          </div>
        </div>
      )}
    </>
  );
}
