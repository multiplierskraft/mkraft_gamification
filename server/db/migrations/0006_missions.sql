CREATE TABLE "ai_calls" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"user_id" uuid,
	"game_id" text NOT NULL,
	"run_id" uuid,
	"kind" text NOT NULL,
	"model" text NOT NULL,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"cached_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"ms" integer DEFAULT 0 NOT NULL,
	"ok" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "games" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"engine" text NOT NULL,
	"status" text DEFAULT 'live' NOT NULL,
	"config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
INSERT INTO "games" ("id", "name", "engine", "config") VALUES
  ('grove', 'Tree of Life: The Trust Grove', 'grove', '{}'),
  ('summit', 'The Summit Window', 'mission', '{"world":"expedition"}'),
  ('orbit', 'Orbital Horizon', 'mission', '{"world":"space"}')
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
CREATE TABLE "mission_actions" (
	"run_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"type" text NOT NULL,
	"payload" jsonb NOT NULL,
	"server_ts" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mission_actions_run_id_seq_pk" PRIMARY KEY("run_id","seq")
);
--> statement-breakpoint
CREATE TABLE "mission_medallions" (
	"user_id" uuid NOT NULL,
	"medallion_id" text NOT NULL,
	"game_id" text NOT NULL,
	"run_id" uuid,
	"earned_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mission_medallions_user_id_medallion_id_pk" PRIMARY KEY("user_id","medallion_id")
);
--> statement-breakpoint
CREATE TABLE "mission_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" text NOT NULL,
	"world" text NOT NULL,
	"user_id" uuid NOT NULL,
	"org_id" integer,
	"seed" bigint NOT NULL,
	"mode" text DEFAULT 'solo' NOT NULL,
	"leader" text,
	"phase" text NOT NULL,
	"chapter" smallint DEFAULT 0 NOT NULL,
	"status" "run_status" DEFAULT 'active' NOT NULL,
	"outcome" text,
	"state" jsonb NOT NULL,
	"action_count" integer DEFAULT 0 NOT NULL,
	"active_ms" integer DEFAULT 0 NOT NULL,
	"talk_turns" smallint DEFAULT 0 NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "mission_standings" (
	"game_id" text NOT NULL,
	"user_id" uuid NOT NULL,
	"run_id" uuid NOT NULL,
	"display_name" text NOT NULL,
	"outcome" text NOT NULL,
	"objectives" smallint NOT NULL,
	"vitals" smallint NOT NULL,
	"rank_key" bigint NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mission_standings_game_id_user_id_pk" PRIMARY KEY("game_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "mission_talk_turns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"char_id" text NOT NULL,
	"meeting" smallint NOT NULL,
	"turn" smallint NOT NULL,
	"message" text NOT NULL,
	"reply" jsonb NOT NULL,
	"source" text NOT NULL,
	"used" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ai_calls" ADD CONSTRAINT "ai_calls_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mission_actions" ADD CONSTRAINT "mission_actions_run_id_mission_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."mission_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mission_medallions" ADD CONSTRAINT "mission_medallions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mission_medallions" ADD CONSTRAINT "mission_medallions_run_id_mission_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."mission_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mission_runs" ADD CONSTRAINT "mission_runs_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mission_runs" ADD CONSTRAINT "mission_runs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mission_runs" ADD CONSTRAINT "mission_runs_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mission_standings" ADD CONSTRAINT "mission_standings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mission_standings" ADD CONSTRAINT "mission_standings_run_id_mission_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."mission_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mission_talk_turns" ADD CONSTRAINT "mission_talk_turns_run_id_mission_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."mission_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_calls_game_idx" ON "ai_calls" USING btree ("game_id","created_at");--> statement-breakpoint
CREATE INDEX "ai_calls_run_idx" ON "ai_calls" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "mission_runs_user_idx" ON "mission_runs" USING btree ("user_id","game_id");--> statement-breakpoint
CREATE INDEX "mission_runs_org_idx" ON "mission_runs" USING btree ("org_id","game_id","finished_at");--> statement-breakpoint
CREATE UNIQUE INDEX "mission_runs_one_active_idx" ON "mission_runs" USING btree ("user_id","game_id") WHERE "mission_runs"."status" = 'active';--> statement-breakpoint
CREATE INDEX "mission_standings_rank_idx" ON "mission_standings" USING btree ("game_id","rank_key" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "mission_talk_turn_idx" ON "mission_talk_turns" USING btree ("run_id","char_id","meeting","turn");