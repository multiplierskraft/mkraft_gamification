import { useEffect, useState } from "react";

import { claimSprintGrowth } from "@/components/sprint/storage";
import { clearPendingOrg, forgetPlayer, loadOrg, loadPlayer, orgCodeFromLink, saveOrg } from "@/lib/game/player";
import { levelOf, recordMyceliaRun } from "@/lib/game/profile";
import type { Capability } from "@/lib/game/types";

import { forest, unlockOnGesture, type ThemeId } from "./audio";
import { InLevelContext, RestartLevelContext } from "./back";
import { CAST } from "./cast";
import { DevPanel, devRun, isDevMode, isDevRun, type Carry } from "./dev";
import { withHeart } from "./gloom";
import { PERK_KIND, PerkContext, perkById } from "./perks";
import { GroveWorld, type CastView } from "./GroveWorld";
import { FinalScreen, LevelSelect, NameStep } from "./Hub";
import { badgeStore } from "./ui";
import { postStanding, refreshBoards } from "./leaderboard";
import type { CastId } from "./level1";
import { Level1 } from "./Level1Scene";
import { Level2 } from "./Level2Scene";
import { Level3 } from "./Level3Scene";
import { Level4 } from "./Level4Scene";
import { Level5 } from "./Level5Scene";
import { StorySlides } from "./Story";
import {
  abandonAttempt,
  beginAttempt,
  completeAttempt,
  loadContent,
  loadServerRun,
  onServer,
  serverRuns,
} from "./sync";
import {
  LEVELS,
  applyOutcome,
  clearRun,
  healthOf,
  loadRun,
  newRun,
  saveRun,
  type LevelOutcome,
  type Run,
} from "./run";

type Screen = "loading" | "story" | "name" | "path" | "level" | "final";

/** Saves one finished level to the player's profile. */
function recordLevel(run: Run, o: LevelOutcome) {
  const skills: Partial<
    Record<Capability, { score: number; level: ReturnType<typeof levelOf>; count: number }>
  > = {};
  for (const [k, v] of Object.entries(o.skills))
    if (v !== undefined) skills[k as Capability] = { score: v, level: levelOf(v), count: 1 };
  recordMyceliaRun({
    version: 1,
    id: `${run.id}_L${o.level}`,
    runId: run.id,
    level: o.level,
    name: LEVELS[o.level - 1].name,
    endedAt: Date.now(),
    outcome: o.won ? "won" : "lost",
    relaxed: run.relaxed,
    points: o.points,
    summary: o.summary,
    badges: [
      ...(o.badge ? [o.badge] : []),
      ...(o.level === 5 && run.ending === "bloom" ? ["Heartwood Guardian"] : []),
    ],
    reflection: o.reflection,
    skills,
    safety: o.skills.safety,
    ...(o.level === 5 && run.ending ? { ending: run.ending, health: healthOf(run) } : {}),
  });
}

/** Mycelia: Roots of Trust — five levels in one run, from the grove council to the Heartwood. */
export default function GroveScene() {
  const [run, setRun] = useState<Run | null>(null);
  const [screen, setScreen] = useState<Screen>("loading");
  const [note, setNote] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  // The server keeps runs when it has a database; otherwise this browser does.
  const [serverOk, setServerOk] = useState(false);
  const [saving, setSaving] = useState(false);
  // /grove?dev=true: a level picker to jump between levels on a throwaway run.
  const [devMode] = useState(isDevMode);
  const dev = isDevRun(run);

  // In a level, closing or reloading the tab asks first: the level would be lost.
  useEffect(() => {
    if (screen !== "level" || dev) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [screen, dev]);

  // Sound starts on the first tap or key press; the theme follows the screen.
  useEffect(() => unlockOnGesture(), []);
  const theme: ThemeId =
    screen === "level" && run
      ? (`l${Math.min(5, run.level)}` as ThemeId)
      : screen === "final"
        ? run?.ending === "dark"
          ? "dark"
          : "bloom"
        : "menu";
  useEffect(() => forest().scene(theme), [theme]);
  useEffect(() => () => forest().scene(null), []);

  useEffect(() => {
    let live = true;
    // The player's name (and organisation) come first, before the story or anything else.
    const show = (r: Run | null) => {
      if (!live) return;
      if (r) setRun(r);
      if (!loadPlayer()) return setScreen("name");
      if (!r) return setScreen("story");
      setScreen(r.level > 5 ? "final" : "path");
    };
    void loadServerRun().then((s) => {
      if (!live) return;
      const local = loadRun();
      if (!s.configured) return show(local);
      setServerOk(true);
      // Arrived with a join link and already named: join that organisation now.
      const code = orgCodeFromLink();
      if (code && loadPlayer() && code !== loadOrg()?.code)
        void serverRuns.joinOrg(code).then((r) => {
          clearPendingOrg();
          if (r.status < 300 && r.data?.org) {
            saveOrg(r.data.org);
            setNote(`You've joined ${r.data.org.name}.`);
          } else if (r.status === 404) setNote("That organisation link isn't valid. Ask your facilitator for a new one.");
        });
      // Already in it: nothing to do. Not named yet: the name screen offers the code.
      else if (code && loadPlayer()) clearPendingOrg();
      // The words come first: a run keeps the content version it started with.
      void loadContent(s.run?.contentVersion).then(() => {
        if (s.run) {
          saveRun(s.run);
          return show(s.run);
        }
        // A run started in this browser before the server had a database carries on here.
        show(local && !onServer(local) ? local : null);
      });
    });
    return () => {
      live = false;
    };
  }, []);

  // Back from a Spore Sprint break: +5 Growth, once per run.
  useEffect(() => {
    if (screen !== "path" || !run || run.growthBonus || isDevRun(run)) return;
    const g = claimSprintGrowth();
    if (!g) return;
    const next = { ...run, growthBonus: g };
    saveRun(next);
    setRun(next);
    setNote(`Recharged! Your Spore Sprint break added +${g} Growth.`);
    if (onServer(run)) void serverRuns.sprintBonus(run.id).catch(() => {});
  }, [screen, run]);

  // After the story: a new run, then choose a level.
  const begin = async () => {
    let r = newRun(false);
    if (serverOk) {
      try {
        r = await serverRuns.create(false);
        await loadContent(r.contentVersion);
      } catch (err) {
        console.warn("Grove: couldn't start the run on the server; playing in this browser.", err);
      }
    }
    saveRun(r);
    setRun(r);
    setNote(null);
    setScreen(loadPlayer() ? "path" : "name");
  };

  const setRelaxed = (relaxed: boolean) => {
    if (!run) return;
    const next = { ...run, relaxed };
    if (!isDevRun(next)) saveRun(next);
    setRun(next);
    if (onServer(run)) void serverRuns.setRelaxed(run.id, relaxed).catch(() => {});
  };

  const finish = (next: Run, o: LevelOutcome, note: string | null) => {
    // A dev run lives in this tab only: no save, no profile entry.
    if (!isDevRun(next)) {
      saveRun(next);
      recordLevel(next, o);
    }
    setRun(next);
    setNote(note);
    setScreen(next.level > 5 ? "final" : "path");
  };

  const complete = async (done: LevelOutcome) => {
    if (!run || saving) return;
    const o = withHeart(done);
    if (onServer(run)) {
      // The server replays the level and decides; its run is the one that counts.
      setSaving(true);
      try {
        const res = await completeAttempt(done.reflection, o);
        finish(res.run, { ...res.outcome, reflection: done.reflection }, null);
        refreshBoards();
        return;
      } catch (err) {
        console.warn("Grove: the server couldn't save this level.", err);
        finish(
          applyOutcome(run, o),
          o,
          "This level couldn't be saved to the server, so it's kept on this device only. If you reload, you may need to play it again.",
        );
        return;
      } finally {
        setSaving(false);
      }
    }
    const next = applyOutcome(run, o);
    // The leaderboard moves after every level, not only at the end.
    if (!isDevRun(next)) void postStanding(next);
    finish(next, o, null);
  };

  // A find at the forest's edge: kept for the run, with its energy given at once.
  const collect = (id: string) =>
    setRun((r) => {
      const perk = perkById(id);
      if (!r || !perk || r.perks?.includes(id)) return r;
      const next = {
        ...r,
        perks: [...(r.perks ?? []), id],
        energy: Math.min(100, r.energy + PERK_KIND[perk.kind].energy),
      };
      if (!isDevRun(next)) saveRun(next);
      if (onServer(r)) void serverRuns.perk(r.id, id).catch(() => {});
      return next;
    });
  const perks = { found: run?.perks ?? [], collect };

  /** After a finished run: a new run for the same player. */
  const playAgain = () => {
    badgeStore.clear();
    clearRun();
    setRun(null);
    setNote(null);
    setScreen("story");
  };

  /** Start over: the whole game, from the name screen, as a new player. */
  const restart = () => {
    badgeStore.clear();
    if (onServer(run)) void serverRuns.abandon(run!.id);
    forgetPlayer();
    setRun(null);
    setNote(null);
    setScreen("name");
  };

  /** Dev: start `level` now on a throwaway run (a real level in progress is abandoned). */
  const devJump = (level: number, carry: Carry) => {
    abandonAttempt();
    badgeStore.clear();
    setRun(devRun(level, carry, run?.relaxed ?? false));
    setNote(null);
    setAttempt((a) => a + 1);
    setScreen("level");
  };
  const devPanel = devMode && screen !== "loading" && (
    <DevPanel run={run} inLevel={screen === "level"} onJump={devJump} onExit={() => window.location.reload()} />
  );

  if (screen === "level" && run) {
    const props = { run, onComplete: complete };
    const key = `${run.level}-${attempt}`;
    const level =
      run.level === 1 ? (
        <Level1 key={key} {...props} />
      ) : run.level === 2 ? (
        <Level2 key={key} {...props} />
      ) : run.level === 3 ? (
        <Level3 key={key} {...props} />
      ) : run.level === 4 ? (
        <Level4 key={key} {...props} />
      ) : (
        <Level5 key={key} {...props} />
      );
    // A facilitator reset this level: a new attempt, a fresh level.
    const restartLevel = () => {
      abandonAttempt();
      if (onServer(run)) beginAttempt(run.id, run.level);
      setAttempt((a) => a + 1);
    };
    return (
      <InLevelContext.Provider value>
        <RestartLevelContext.Provider value={restartLevel}>
          <PerkContext.Provider value={perks}>{level}</PerkContext.Provider>
        </RestartLevelContext.Provider>
        {devPanel}
      </InLevelContext.Provider>
    );
  }

  // Between levels the grove rests in the background, lit by how healthy the Heartwood is.
  const lit = run ? Math.min(1, healthOf(run) / 100) * 0.8 : 0;
  const cast = Object.fromEntries(
    CAST.map((c) => [c.id, { glow: run ? 0.08 + run.trust[c.id] * 0.8 : 0.08 } satisfies CastView]),
  ) as Record<CastId, CastView>;
  return (
    <GroveWorld
      opened={run?.level ?? 1}
      cast={cast}
      heart={lit}
      ending={screen === "final" ? (run?.ending === "dark" ? "lost" : "won") : null}
      active={false}
      onHint={() => {}}
      labels={false}
      run={run}
      overlay={
        <>
          {screen === "story" && <StorySlides onDone={begin} doneLabel="Begin your journey" />}
          {screen === "name" && (
            <NameStep
              onDone={() => {
                const p = loadPlayer();
                if (serverOk && p) void serverRuns.rename(p.name, loadOrg()?.code ?? "").catch(() => {});
                clearPendingOrg();
                // First time: the story, then a new run. Changing the name later: back to the path.
                setScreen(run ? (run.level > 5 ? "final" : "path") : "story");
              }}
            />
          )}
          {screen === "path" && run && (
            <LevelSelect
              run={run}
              note={note}
              onStart={() => {
                if (onServer(run)) beginAttempt(run.id, run.level);
                setAttempt((a) => a + 1);
                setScreen("level");
              }}
              onRestart={restart}
              onRelaxed={setRelaxed}
              onRename={() => setScreen("name")}
            />
          )}
          {screen === "final" && run && <FinalScreen run={run} onReplay={playAgain} />}
          {devPanel}
        </>
      }
    />
  );
}
