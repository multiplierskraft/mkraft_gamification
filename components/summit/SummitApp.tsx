import { clearSave } from "@/components/summit/storage";
import { BookOpen, Home, Play, RotateCcw, Volume2, VolumeX, Wind } from "lucide-react";
import { lazy, Suspense, useRef, useState } from "react";

import { CardHand } from "@/components/summit/CardHand";
import { CampReached, ChapterIntro, TitleScreen } from "@/components/summit/Cinematics";
import {
  ConsequenceBanner,
  FirstTimeGuide,
  OutlookStrip,
  RoundReport,
} from "@/components/summit/Guidance";
import { Debrief } from "@/components/summit/Debrief";
import { GameHUD } from "@/components/summit/GameHUD";
import { GlobalNav } from "@/components/summit/GlobalNav";
import { PointsBurst } from "@/components/summit/PointsBurst";
import { HudButton, Ornament, useWorld, WorldContext } from "@/components/summit/meta";
import { CrisisRoom } from "@/components/summit/CrisisRoom";
import { WorldScene } from "@/components/summit/WorldScene";
import { EventModal, ToastStack, type PanelId } from "@/components/summit/Overlays";
import { JournalScreen } from "@/components/summit/JournalScreen";
import { cardReactions, previewOf } from "@/components/summit/Hints";
import { BaselineScreen } from "@/components/summit/Baseline";
import { ClimaxScreen } from "@/components/summit/Climax";
import { PeerCheck } from "@/components/summit/Crew";
import { PlanScreen, PlanStrip } from "@/components/summit/Plan";
import { MissionBriefing } from "@/components/summit/MissionBriefing";
import { needsDetails, PlayerDetails } from "@/components/summit/PlayerDetails";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidePanel } from "@/components/summit/Panels";
import { ProfileScreen } from "@/components/summit/ProfileScreen";
import { SetupScreen } from "@/components/summit/SetupScreen";
import { CharacterDossier, TeamRail } from "@/components/summit/TeamRail";
import { useGame, useSoundSettings } from "@/components/summit/useGame";
import {
  chapterOf,
  legProgress,
  pressure,
  W,
  weatherOf,
} from "@/engine/summit/engine";
import type { Card, CharId, GameState, WorldId } from "@/engine/summit/types";
import { cn } from "@/lib/utils";

/**
 * A mission game on the shared card engine (engine/summit), for one world: The Summit Window
 * (`expedition`, /summit) or Orbital Horizon (`space`, /orbit). Moved from the original Aarohan
 * app's home route (src/routes/index.tsx), where the worlds were offered side by side. Same screens
 * and rules; here each world is its own game with its own page and save.
 */
export default function SummitApp({ world = "expedition" }: { world?: WorldId }) {
  const {
    state: s,
    dispatch,
    saved,
    resume,
    paused,
    unlockedMedallions,
    recentMedallions,
    clearRecentMedallions,
  } = useGame(world);
  const [panel, setPanel] = useState<PanelId | null>(null);
  const [briefing, setBriefing] = useState(false);
  const [profile, setProfile] = useState(false);
  /**
   * The player's details (name, email, organisation): asked first thing on a first visit
   * ("intro", then the title screen), and before a mission if they're still missing.
   */
  // (This app renders in the browser only, so localStorage can be read here.)
  const [asking, setAsking] = useState<{ crew: boolean } | "intro" | null>(() => (needsDetails() ? "intro" : null));

  const startNow = (crewMode: boolean) => {
    clearSave(world);
    dispatch({ type: "NEW_GAME", world, crewMode });
  };
  const newGame = (crewMode = false) => {
    if (needsDetails()) setAsking({ crew: crewMode });
    else startNow(crewMode);
  };
  const home = () => dispatch({ type: "LOAD", state: { ...s, phase: "title" } });

  let screen: React.ReactNode;
  switch (s.phase) {
    case "title":
      screen = (
        <TitleScreen
          world={world}
          saved={saved}
          onNew={(_, crew) => newGame(crew)}
          onResume={resume}
          onProfile={() => setProfile(true)}
        />
      );
      break;
    case "briefing":
      screen = (
        <MissionBriefing
          onDone={() => dispatch({ type: "BRIEFING_DONE" })}
          doneLabel={
            s.crewMode
              ? "Seat your crew"
              : W(s).leaderOptions?.length
                ? "Choose who you are"
                : "One last thing"
          }
        />
      );
      break;
    case "setup":
      screen = (
        <SetupScreen
          crewMode={s.crewMode}
          onDone={({ leader, crew }) => dispatch({ type: "SETUP_DONE", leader, crew })}
        />
      );
      break;
    case "baseline":
      screen = <BaselineScreen onDone={(ratings) => dispatch({ type: "SET_BASELINE", ratings })} />;
      break;
    case "climax":
      screen = (
        <ClimaxScreen
          s={s}
          onCall={(optionId) => dispatch({ type: "CLIMAX_CALL", optionId })}
          onDone={() => dispatch({ type: "CLIMAX_DONE" })}
        />
      );
      break;
    case "journal":
      screen =
        s.crew && !s.peer?.[s.chapter] ? (
          <PeerCheck
            key={s.chapter}
            s={s}
            onSave={(ratings) => dispatch({ type: "SAVE_PEER", ratings })}
          />
        ) : (
          <JournalScreen
            s={s}
            onSave={(e) => dispatch({ type: "SAVE_JOURNAL", ...e })}
            onDone={() => dispatch({ type: "JOURNAL_DONE" })}
          />
        );
      break;
    case "chapter_intro":
      screen = <ChapterIntro s={s} onBegin={() => dispatch({ type: "BEGIN_CHAPTER" })} />;
      break;
    case "plan":
      screen = (
        <PlanScreen
          key={s.chapter}
          s={s}
          onLock={(assign, worry) => dispatch({ type: "SET_PLAN", assign, worry })}
          onHint={() => dispatch({ type: "USE_HINT" })}
        />
      );
      break;
    case "camp_reached":
      screen = <CampReached s={s} onContinue={() => dispatch({ type: "CONTINUE_FROM_CAMP" })} />;
      break;
    case "debrief":
      screen = (
        <Debrief
          s={s}
          onProfile={() => setProfile(true)}
          onReplay={() => newGame(Boolean(s.crewMode))}
          onHome={() => {
            clearSave(world);
            window.location.reload();
          }}
        />
      );
      break;
    default:
      screen = (
        <Expedition
          s={s}
          dispatch={dispatch}
          unlockedMedallions={unlockedMedallions}
          recentMedallions={recentMedallions}
          onAcknowledgeRecentMedallions={clearRecentMedallions}
          onPanel={setPanel}
          onHome={home}
          onRestart={() => newGame()}
        />
      );
  }

  return (
    <TooltipProvider delayDuration={200}>
    <main
      className="relative min-h-screen bg-background text-foreground"
      data-world={s.phase === "title" ? undefined : s.world}
    >
      {s.phase !== "play" && (
        <WorldContext.Provider value={W(s)}>
          <GlobalNav
            s={s}
            onHome={home}
            onRestart={() => newGame(Boolean(s.crewMode))}
            onBack={() => dispatch({ type: "BACK" })}
            onBriefing={s.phase === "briefing" ? undefined : () => setBriefing(true)}
          />
        </WorldContext.Provider>
      )}
      <WorldContext.Provider value={W(s)}>{screen}</WorldContext.Provider>
      {profile && <ProfileScreen onClose={() => setProfile(false)} />}
      {paused && <PausedByFacilitator by={paused} />}
      {asking && (
        <WorldContext.Provider value={W(s)}>
          <PlayerDetails
            first={asking === "intro"}
            onCancel={() => setAsking(null)}
            onDone={() => {
              setAsking(null);
              if (asking !== "intro") startNow(asking.crew);
            }}
          />
        </WorldContext.Provider>
      )}
      {briefing && (
        <WorldContext.Provider value={W(s)}>
          <div className="fixed inset-0 z-[65]">
            <MissionBriefing onDone={() => setBriefing(false)} doneLabel="Back to the mission" />
          </div>
        </WorldContext.Provider>
      )}
      {panel && (
        <WorldContext.Provider value={W(s)}>
          <SidePanel
            id={panel}
            s={s.phase === "title" ? null : s}
            unlockedMedallions={unlockedMedallions}
            recentMedallions={recentMedallions}
            onEquipMedallion={(id) => dispatch({ type: "EQUIP_MEDALLION", id })}
            onClose={() => setPanel(null)}
            onRead={(id) => dispatch({ type: "READ_INBOX", id })}
          />
        </WorldContext.Provider>
      )}
    </main>
    </TooltipProvider>
  );
}

/** A facilitator paused play (admin Live tab): nothing can be clicked until they resume. */
function PausedByFacilitator({ by }: { by: "all" | "org" | "you" }) {
  return (
    <div
      className="fixed inset-0 z-[90] grid place-items-center bg-black/80 p-4 backdrop-blur-sm animate-fade-in"
      role="alertdialog"
      aria-modal="true"
      aria-label="Paused by your facilitator"
    >
      <div className="hud-panel w-full max-w-md rounded-2xl p-6 text-center">
        <Ornament>Paused</Ornament>
        <h2 className="mt-4 font-display text-3xl text-ivory">Your facilitator has paused play</h2>
        <p className="mt-2 text-[0.95rem] leading-relaxed text-ivory/75">
          {by === "you"
            ? "They've paused your game for a moment."
            : by === "org"
              ? "They've paused the game for your group."
              : "They've paused the game for everyone."}{" "}
          Nothing is lost and the clock has stopped. You'll carry on from here when they resume.
        </p>
        <div className="mt-5 flex items-center justify-center gap-2 text-[0.85rem] text-muted-foreground">
          <span className="h-2 w-2 animate-pulse rounded-full bg-gold" /> Waiting to resume…
        </div>
      </div>
    </div>
  );
}

// Loaded on demand: the conversation room brings the AI client library with it.
const ConversationRoom = lazy(() =>
  import("@/components/summit/ConversationRoom").then((m) => ({ default: m.ConversationRoom })),
);

type Dispatch = ReturnType<typeof useGame>["dispatch"];

function Expedition({
  s,
  dispatch,
  unlockedMedallions,
  recentMedallions,
  onAcknowledgeRecentMedallions,
  onPanel,
  onHome,
  onRestart,
}: {
  s: GameState;
  dispatch: Dispatch;
  unlockedMedallions: string[];
  recentMedallions: string[];
  onAcknowledgeRecentMedallions: () => void;
  onPanel: (p: PanelId) => void;
  onHome: () => void;
  onRestart: () => void;
}) {
  const [dossier, setDossier] = useState<CharId | null>(null);
  const [meeting, setMeeting] = useState<CharId | null>(null);
  const [menu, setMenu] = useState(false);
  const [briefing, setBriefing] = useState(false);
  const [preview, setPreview] = useState<Card | null>(null);
  const [details, setDetails] = useState(false);
  const turns = useRef(0);
  const ch = chapterOf(s);
  const weather = weatherOf(s);
  const p = pressure(s);

  const startMeeting = (id: CharId) => {
    dispatch({ type: "START_MEETING", char: id });
    turns.current = 0;
    setDossier(null);
    setMeeting(id);
  };

  const endMeeting = () => {
    if (meeting) dispatch({ type: "END_MEETING", char: meeting, turns: turns.current });
    setMeeting(null);
  };

  if (meeting) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-background" />}>
        <ConversationRoom
          s={s}
          id={meeting}
          onEnd={endMeeting}
          onHome={onHome}
          onTurn={(tags, move, talkTurnId) => {
            turns.current += 1;
            dispatch({
              type: "MEETING_TURN",
              char: meeting,
              tags: tags.map((t) => ({ category: t.category, label: t.label })),
              approach: move
                ? { id: move.id, title: move.label, effects: move.effects }
                : undefined,
              talkTurnId,
            });
          }}
        />
      </Suspense>
    );
  }

  const blocked = Boolean(s.activeEvent) || s.phase !== "play";

  return (
    <div className="relative min-h-screen overflow-x-hidden lg:h-screen lg:overflow-hidden">
      {/* World */}
      <WorldScene
        level={s.camp}
        progress={legProgress(s)}
        pressure={weather}
        className="!fixed inset-0 h-full w-full"
      />
      <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_50%_45%,transparent_35%,oklch(0.12_0.01_255/0.75)_85%)]" />
      <div className="pointer-events-none fixed inset-x-0 bottom-0 h-[55%] bg-gradient-to-t from-background via-background/70 to-transparent" />
      <div className="frost-edge pointer-events-none fixed inset-0" />
      {p > 70 && (
        <div className="danger-edge animate-crit-edge pointer-events-none fixed inset-0" />
      )}

      {/* Pass clicks through to the 3D scene; the panels below opt back in. */}
      <div className="pointer-events-none relative z-10 flex min-h-screen flex-col lg:h-screen">
        <GameHUD
          s={s}
          onMenu={() => setMenu(true)}
          onInfo={() => onPanel("objectives")}
          onHome={onHome}
          unlockedMedallions={unlockedMedallions}
          recentMedallions={recentMedallions}
          onEquipMedallion={(id) => dispatch({ type: "EQUIP_MEDALLION", id })}
          onAcknowledgeRecentMedallions={onAcknowledgeRecentMedallions}
          preview={previewOf(preview)}
        />

        {/* Goal and where it's heading — the only always-on guidance */}
        <div className="pointer-events-none mx-auto mt-10 max-w-xl px-4 text-center">
          <OutlookStrip s={s} />
        </div>

        <div className="flex flex-col gap-3 px-3 py-3 lg:contents">
          <div className="pointer-events-auto lg:absolute lg:left-3 lg:top-[132px] lg:z-20">
            <PlanStrip s={s} />
            {!s.report && (
              <div className="max-lg:fixed max-lg:left-3 max-lg:top-24 max-lg:z-40">
                <ToastStack s={s} onDismiss={(id) => dispatch({ type: "DISMISS_TOAST", id })} />
              </div>
            )}
          </div>
          <div className="pointer-events-auto lg:absolute lg:right-3 lg:top-[132px] lg:z-20">
            <TeamRail
              s={s}
              onOpen={setDossier}
              preview={preview ? cardReactions(s, preview) : undefined}
            />
          </div>
        </div>

        {/* Hand + dock */}
        <div className="relative z-20 mt-auto flex flex-col items-center gap-2 pb-3">
          {s.phase === "play" && (
            <CardHand
              s={s}
              blocked={blocked}
              onPlay={(id) => {
                setDetails(false);
                dispatch({ type: "DISMISS_REPORT" });
                dispatch({ type: "PLAY_CARD", id });
              }}
              onPreview={setPreview}
              onHint={() => dispatch({ type: "USE_HINT" })}
            />
          )}
        </div>
      </div>

      {/* War room */}
      {s.phase === "crisis" && !s.report && (
        <CrisisRoom
          key={ch.index}
          s={s}
          onResolve={(crisisId, optionId) =>
            dispatch({ type: "RESOLVE_CRISIS", crisisId, optionId })
          }
          onExit={() => dispatch({ type: "LEAVE_WAR_ROOM" })}
        />
      )}

      {!s.report && (
        <EventModal s={s} onChoose={(choiceId) => dispatch({ type: "CHOOSE_EVENT", choiceId })} />
      )}
      <PointsBurst s={s} />
      {s.report && !details && (
        <ConsequenceBanner
          s={s}
          onDetails={() => setDetails(true)}
          onDone={() => dispatch({ type: "DISMISS_REPORT" })}
        />
      )}
      {details && (
        <RoundReport
          s={s}
          onContinue={() => {
            setDetails(false);
            dispatch({ type: "DISMISS_REPORT" });
          }}
        />
      )}
      {s.phase === "play" && <FirstTimeGuide />}

      {dossier && (
        <CharacterDossier
          s={s}
          id={dossier}
          onClose={() => setDossier(null)}
          onMeet={() => startMeeting(dossier)}
        />
      )}

      {menu && (
        <PauseMenu
          onClose={() => setMenu(false)}
          onHome={onHome}
          onRestart={onRestart}
          onBriefing={() => {
            setMenu(false);
            setBriefing(true);
          }}
        />
      )}
      {briefing && (
        <MissionBriefing onDone={() => setBriefing(false)} doneLabel="Back to the mission" />
      )}
    </div>
  );
}

function PauseMenu({
  onClose,
  onHome,
  onRestart,
  onBriefing,
}: {
  onClose: () => void;
  onHome: () => void;
  onRestart: () => void;
  onBriefing: () => void;
}) {
  const snd = useSoundSettings();
  const w = useWorld();
  const [confirm, setConfirm] = useState(false);
  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="hud-panel w-full max-w-md rounded-2xl p-6"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label="Paused"
      >
        <Ornament>{w.kind} paused</Ornament>
        <div className="mt-5 space-y-2">
          <MenuItem icon={Play} label="Resume" onClick={onClose} />
          <MenuItem icon={BookOpen} label="Replay mission briefing" onClick={onBriefing} />
          <MenuItem
            icon={snd.muted ? VolumeX : Volume2}
            label={snd.muted ? "Sound: off" : "Sound: on"}
            onClick={snd.toggleMute}
          />
          <MenuItem
            icon={Wind}
            label={snd.ambient ? "Soundscape: on" : "Soundscape: off"}
            onClick={snd.toggleAmbient}
          />
          <MenuItem icon={Home} label="Save & return to base camp" onClick={onHome} />
          <MenuItem
            icon={RotateCcw}
            label={confirm ? "Tap again to abandon this mission" : "Restart mission"}
            danger={confirm}
            onClick={() => (confirm ? onRestart() : setConfirm(true))}
          />
        </div>
        <div className="mt-5 rounded-lg border border-white/10 p-3 text-[0.84rem] leading-relaxed text-muted-foreground">
          <div className="eyebrow mb-1 flex items-center gap-1.5">
            <BookOpen className="h-3 w-3" /> How the mission works
          </div>
          Play one decision card per round. Cards cost Time Tokens and minutes; 1:1s cost a token.
          Some choices echo rounds later. After the last round the War Room opens; resolve it to
          reach camp. Objectives pay out at camp. The summit depends on the whole week, not the last
          move.
        </div>
      </div>
    </div>
  );
}

function MenuItem({
  icon: Icon,
  label,
  onClick,
  danger,
}: {
  icon: typeof Play;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <HudButton
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-3 rounded-lg border px-4 py-2.5 text-left transition-colors",
        danger
          ? "border-fall/50 bg-fall/10 text-fall"
          : "border-white/10 text-ivory/85 hover:border-gold/40 hover:bg-gold/5 hover:text-ivory",
      )}
    >
      <Icon className="h-4 w-4" />
      <span className="hud-label text-xs">{label}</span>
    </HudButton>
  );
}
