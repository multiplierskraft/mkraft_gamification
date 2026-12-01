CREATE TABLE "pause_windows" (
	"id" serial PRIMARY KEY NOT NULL,
	"scope" text NOT NULL,
	"org_id" integer,
	"user_id" uuid,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "grove_level_attempts" ADD COLUMN "extra_ms" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "pause_windows" ADD CONSTRAINT "pause_windows_org_id_organizations_id_fk" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pause_windows" ADD CONSTRAINT "pause_windows_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pause_windows_open_idx" ON "pause_windows" USING btree ("ended_at");