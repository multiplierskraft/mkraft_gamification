"use client";

/**
 * The admin screen: sign in with ADMIN_TOKEN, pick a game (the Grove, the Summit Window or
 * Orbital Horizon), then that game's tabs. Every tab shows only the picked game's data. Players
 * and organisations themselves are shared by the games (one organisation code works in all).
 */
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";

import { BrandMark } from "@/components/Brand";

import { AdminError, adminApi, tokenStore } from "./api";
import { ContentEditor, Versions } from "./content";
import { Live } from "./live";
import {
  GAME_NAMES,
  MissionBoard,
  MissionExport,
  MissionOverview,
  MissionPlayers,
  MissionRunDetail,
  MissionRuns,
} from "./missions";
import { Orgs } from "./orgs";
import { RunDetail, Runs } from "./runs";
import { Answers, Exports, Leaderboard, Overview, Players } from "./tabs";
import { Button, cx, inputCls } from "./ui";

const TABS = [
  ["overview", "Overview"],
  ["live", "Live"],
  ["players", "Players"],
  ["runs", "Runs"],
  ["orgs", "Organisations"],
  ["leaderboard", "Leaderboard"],
  ["answers", "Answers"],
  ["content", "Content"],
  ["versions", "Versions"],
  ["export", "Export"],
] as const;
type Tab = (typeof TABS)[number][0];

type Game = "grove" | "summit" | "orbit";
const GAMES: [Game, string][] = [
  ["grove", "Trust Grove"],
  ["summit", GAME_NAMES.summit],
  ["orbit", GAME_NAMES.orbit],
];
const MISSION_TABS = [
  ["overview", "Overview"],
  ["live", "Live"],
  ["players", "Players"],
  ["runs", "Runs"],
  ["orgs", "Organisations"],
  ["leaderboard", "Leaderboard"],
  ["export", "Export"],
] as const;
const GAME_PATH: Record<Game, string> = { grove: "/grove", summit: "/summit", orbit: "/orbit" };

// The token, read from sessionStorage without an effect (and re-read when it changes).
const listeners = new Set<() => void>();
const signedIn = {
  subscribe: (l: () => void) => {
    listeners.add(l);
    return () => void listeners.delete(l);
  },
  get: () => !!tokenStore.get(),
  server: () => false,
  changed: () => listeners.forEach((l) => l()),
};

function SignIn() {
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    setError(null);
    tokenStore.set(token.trim());
    try {
      await adminApi("GET", "/check");
      signedIn.changed();
    } catch (e) {
      tokenStore.clear();
      setError((e as AdminError).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="grid min-h-[100dvh] place-items-center p-6">
      <form
        className="w-full max-w-sm space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-6"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <h1 className="flex items-center gap-2 text-xl" style={{ fontFamily: "var(--font-fraunces), Georgia, serif" }}>
          <BrandMark className="h-8 w-8" /> MultipliersKraft admin
        </h1>
        <p className="text-sm text-white/60">Enter the admin token (ADMIN_TOKEN on the server).</p>
        <input
          type="password"
          autoFocus
          autoComplete="current-password"
          className={cx(inputCls, "w-full")}
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder="Admin token"
        />
        {error && <p className="text-sm text-[#F4A497]">{error}</p>}
        <Button kind="primary" type="submit" disabled={!token.trim() || busy}>
          {busy ? "Checking…" : "Sign in"}
        </Button>
        <p className="text-xs text-white/40">The token is kept in this tab only and forgotten when you close it.</p>
      </form>
    </main>
  );
}

export function AdminApp() {
  const isIn = useSyncExternalStore(signedIn.subscribe, signedIn.get, signedIn.server);
  const [tab, setTab] = useState<Tab>("overview");
  const [game, setGame] = useState<Game>("grove");
  const [missionRun, setMissionRun] = useState<string | null>(null);
  const mission = game === "grove" ? null : game;
  const tabs: readonly (readonly [Tab, string])[] = mission ? MISSION_TABS : TABS;
  const [run, setRun] = useState<string | null>(null);
  const [runSearch, setRunSearch] = useState("");
  const [runOrg, setRunOrg] = useState("");
  const [published, setPublished] = useState(0);

  // A 401 from any call signs out.
  useEffect(() => {
    const out = () => {
      tokenStore.clear();
      signedIn.changed();
    };
    window.addEventListener("grove-admin-signout", out);
    return () => window.removeEventListener("grove-admin-signout", out);
  }, []);

  if (!isIn) return <SignIn />;

  return (
    <div className="min-h-[100dvh]">
      <header className="border-b border-white/10 bg-black/20">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3">
          <div className="flex items-center gap-3">
            <BrandMark className="h-7 w-7" />
            <span className="font-semibold" style={{ fontFamily: "var(--font-fraunces), Georgia, serif" }}>
              MultipliersKraft admin
            </span>
            <select
              aria-label="Game"
              className={cx(inputCls, "py-1")}
              value={game}
              onChange={(e) => {
                const g = e.target.value as Game;
                setGame(g);
                setRunSearch("");
                setRunOrg("");
                if (g !== "grove" && !MISSION_TABS.some(([id]) => id === tab)) setTab("overview");
              }}
            >
              {GAMES.map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <nav className="flex flex-1 flex-wrap gap-1">
            {tabs.map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={cx(
                  "rounded-lg px-3 py-1.5 text-sm",
                  tab === id ? "bg-white/10 text-white" : "text-white/55 hover:bg-white/5 hover:text-white",
                )}
              >
                {label}
              </button>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Link href={GAME_PATH[game]} className="text-sm text-white/55 hover:text-white">
              Open the game ↗
            </Link>
            <Button
              kind="quiet"
              onClick={() => {
                tokenStore.clear();
                signedIn.changed();
              }}
            >
              Sign out
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-5 py-6">
        {mission && tab === "overview" && <MissionOverview key={mission} game={mission} openRun={setMissionRun} />}
        {mission && tab === "runs" && (
          <MissionRuns key={`${mission}|${runSearch}|${runOrg}`} game={mission} search={runSearch} org={runOrg} openRun={setMissionRun} />
        )}
        {mission && tab === "players" && (
          <MissionPlayers
            key={mission}
            game={mission}
            openRun={setMissionRun}
            showRuns={(who) => {
              setRunSearch(who);
              setRunOrg("");
              setTab("runs");
            }}
          />
        )}
        {mission && tab === "leaderboard" && <MissionBoard key={mission} game={mission} openRun={setMissionRun} />}
        {mission && tab === "export" && <MissionExport game={mission} />}
        {!mission && tab === "overview" && <Overview openRun={setRun} />}
        {tab === "live" && <Live key={game} game={game} />}
        {!mission && tab === "players" && (
          <Players
            showRuns={(name) => {
              setRunSearch(name);
              setRunOrg("");
              setTab("runs");
            }}
          />
        )}
        {!mission && tab === "runs" && <Runs key={`${runSearch}|${runOrg}`} search={runSearch} org={runOrg} openRun={setRun} />}
        {tab === "orgs" && (
          <Orgs
            key={game}
            game={game}
            showRuns={(id) => {
              setRunSearch("");
              setRunOrg(String(id));
              setTab("runs");
            }}
          />
        )}
        {!mission && tab === "leaderboard" && <Leaderboard openRun={setRun} />}
        {!mission && tab === "answers" && <Answers />}
        {!mission && tab === "content" && <ContentEditor onPublished={() => setPublished((n) => n + 1)} />}
        {!mission && tab === "versions" && <Versions stamp={published} />}
        {!mission && tab === "export" && <Exports />}
      </main>
      {run && <RunDetail id={run} onClose={() => setRun(null)} />}
      {missionRun && <MissionRunDetail id={missionRun} onClose={() => setMissionRun(null)} />}
    </div>
  );
}
