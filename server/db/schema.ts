/**
 * The Grove's Postgres schema (Drizzle). See docs/backend-plan.md for why each table exists.
 *
 * Conventions: snake_case columns, timestamps with time zone, JSONB for shapes owned by the
 * game engine (trust maps, carry, effects), and a content version on every run so content can
 * change without rewriting history.
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  bigserial,
  boolean,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  serial,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

// ── Enums ────────────────────────────────────────────────────────────────────

export const runStatus = pgEnum("run_status", ["active", "complete", "abandoned"]);
export const attemptStatus = pgEnum("attempt_status", ["in_progress", "complete", "abandoned"]);
export const contentStatus = pgEnum("content_status", ["draft", "published", "retired"]);
export const quality = pgEnum("choice_quality", ["good", "ok", "bad", "neutral"]);
export const leadStyle = pgEnum("lead_style", ["collaborate", "command", "avoid"]);
export const ending = pgEnum("grove_ending", ["bloom", "flicker", "dark"]);
export const accord = pgEnum("grove_accord", ["full", "partial", "none"]);
export const visibility = pgEnum("reflection_visibility", ["private", "facilitator"]);

// ── People ───────────────────────────────────────────────────────────────────

/**
 * A client organisation (or a cohort within one). Players join with its code, typed on the name
 * screen or carried in a link (/grove?org=CODE), so results can be looked at per organisation.
 */
export const organizations = pgTable("organizations", {
  id: serial("id").primaryKey(),
  /** What players type: upper case letters, digits and dashes, e.g. "ACME-24". */
  code: text("code").notNull().unique(),
  name: text("name").notNull(),
  createdAt: createdAt(),
});

export const users = pgTable(
  "users",
  {
  id: uuid("id").primaryKey().defaultRandom(),
  displayName: text("display_name").notNull(),
  /** Asked on the details screen of every game. Not unique: one person may play on two devices. */
  email: text("email"),
  /** Until there's a login: the random id this browser made up ("p_…"). */
  deviceId: text("device_id").unique(),
  /** The organisation the player last joined; optional. */
  orgId: integer("org_id").references(() => organizations.id, { onDelete: "set null" }),
  createdAt: createdAt(),
  },
  (t) => [index("users_email_idx").on(t.email)],
);

export const userPreferences = pgTable("user_preferences", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  muted: boolean("muted").notNull().default(false),
  music: real("music").notNull().default(0.6),
  ambience: boolean("ambience").notNull().default(true),
  effects: boolean("effects").notNull().default(true),
  graphicsQuality: text("graphics_quality").$type<"high" | "low">(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ── Content (dynamic, versioned) ─────────────────────────────────────────────

export const contentVersions = pgTable("content_versions", {
  id: serial("id").primaryKey(),
  label: text("label").notNull(),
  status: contentStatus("status").notNull().default("draft"),
  /** `{ texts, tuning }`: the version's words, and its numbers (timers, thresholds, points). */
  config: jsonb("config").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
  publishedAt: timestamp("published_at", { withTimezone: true }),
});

/** A question the player is asked, e.g. "L1.reply" or "L5.water". */
export const prompts = pgTable(
  "prompts",
  {
    contentVersionId: integer("content_version_id")
      .notNull()
      .references(() => contentVersions.id, { onDelete: "cascade" }),
    id: text("id").notNull(),
    level: smallint("level").notNull(),
    kind: text("kind").notNull(),
    text: text("text").notNull(),
    speaker: text("speaker"),
    data: jsonb("data").$type<Record<string, unknown>>(),
  },
  (t) => [primaryKey({ columns: [t.contentVersionId, t.id] })],
);

export const promptOptions = pgTable(
  "prompt_options",
  {
    contentVersionId: integer("content_version_id").notNull(),
    promptId: text("prompt_id").notNull(),
    id: text("id").notNull(),
    position: smallint("position").notNull(),
    text: text("text").notNull(),
    quality: quality("quality").notNull(),
    style: leadStyle("style"),
    effects: jsonb("effects").$type<Record<string, unknown>>().notNull().default({}),
    coaching: text("coaching"),
  },
  (t) => [
    primaryKey({ columns: [t.contentVersionId, t.promptId, t.id] }),
    foreignKey({
      name: "prompt_options_prompt_fk",
      columns: [t.contentVersionId, t.promptId],
      foreignColumns: [prompts.contentVersionId, prompts.id],
    }).onDelete("cascade"),
  ],
);

// ── Runs and level attempts ──────────────────────────────────────────────────

export const groveRuns = pgTable(
  "grove_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    contentVersionId: integer("content_version_id").references(() => contentVersions.id),
    /** Deals the run's layout and answer order (engine/grove/variation.ts); null: original. */
    seed: integer("seed"),
    /** The player's organisation when the run started (kept if they join another later). */
    orgId: integer("org_id").references(() => organizations.id, { onDelete: "set null" }),
    status: runStatus("status").notNull().default("active"),
    relaxed: boolean("relaxed").notNull().default(false),
    /** Next level to play; 6 once the run is over. */
    level: smallint("level").notNull().default(1),
    trust: jsonb("trust").$type<Record<string, number>>().notNull(),
    clues: text("clues").array().notNull().default(sql`'{}'::text[]`),
    shortcut: boolean("shortcut").notNull().default(false),
    accord: accord("accord"),
    causeFound: boolean("cause_found").notNull().default(false),
    energy: smallint("energy").notNull().default(80),
    health: smallint("health").notNull().default(20),
    growthBonus: smallint("growth_bonus").notNull().default(0),
    perks: text("perks").array().notNull().default(sql`'{}'::text[]`),
    /** What the levels left behind: Gloom that follows you, rot, unfinished business (engine Forest). */
    forest: jsonb("forest").$type<Record<string, unknown>>(),
    ending: ending("ending"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
  },
  (t) => [
    index("grove_runs_user_idx").on(t.userId),
    // One active run per player.
    uniqueIndex("grove_runs_one_active_idx").on(t.userId).where(sql`${t.status} = 'active'`),
  ],
);

export const groveLevelAttempts = pgTable(
  "grove_level_attempts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => groveRuns.id, { onDelete: "cascade" }),
    level: smallint("level").notNull(),
    status: attemptStatus("status").notNull().default("in_progress"),
    /** Server time: the level clocks are measured from here. */
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    finalState: jsonb("final_state"),
    /** Extra time a facilitator gave this attempt, in ms (the level clock is pushed back). */
    extraMs: integer("extra_ms").notNull().default(0),
  },
  (t) => [index("grove_attempts_run_idx").on(t.runId)],
);

/**
 * A facilitator's pause: for everyone, one organisation, or one player. Open while `endedAt`
 * is null. Level clocks stop while a pause applies to the player, and the server's replay
 * allows a level as much paused time as these windows cover.
 */
export const pauseWindows = pgTable(
  "pause_windows",
  {
    id: serial("id").primaryKey(),
    scope: text("scope").$type<"all" | "org" | "user">().notNull(),
    /** The game the pause is for: "grove", "summit" or "orbit". Each game is paused on its own. */
    gameId: text("game_id").notNull().default("grove"),
    orgId: integer("org_id").references(() => organizations.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "cascade" }),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
  },
  (t) => [index("pause_windows_open_idx").on(t.endedAt)],
);

/** Every action the player took, in order. Replayed through the engine on the server. */
export const groveAttemptEvents = pgTable(
  "grove_attempt_events",
  {
    attemptId: uuid("attempt_id")
      .notNull()
      .references(() => groveLevelAttempts.id, { onDelete: "cascade" }),
    seq: integer("seq").notNull(),
    type: text("type").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    clientTs: bigint("client_ts", { mode: "number" }),
    serverTs: timestamp("server_ts", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.attemptId, t.seq] })],
);

/** One row per question answered: what was asked, what was shown, what was chosen. */
export const groveDecisions = pgTable(
  "grove_decisions",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    runId: uuid("run_id")
      .notNull()
      .references(() => groveRuns.id, { onDelete: "cascade" }),
    attemptId: uuid("attempt_id")
      .notNull()
      .references(() => groveLevelAttempts.id, { onDelete: "cascade" }),
    level: smallint("level").notNull(),
    seq: integer("seq").notNull(),
    promptId: text("prompt_id").notNull(),
    promptText: text("prompt_text").notNull(),
    optionsShown: jsonb("options_shown").$type<unknown[]>().notNull(),
    chosenId: text("chosen_id").notNull(),
    chosenText: text("chosen_text").notNull(),
    quality: quality("quality").notNull(),
    style: leadStyle("style"),
    effects: jsonb("effects").$type<Record<string, unknown>>().notNull().default({}),
    context: jsonb("context").$type<Record<string, unknown>>(),
    coaching: text("coaching"),
    msToAnswer: integer("ms_to_answer"),
    decidedAt: timestamp("decided_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("grove_decisions_run_idx").on(t.runId, t.level, t.seq),
    index("grove_decisions_prompt_idx").on(t.promptId, t.chosenId),
  ],
);

export const groveLevelResults = pgTable(
  "grove_level_results",
  {
    runId: uuid("run_id")
      .notNull()
      .references(() => groveRuns.id, { onDelete: "cascade" }),
    level: smallint("level").notNull(),
    attemptId: uuid("attempt_id")
      .notNull()
      .references(() => groveLevelAttempts.id),
    won: boolean("won").notNull(),
    points: integer("points").notNull(),
    kind: text("kind").notNull(),
    shadow: jsonb("shadow").$type<{ command: number; avoid: number; collaborate: number }>().notNull(),
    badge: text("badge"),
    summary: text("summary").notNull(),
    skills: jsonb("skills").$type<Record<string, number>>().notNull(),
    carry: jsonb("carry").$type<Record<string, unknown>>().notNull(),
    heartGain: smallint("heart_gain").notNull().default(0),
    heartLost: smallint("heart_lost").notNull().default(0),
    disasters: smallint("disasters").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.runId, t.level] })],
);

export const groveReflections = pgTable(
  "grove_reflections",
  {
    runId: uuid("run_id")
      .notNull()
      .references(() => groveRuns.id, { onDelete: "cascade" }),
    level: smallint("level").notNull(),
    question: text("question").notNull(),
    text: text("text").notNull(),
    visibility: visibility("visibility").notNull().default("private"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.runId, t.level] })],
);

// ── Cross-game profile, leaderboard, extras ──────────────────────────────────

export const skillObservations = pgTable(
  "skill_observations",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    source: text("source").notNull(),
    sourceRef: text("source_ref").notNull(),
    capability: text("capability").notNull(),
    score: smallint("score").notNull(),
    level: text("level"),
    observedAt: timestamp("observed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("skill_observations_user_idx").on(t.userId, t.capability)],
);

export const leaderboardEntries = pgTable(
  "leaderboard_entries",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    runId: uuid("run_id")
      .notNull()
      .references(() => groveRuns.id, { onDelete: "cascade" }),
    displayName: text("display_name").notNull(),
    score: integer("score").notNull(),
    health: smallint("health").notNull(),
    levels: smallint("levels").notNull(),
    ending: ending("ending"),
    /** health × 100,000 + levels × 10,000 + score: highest first. */
    rankKey: bigint("rank_key", { mode: "number" }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("leaderboard_rank_idx").on(t.rankKey.desc())],
);

export const sprintRuns = pgTable(
  "sprint_runs",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    spores: integer("spores").notNull(),
    finishedAt: timestamp("finished_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sprint_runs_user_idx").on(t.userId, t.finishedAt)],
);

export const aiReports = pgTable(
  "ai_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => groveRuns.id, { onDelete: "cascade" }),
    model: text("model").notNull(),
    promptVersion: text("prompt_version").notNull(),
    /** Hash of the report JSON sent to the model, so identical input isn't re-summarised. */
    inputHash: text("input_hash").notNull(),
    summary: text("summary").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("ai_reports_run_idx").on(t.runId)],
);

// ── Platform: games and AI usage ─────────────────────────────────────────────

/**
 * The games on the platform. `engine` says which rules a game runs ("grove" or "mission");
 * a mission game's `config.world` names its content pack (engine/summit/sync.ts MISSION_GAMES).
 */
export const games = pgTable("games", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  engine: text("engine").$type<"grove" | "mission">().notNull(),
  status: text("status").$type<"live" | "hidden" | "retired">().notNull().default("live"),
  config: jsonb("config").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: createdAt(),
});

/** Every Claude call, for cost per game and organisation, and for per-run caps. */
export const aiCalls = pgTable(
  "ai_calls",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    gameId: text("game_id").notNull(),
    runId: uuid("run_id"),
    kind: text("kind").$type<"talk" | "summary" | "debrief">().notNull(),
    model: text("model").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    cachedTokens: integer("cached_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    ms: integer("ms").notNull().default(0),
    ok: boolean("ok").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("ai_calls_game_idx").on(t.gameId, t.createdAt), index("ai_calls_run_idx").on(t.runId)],
);

// ── Mission games (The Summit Window, Orbital Horizon) ───────────────────────

/**
 * One run of a mission game. `state` is the latest server state (so resume and each batch of
 * actions never replay from scratch); `mission_actions` is the record it was built from.
 */
export const missionRuns = pgTable(
  "mission_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gameId: text("game_id")
      .notNull()
      .references(() => games.id),
    world: text("world").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    orgId: integer("org_id").references(() => organizations.id, { onDelete: "set null" }),
    seed: bigint("seed", { mode: "number" }).notNull(),
    mode: text("mode").$type<"solo" | "crew">().notNull().default("solo"),
    /** Orbit's commander profile (SETUP_DONE.leader); null where the world has none. */
    leader: text("leader"),
    phase: text("phase").notNull(),
    chapter: smallint("chapter").notNull().default(0),
    status: runStatus("status").notNull().default("active"),
    outcome: text("outcome").$type<"summit" | "partial" | "retreat">(),
    state: jsonb("state").$type<Record<string, unknown>>().notNull(),
    actionCount: integer("action_count").notNull().default(0),
    activeMs: integer("active_ms").notNull().default(0),
    talkTurns: smallint("talk_turns").notNull().default(0),
    /** The character whose 1:1 is open right now (START_MEETING … END_MEETING); talks need it. */
    openMeeting: text("open_meeting"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
  },
  (t) => [
    index("mission_runs_user_idx").on(t.userId, t.gameId),
    index("mission_runs_org_idx").on(t.orgId, t.gameId, t.finishedAt),
    // One active run per player per game.
    uniqueIndex("mission_runs_one_active_idx")
      .on(t.userId, t.gameId)
      .where(sql`${t.status} = 'active'`),
  ],
);

/** The event log: every action, in order. Append-only. */
export const missionActions = pgTable(
  "mission_actions",
  {
    runId: uuid("run_id")
      .notNull()
      .references(() => missionRuns.id, { onDelete: "cascade" }),
    seq: integer("seq").notNull(),
    type: text("type").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    serverTs: timestamp("server_ts", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.runId, t.seq] })],
);

/**
 * Progress through a mission, one row per day the player reached (like the Grove's level
 * results): when the day started and ended, the time played in it, and the vitals at its end.
 */
export const missionDays = pgTable(
  "mission_days",
  {
    runId: uuid("run_id")
      .notNull()
      .references(() => missionRuns.id, { onDelete: "cascade" }),
    /** 0-based, like the engine's chapter. */
    day: smallint("day").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    /** The run's active play time when the day started and when it ended. */
    activeMsStart: integer("active_ms_start").notNull().default(0),
    activeMsEnd: integer("active_ms_end"),
    /** Vitals when the day ended: trust, momentum, delivery, self. */
    metrics: jsonb("metrics").$type<Record<string, number>>(),
    objectivesMet: smallint("objectives_met"),
    /** The crisis option the player backed, the day's plan jobs done / slipped. */
    crisisChoice: text("crisis_choice"),
    jobsDone: smallint("jobs_done"),
    jobsSlipped: smallint("jobs_slipped"),
  },
  (t) => [primaryKey({ columns: [t.runId, t.day] })],
);

/** One message in a 1:1 and the reply. MEETING_TURN actions point here, so replay never asks Claude again. */
export const missionTalkTurns = pgTable(
  "mission_talk_turns",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    runId: uuid("run_id")
      .notNull()
      .references(() => missionRuns.id, { onDelete: "cascade" }),
    charId: text("char_id").notNull(),
    /** Which 1:1 with this character (chars[id].meetings at the time) and which turn in it. */
    meeting: smallint("meeting").notNull(),
    turn: smallint("turn").notNull(),
    message: text("message").notNull(),
    reply: jsonb("reply").$type<Record<string, unknown>>().notNull(),
    source: text("source").$type<"ai" | "offline">().notNull(),
    used: boolean("used").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("mission_talk_turn_idx").on(t.runId, t.charId, t.meeting, t.turn)],
);

/** Medallions are shared by every mission world: earned once, kept across runs and games. */
export const missionMedallions = pgTable(
  "mission_medallions",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    medallionId: text("medallion_id").notNull(),
    gameId: text("game_id").notNull(),
    runId: uuid("run_id").references(() => missionRuns.id, { onDelete: "set null" }),
    earnedAt: timestamp("earned_at", { withTimezone: true }).notNull().defaultNow(),
  },
  // Medallions belong to one game: the games are separate.
  (t) => [primaryKey({ columns: [t.userId, t.gameId, t.medallionId] })],
);

/** One leaderboard line per player per mission game: their best finished run. */
export const missionStandings = pgTable(
  "mission_standings",
  {
    gameId: text("game_id").notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    runId: uuid("run_id")
      .notNull()
      .references(() => missionRuns.id, { onDelete: "cascade" }),
    displayName: text("display_name").notNull(),
    outcome: text("outcome").notNull(),
    objectives: smallint("objectives").notNull(),
    vitals: smallint("vitals").notNull(),
    rankKey: bigint("rank_key", { mode: "number" }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.gameId, t.userId] }),
    index("mission_standings_rank_idx").on(t.gameId, t.rankKey.desc()),
  ],
);
