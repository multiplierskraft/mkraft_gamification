"use client";

/** The Content tab (edit the game's words and numbers) and the Versions tab (history, restore). */
import { useMemo, useRef, useState } from "react";

import { AdminError, adminApi, useAdmin } from "./api";
import { Button, Card, Loading, Table, Td, cx, inputCls, when } from "./ui";

type Content = {
  version: number | null;
  label: string | null;
  keys: number;
  edited: string[];
  texts: Record<string, string>;
  defaults: Record<string, string>;
  tuning: Record<string, number>;
  tuningSpec: TuningSpec[];
  tuningEdited: string[];
};

type TuningSpec = {
  key: string;
  group: string;
  label: string;
  value: number;
  min: number;
  max: number;
  int?: boolean;
};

/** The sidebar entry for the numbers. */
const NUMBERS = "__numbers";

/** What each group of keys is, in plain words. */
const GROUPS: Record<string, string> = {
  BRIEFS: "Level briefs",
  REPLIES: "Level 1 replies",
  CAST_RULES: "Characters: lines and clues",
  PROFILES: "Characters: profiles",
  PHRASES: "Level 2 phrasings",
  ECHOES: "Level 2 echoes",
  ASKS: "Level 3 questions",
  SIDES: "Level 3 sides and needs",
  ACCORDS: "Level 3 accords",
  CAUSES: "Level 4 causes",
  READINGS: "Level 4 readings",
  TASKS: "Level 5 tasks",
  LEVELS: "Level names and skills",
  LEVEL_NAMES: "Level names (short)",
  LEVEL_INFO: "Level cards",
  RANKS: "Elder ranks",
  GLOOM: "The Gloom",
  DISASTER_NAME: "Disasters",
  ENDINGS: "Endings",
  BADGES: "Badges",
  SPORE_LOG: "Spore Log questions",
  LESSON: "Lessons for work",
  PERK_LIST: "Hidden finds",
  PERK_KIND: "Hidden find effects",
  LEVEL1: "Level 1 places",
  LEVEL2: "Level 2 places",
  LEVEL3: "Level 3 places",
  LEVEL4: "Level 4 places and clues",
  LEVEL5: "Level 5 places",
};

export function ContentEditor({ onPublished }: { onPublished: () => void }) {
  const { data, error, reload } = useAdmin<Content>("/content");
  const [group, setGroup] = useState("BRIEFS");
  const [q, setQ] = useState("");
  const [editedOnly, setEditedOnly] = useState(false);
  const [draft, setDraft] = useState<Record<string, string>>({});
  // Numbers as typed (strings, so a half-typed "0." stays put).
  const [ndraft, setNdraft] = useState<Record<string, string>>({});
  const [label, setLabel] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const keys = useMemo(() => Object.keys(data?.texts ?? {}), [data]);
  const groups = useMemo(() => {
    const m = new Map<string, number>();
    for (const k of keys) m.set(k.split(".")[0], (m.get(k.split(".")[0]) ?? 0) + 1);
    return [...m];
  }, [keys]);

  if (!data) return <Loading error={error} />;
  const value = (k: string) => draft[k] ?? data.texts[k];
  const changed = Object.keys(draft).filter((k) => draft[k] !== data.texts[k]);
  const spec = new Map(data.tuningSpec.map((t) => [t.key, t]));
  const numberError = (k: string): string | null => {
    const t = spec.get(k);
    const raw = ndraft[k];
    if (!t || raw === undefined) return null;
    const v = Number(raw);
    if (raw.trim() === "" || !Number.isFinite(v)) return "Not a number";
    if (v < t.min || v > t.max) return `Between ${t.min} and ${t.max}`;
    if (t.int && !Number.isInteger(v)) return "Whole number";
    return null;
  };
  const nchanged = Object.keys(ndraft).filter(
    (k) => !numberError(k) && Number(ndraft[k]) !== data.tuning[k],
  );
  const nbad = Object.keys(ndraft).filter((k) => numberError(k));
  const needle = q.trim().toLowerCase();
  const showNumbers = group === NUMBERS && !needle;
  const shown = keys.filter((k) => {
    if (needle) {
      if (!k.toLowerCase().includes(needle) && !value(k).toLowerCase().includes(needle)) return false;
    } else if (k.split(".")[0] !== group) return false;
    if (editedOnly && value(k) === data.defaults[k]) return false;
    return true;
  });

  const total = changed.length + nchanged.length;
  const publish = async () => {
    if (!total || nbad.length || !label.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await adminApi<{ published: number }>("POST", "/content", {
        label: label.trim(),
        ...(changed.length ? { texts: Object.fromEntries(changed.map((k) => [k, draft[k]])) } : {}),
        ...(nchanged.length
          ? { tuning: Object.fromEntries(nchanged.map((k) => [k, Number(ndraft[k])])) }
          : {}),
      });
      setDraft({});
      setNdraft({});
      setLabel("");
      setMsg({ ok: true, text: `Published version ${r.published}. New runs use it now; runs under way keep their words and numbers.` });
      reload();
      onPublished();
    } catch (e) {
      const err = e as AdminError;
      setMsg({ ok: false, text: [err.message, ...(err.details ?? [])].join(" ") });
    } finally {
      setBusy(false);
    }
  };

  const load = async (f: File) => {
    try {
      const json = JSON.parse(await f.text()) as Record<string, unknown>;
      const texts = (json.texts as Record<string, unknown> | undefined) ?? json;
      const next: Record<string, string> = {};
      const unknown: string[] = [];
      for (const [k, v] of Object.entries(texts)) {
        if (!(k in data.texts) || typeof v !== "string") unknown.push(k);
        else if (v !== data.texts[k]) next[k] = v;
      }
      setDraft((d) => ({ ...d, ...next }));
      setMsg({
        ok: !unknown.length,
        text: `Loaded ${Object.keys(next).length} changed words from ${f.name}.${unknown.length ? ` Skipped ${unknown.length} unknown keys.` : ""} Review, then publish.`,
      });
    } catch {
      setMsg({ ok: false, text: "That file isn't JSON of key: words." });
    }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-[15rem_1fr]">
      <aside className="space-y-1 lg:sticky lg:top-4 lg:self-start">
        {groups.map(([g, count]) => (
          <button
            key={g}
            type="button"
            onClick={() => {
              setQ("");
              setGroup(g);
            }}
            className={cx(
              "flex w-full items-center justify-between rounded-lg px-3 py-1.5 text-left text-sm",
              !needle && g === group ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5",
            )}
          >
            <span>{GROUPS[g] ?? g}</span>
            <span className="text-xs text-white/35">{count}</span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => {
            setQ("");
            setGroup(NUMBERS);
          }}
          className={cx(
            "mt-3 flex w-full items-center justify-between rounded-lg border border-white/10 px-3 py-1.5 text-left text-sm",
            showNumbers ? "bg-white/10 text-white" : "text-white/60 hover:bg-white/5",
          )}
        >
          <span>Numbers: clocks, points, effects</span>
          <span className="text-xs text-white/35">{data.tuningSpec.length}</span>
        </button>
      </aside>

      <div className="space-y-4">
        <Card
          title={`Published: version ${data.version ?? "—"}${data.label ? ` · ${data.label}` : ""}`}
          right={
            <span className="text-xs text-white/45">
              {data.edited.length} of {data.keys} words and {data.tuningEdited.length} of {data.tuningSpec.length} numbers differ from the code
            </span>
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            <input
              className={cx(inputCls, "min-w-[16rem] flex-1")}
              placeholder="Search all words or keys"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <label className="flex items-center gap-2 text-sm text-white/70">
              <input type="checkbox" checked={editedOnly} onChange={(e) => setEditedOnly(e.target.checked)} />
              Changed from the code only
            </label>
            <Button kind="quiet" onClick={() => file.current?.click()}>
              Load JSON…
            </Button>
            <input
              ref={file}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void load(f);
                e.target.value = "";
              }}
            />
          </div>
        </Card>

        <div className="sticky top-0 z-10 rounded-2xl border border-[#bfeec4]/25 bg-[#0f1a1c]/95 p-4 backdrop-blur">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm">
              <b>{total}</b> unpublished change{total === 1 ? "" : "s"}
              {nchanged.length > 0 && (
                <span className="text-white/50">
                  {" "}
                  ({nchanged.length} number{nchanged.length === 1 ? "" : "s"})
                </span>
              )}
              {nbad.length > 0 && (
                <span className="text-[#F4A497]">
                  {" "}
                  · fix {nbad.length} number{nbad.length === 1 ? "" : "s"} first
                </span>
              )}
            </span>
            <input
              className={cx(inputCls, "min-w-[14rem] flex-1")}
              placeholder="What changed? (shown in the version list)"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
            />
            <Button kind="primary" disabled={!total || nbad.length > 0 || !label.trim() || busy} onClick={publish}>
              {busy ? "Publishing…" : "Publish new version"}
            </Button>
            <Button
              kind="quiet"
              disabled={(!changed.length && !Object.keys(ndraft).length) || busy}
              onClick={() => {
                setDraft({});
                setNdraft({});
              }}
            >
              Discard
            </Button>
          </div>
          {msg && <p className={cx("mt-2 text-sm", msg.ok ? "text-[#bfeec4]" : "text-[#F4A497]")}>{msg.text}</p>}
        </div>

        <div className="space-y-3">
          {showNumbers && (
            <Numbers data={data} ndraft={ndraft} setNdraft={setNdraft} numberError={numberError} editedOnly={editedOnly} />
          )}
          {!showNumbers && shown.length === 0 && <p className="text-sm text-white/50">Nothing matches.</p>}
          {(showNumbers ? [] : shown.slice(0, 300)).map((k) => {
            const v = value(k);
            const isDraft = k in draft && draft[k] !== data.texts[k];
            const fromCode = data.defaults[k];
            return (
              <div key={k} className={cx("rounded-xl border p-3", isDraft ? "border-[#F2B84B]/50" : "border-white/10")}>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <code className="text-xs text-white/50">{k}</code>
                  <div className="flex gap-1">
                    {isDraft && (
                      <Button
                        kind="quiet"
                        onClick={() =>
                          setDraft((d) => {
                            const n = { ...d };
                            delete n[k];
                            return n;
                          })
                        }
                      >
                        Undo
                      </Button>
                    )}
                    {v !== fromCode && (
                      <Button kind="quiet" onClick={() => setDraft((d) => ({ ...d, [k]: fromCode }))}>
                        Use code&apos;s words
                      </Button>
                    )}
                  </div>
                </div>
                <textarea
                  className={cx(inputCls, "w-full resize-y")}
                  rows={Math.min(6, Math.max(1, Math.ceil(v.length / 90)))}
                  value={v}
                  onChange={(e) => setDraft((d) => ({ ...d, [k]: e.target.value }))}
                />
                {v !== fromCode && <p className="mt-1 text-xs text-white/40">In the code: {fromCode || "(empty)"}</p>}
              </div>
            );
          })}
          {!showNumbers && shown.length > 300 && <p className="text-sm text-white/50">Showing 300 of {shown.length}. Search to narrow it down.</p>}
        </div>

      </div>
    </div>
  );
}

/** The numbers the rules use, by group, each with its limits and the code's value. */
function Numbers({
  data,
  ndraft,
  setNdraft,
  numberError,
  editedOnly,
}: {
  data: Content;
  ndraft: Record<string, string>;
  setNdraft: (f: (d: Record<string, string>) => Record<string, string>) => void;
  numberError: (k: string) => string | null;
  editedOnly: boolean;
}) {
  const groups = [...new Set(data.tuningSpec.map((t) => t.group))];
  const value = (k: string) => ndraft[k] ?? String(data.tuning[k]);
  return (
    <div className="space-y-4">
      <p className="text-sm text-white/60">
        The server scores every level with these numbers, so the browser and the server always agree. A run keeps the
        version it started with. Words that mention a number (for example a brief saying &ldquo;six minutes&rdquo; or
        &ldquo;five tests&rdquo;) don&apos;t change by themselves: edit them too.
      </p>
      {groups.map((g) => {
        const rows = data.tuningSpec.filter(
          (t) => t.group === g && (!editedOnly || Number(value(t.key)) !== t.value),
        );
        if (!rows.length) return null;
        return (
          <Card key={g} title={g}>
            <div className="grid gap-2 md:grid-cols-2">
              {rows.map((t) => {
                const v = value(t.key);
                const err = numberError(t.key);
                const isDraft = t.key in ndraft && !err && Number(v) !== data.tuning[t.key];
                const fromCode = Number(v) !== t.value;
                return (
                  <div
                    key={t.key}
                    className={cx(
                      "rounded-xl border p-3",
                      err ? "border-[#F4A497]/60" : isDraft ? "border-[#F2B84B]/50" : "border-white/10",
                    )}
                  >
                    <label htmlFor={`n-${t.key}`} className="mb-1 block text-sm text-white/85">
                      {t.label}
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id={`n-${t.key}`}
                        className={cx(inputCls, "w-28 tabular-nums")}
                        inputMode="decimal"
                        value={v}
                        onChange={(e) => setNdraft((d) => ({ ...d, [t.key]: e.target.value }))}
                      />
                      <span className="text-xs text-white/40">
                        {t.min} to {t.max}
                        {t.int ? ", whole" : ""}
                      </span>
                      {fromCode && (
                        <Button kind="quiet" onClick={() => setNdraft((d) => ({ ...d, [t.key]: String(t.value) }))}>
                          Use code&apos;s ({t.value})
                        </Button>
                      )}
                    </div>
                    <div className="mt-1 flex justify-between text-xs">
                      <code className="text-white/35">{t.key}</code>
                      {err && <span className="text-[#F4A497]">{err}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        );
      })}
    </div>
  );
}

type Version = {
  id: number;
  label: string;
  status: "draft" | "published" | "retired";
  createdAt: string;
  publishedAt: string | null;
  words: number;
  edited: number;
  numbersEdited: number;
  runs: number;
};

export function Versions({ stamp }: { stamp: number }) {
  const { data, error, reload } = useAdmin<Version[]>(`/content/versions?s=${stamp}`);
  if (!data) return <Loading error={error} />;
  const restore = async (v: Version) => {
    if (!window.confirm(`Publish version ${v.id}'s words and numbers again as a new version? New runs will use them.`)) return;
    try {
      const r = await adminApi<{ published: number }>("POST", `/content/versions/${v.id}/restore`);
      window.alert(`Published as version ${r.published}.`);
      reload();
    } catch (e) {
      window.alert((e as Error).message);
    }
  };
  return (
    <Card title="Content versions" right={<span className="text-xs text-white/45">Each run keeps the version it started with</span>}>
      <Table head={["Version", "Label", "Status", "Published", "Words changed from code", "Numbers changed", "Runs", ""]}>
        {data.map((v) => (
          <tr key={v.id}>
            <Td>v{v.id}</Td>
            <Td>{v.label}</Td>
            <Td>
              <span className={v.status === "published" ? "text-[#bfeec4]" : "text-white/45"}>{v.status}</span>
            </Td>
            <Td className="whitespace-nowrap text-white/60">{when(v.publishedAt)}</Td>
            <Td>{v.words ? v.edited : <span className="text-white/40">(made before words were stored)</span>}</Td>
            <Td>{v.numbersEdited}</Td>
            <Td>{v.runs}</Td>
            <Td>
              {v.status !== "published" && v.words > 0 && (
                <Button kind="quiet" onClick={() => restore(v)}>
                  Restore
                </Button>
              )}
            </Td>
          </tr>
        ))}
      </Table>
    </Card>
  );
}
