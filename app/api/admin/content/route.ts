/**
 * GET  /api/admin/content   the published words and numbers, the code's, and which differ
 * POST /api/admin/content { label, texts?, tuning? }
 *                           publish a new version. `texts` maps keys to words, `tuning` maps
 *                           number keys to numbers; keys left out keep the published version's.
 *
 * New runs use the new version; runs already under way keep theirs.
 */
import { defaultTexts } from "@/engine/grove/text";
import { TUNING_SPEC, changedTuning, cleanTuning, defaultTuning } from "@/engine/grove/tuning";
import { db } from "@/server/db";
import { adminHandler } from "@/server/grove/admin";
import { cleanTexts, publishVersion } from "@/server/grove/content";
import { body, HttpError, json } from "@/server/grove/http";
import { contentFor } from "@/server/grove/texts";

export const GET = adminHandler(async () => {
  const c = await contentFor(null);
  const defaults = defaultTexts();
  // Words for keys the game no longer has (renamed or removed) are left out.
  const kept = Object.entries(c?.texts ?? {}).filter(([k]) => k in defaults);
  const texts = { ...defaults, ...Object.fromEntries(kept) };
  const tuning = c?.tuning ?? defaultTuning();
  return json({
    version: c?.version ?? null,
    label: c?.label ?? null,
    keys: Object.keys(defaults).length,
    edited: Object.keys(defaults).filter((k) => texts[k] !== defaults[k]),
    texts,
    defaults,
    tuning,
    tuningSpec: TUNING_SPEC,
    tuningEdited: changedTuning(tuning),
  });
});

const isObject = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);

export const POST = adminHandler(async (req) => {
  const b = await body<{ label?: unknown; texts?: unknown; tuning?: unknown }>(req);
  const label = typeof b.label === "string" ? b.label.trim().slice(0, 120) : "";
  if (!label) throw new HttpError(400, "Send a label for the new version.");
  if (b.texts !== undefined && !isObject(b.texts))
    throw new HttpError(400, "Send texts as an object of key: words.");
  if (b.tuning !== undefined && !isObject(b.tuning))
    throw new HttpError(400, "Send tuning as an object of key: number.");
  if (!b.texts && !b.tuning) throw new HttpError(400, "Send texts, tuning, or both.");

  // Check only what was sent; what's already published (for keys the game still has) carries over.
  const errors = [
    ...(b.texts ? cleanTexts(b.texts).errors : []),
    ...(b.tuning ? cleanTuning(b.tuning).errors : []),
  ];
  if (errors.length) throw new HttpError(400, "Some changes can't be used.", { errors });
  const current = await contentFor(null);
  const known = defaultTexts();
  const carried = Object.entries(current?.texts ?? {}).filter(([k]) => k in known);
  const { texts } = cleanTexts({ ...Object.fromEntries(carried), ...(b.texts ?? {}) });
  const merged = cleanTuning({ ...(current?.tuning ?? {}), ...(b.tuning ?? {}) });
  // Each number can be fine alone and wrong together (e.g. Recovers above Bloom).
  if (merged.errors.length)
    throw new HttpError(400, "Some changes can't be used.", { errors: merged.errors });
  const v = await publishVersion(db(), label, texts, merged.tuning);
  return json({ published: v.id, words: v.texts, prompts: v.prompts }, 201);
});
