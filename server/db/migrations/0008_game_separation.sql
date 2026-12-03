CREATE TABLE "mission_days" (
	"run_id" uuid NOT NULL,
	"day" smallint NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"active_ms_start" integer DEFAULT 0 NOT NULL,
	"active_ms_end" integer,
	"metrics" jsonb,
	"objectives_met" smallint,
	"crisis_choice" text,
	"jobs_done" smallint,
	"jobs_slipped" smallint,
	CONSTRAINT "mission_days_run_id_day_pk" PRIMARY KEY("run_id","day")
);
--> statement-breakpoint
ALTER TABLE "users" DROP CONSTRAINT "users_email_unique";--> statement-breakpoint
ALTER TABLE "mission_medallions" DROP CONSTRAINT "mission_medallions_user_id_medallion_id_pk";--> statement-breakpoint
ALTER TABLE "mission_medallions" ADD CONSTRAINT "mission_medallions_user_id_game_id_medallion_id_pk" PRIMARY KEY("user_id","game_id","medallion_id");--> statement-breakpoint
ALTER TABLE "pause_windows" ADD COLUMN "game_id" text DEFAULT 'grove' NOT NULL;--> statement-breakpoint
ALTER TABLE "mission_days" ADD CONSTRAINT "mission_days_run_id_mission_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."mission_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "users_email_idx" ON "users" USING btree ("email");