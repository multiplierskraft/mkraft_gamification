CREATE TYPE "public"."grove_accord" AS ENUM('full', 'partial', 'none');--> statement-breakpoint
CREATE TYPE "public"."attempt_status" AS ENUM('in_progress', 'complete', 'abandoned');--> statement-breakpoint
CREATE TYPE "public"."content_status" AS ENUM('draft', 'published', 'retired');--> statement-breakpoint
CREATE TYPE "public"."grove_ending" AS ENUM('bloom', 'flicker', 'dark');--> statement-breakpoint
CREATE TYPE "public"."lead_style" AS ENUM('collaborate', 'command', 'avoid');--> statement-breakpoint
CREATE TYPE "public"."choice_quality" AS ENUM('good', 'ok', 'bad', 'neutral');--> statement-breakpoint
CREATE TYPE "public"."run_status" AS ENUM('active', 'complete', 'abandoned');--> statement-breakpoint
CREATE TYPE "public"."reflection_visibility" AS ENUM('private', 'facilitator');--> statement-breakpoint
CREATE TABLE "ai_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"input_hash" text NOT NULL,
	"summary" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "content_versions" (
	"id" serial PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"status" "content_status" DEFAULT 'draft' NOT NULL,
	"config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "grove_attempt_events" (
	"attempt_id" uuid NOT NULL,
	"seq" integer NOT NULL,
	"type" text NOT NULL,
	"payload" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"client_ts" bigint,
	"server_ts" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "grove_attempt_events_attempt_id_seq_pk" PRIMARY KEY("attempt_id","seq")
);
--> statement-breakpoint
CREATE TABLE "grove_decisions" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"run_id" uuid NOT NULL,
	"attempt_id" uuid NOT NULL,
	"level" smallint NOT NULL,
	"seq" integer NOT NULL,
	"prompt_id" text NOT NULL,
	"prompt_text" text NOT NULL,
	"options_shown" jsonb NOT NULL,
	"chosen_id" text NOT NULL,
	"chosen_text" text NOT NULL,
	"quality" "choice_quality" NOT NULL,
	"style" "lead_style",
	"effects" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"context" jsonb,
	"coaching" text,
	"ms_to_answer" integer,
	"decided_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "grove_level_attempts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"level" smallint NOT NULL,
	"status" "attempt_status" DEFAULT 'in_progress' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"final_state" jsonb
);
--> statement-breakpoint
CREATE TABLE "grove_level_results" (
	"run_id" uuid NOT NULL,
	"level" smallint NOT NULL,
	"attempt_id" uuid NOT NULL,
	"won" boolean NOT NULL,
	"points" integer NOT NULL,
	"kind" text NOT NULL,
	"shadow" jsonb NOT NULL,
	"badge" text,
	"summary" text NOT NULL,
	"skills" jsonb NOT NULL,
	"carry" jsonb NOT NULL,
	"heart_gain" smallint DEFAULT 0 NOT NULL,
	"heart_lost" smallint DEFAULT 0 NOT NULL,
	"disasters" smallint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "grove_level_results_run_id_level_pk" PRIMARY KEY("run_id","level")
);
--> statement-breakpoint
CREATE TABLE "grove_reflections" (
	"run_id" uuid NOT NULL,
	"level" smallint NOT NULL,
	"question" text NOT NULL,
	"text" text NOT NULL,
	"visibility" "reflection_visibility" DEFAULT 'private' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "grove_reflections_run_id_level_pk" PRIMARY KEY("run_id","level")
);
--> statement-breakpoint
CREATE TABLE "grove_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"content_version_id" integer,
	"status" "run_status" DEFAULT 'active' NOT NULL,
	"relaxed" boolean DEFAULT false NOT NULL,
	"level" smallint DEFAULT 1 NOT NULL,
	"trust" jsonb NOT NULL,
	"clues" text[] DEFAULT '{}'::text[] NOT NULL,
	"shortcut" boolean DEFAULT false NOT NULL,
	"accord" "grove_accord",
	"cause_found" boolean DEFAULT false NOT NULL,
	"energy" smallint DEFAULT 80 NOT NULL,
	"health" smallint DEFAULT 20 NOT NULL,
	"growth_bonus" smallint DEFAULT 0 NOT NULL,
	"perks" text[] DEFAULT '{}'::text[] NOT NULL,
	"ending" "grove_ending",
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "leaderboard_entries" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"run_id" uuid NOT NULL,
	"display_name" text NOT NULL,
	"score" integer NOT NULL,
	"health" smallint NOT NULL,
	"levels" smallint NOT NULL,
	"ending" "grove_ending",
	"rank_key" bigint NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "prompt_options" (
	"content_version_id" integer NOT NULL,
	"prompt_id" text NOT NULL,
	"id" text NOT NULL,
	"position" smallint NOT NULL,
	"text" text NOT NULL,
	"quality" "choice_quality" NOT NULL,
	"style" "lead_style",
	"effects" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"coaching" text,
	CONSTRAINT "prompt_options_content_version_id_prompt_id_id_pk" PRIMARY KEY("content_version_id","prompt_id","id")
);
--> statement-breakpoint
CREATE TABLE "prompts" (
	"content_version_id" integer NOT NULL,
	"id" text NOT NULL,
	"level" smallint NOT NULL,
	"kind" text NOT NULL,
	"text" text NOT NULL,
	"speaker" text,
	"data" jsonb,
	CONSTRAINT "prompts_content_version_id_id_pk" PRIMARY KEY("content_version_id","id")
);
--> statement-breakpoint
CREATE TABLE "skill_observations" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"source" text NOT NULL,
	"source_ref" text NOT NULL,
	"capability" text NOT NULL,
	"score" smallint NOT NULL,
	"level" text,
	"observed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sprint_runs" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"spores" integer NOT NULL,
	"finished_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_preferences" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"muted" boolean DEFAULT false NOT NULL,
	"music" real DEFAULT 0.6 NOT NULL,
	"ambience" boolean DEFAULT true NOT NULL,
	"effects" boolean DEFAULT true NOT NULL,
	"graphics_quality" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"display_name" text NOT NULL,
	"email" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "ai_reports" ADD CONSTRAINT "ai_reports_run_id_grove_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."grove_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grove_attempt_events" ADD CONSTRAINT "grove_attempt_events_attempt_id_grove_level_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."grove_level_attempts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grove_decisions" ADD CONSTRAINT "grove_decisions_run_id_grove_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."grove_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grove_decisions" ADD CONSTRAINT "grove_decisions_attempt_id_grove_level_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."grove_level_attempts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grove_level_attempts" ADD CONSTRAINT "grove_level_attempts_run_id_grove_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."grove_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grove_level_results" ADD CONSTRAINT "grove_level_results_run_id_grove_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."grove_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grove_level_results" ADD CONSTRAINT "grove_level_results_attempt_id_grove_level_attempts_id_fk" FOREIGN KEY ("attempt_id") REFERENCES "public"."grove_level_attempts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grove_reflections" ADD CONSTRAINT "grove_reflections_run_id_grove_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."grove_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grove_runs" ADD CONSTRAINT "grove_runs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grove_runs" ADD CONSTRAINT "grove_runs_content_version_id_content_versions_id_fk" FOREIGN KEY ("content_version_id") REFERENCES "public"."content_versions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leaderboard_entries" ADD CONSTRAINT "leaderboard_entries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "leaderboard_entries" ADD CONSTRAINT "leaderboard_entries_run_id_grove_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."grove_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prompt_options" ADD CONSTRAINT "prompt_options_prompt_fk" FOREIGN KEY ("content_version_id","prompt_id") REFERENCES "public"."prompts"("content_version_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prompts" ADD CONSTRAINT "prompts_content_version_id_content_versions_id_fk" FOREIGN KEY ("content_version_id") REFERENCES "public"."content_versions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skill_observations" ADD CONSTRAINT "skill_observations_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprint_runs" ADD CONSTRAINT "sprint_runs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_preferences" ADD CONSTRAINT "user_preferences_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ai_reports_run_idx" ON "ai_reports" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "grove_decisions_run_idx" ON "grove_decisions" USING btree ("run_id","level","seq");--> statement-breakpoint
CREATE INDEX "grove_decisions_prompt_idx" ON "grove_decisions" USING btree ("prompt_id","chosen_id");--> statement-breakpoint
CREATE INDEX "grove_attempts_run_idx" ON "grove_level_attempts" USING btree ("run_id");--> statement-breakpoint
CREATE INDEX "grove_runs_user_idx" ON "grove_runs" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "grove_runs_one_active_idx" ON "grove_runs" USING btree ("user_id") WHERE "grove_runs"."status" = 'active';--> statement-breakpoint
CREATE INDEX "leaderboard_rank_idx" ON "leaderboard_entries" USING btree ("rank_key" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "skill_observations_user_idx" ON "skill_observations" USING btree ("user_id","capability");--> statement-breakpoint
CREATE INDEX "sprint_runs_user_idx" ON "sprint_runs" USING btree ("user_id","finished_at");