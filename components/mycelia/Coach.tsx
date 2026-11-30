/**
 * The final screen's AI debrief: once a server run is finished, the server asks Claude to read
 * every choice the player made and write a short personal summary. Shown when it arrives;
 * nothing is shown when the server has no AI set up or the run was played in the browser only.
 */
import { Download, MessageCircleHeart } from "lucide-react";
import { useEffect, useState } from "react";

import { Markdown } from "@/lib/markdown";
import { cn } from "@/lib/utils";

import { C } from "./palette";
import { downloadReport } from "./report";
import type { Run } from "./run";
import { onServer } from "./sync";
import { panel, serif } from "./ui";

type State =
  | { kind: "loading" }
  | { kind: "ready"; summary: string }
  | { kind: "error"; message: string }
  | { kind: "off" };

// One request per run per page, even if the screen mounts twice (and the PDF asks too).
const requests = new Map<string, Promise<State>>();

function load(runId: string): Promise<State> {
  let p = requests.get(runId);
  if (!p) {
    p = (async (): Promise<State> => {
      const existing = await fetch(`/api/grove/runs/${runId}/ai-report`, { credentials: "same-origin" });
      if (existing.status === 200) {
        const r = (await existing.json()) as { summary: string };
        return { kind: "ready", summary: r.summary };
      }
      if (existing.status === 503) return { kind: "off" };
      const made = await fetch(`/api/grove/runs/${runId}/ai-report`, {
        method: "POST",
        credentials: "same-origin",
      });
      const body = (await made.json().catch(() => null)) as { summary?: string; error?: string } | null;
      if (made.ok && body?.summary) return { kind: "ready", summary: body.summary };
      if (made.status === 503 && !body?.error?.includes("busy")) return { kind: "off" };
      return { kind: "error", message: body?.error ?? "Your coach's summary isn't available right now." };
    })().catch(() => ({ kind: "error", message: "Couldn't reach the server for your summary." }) as State);
    requests.set(runId, p);
  }
  return p;
}

export function CoachSummary({ run }: { run: Run }) {
  const server = onServer(run) && run.level > 5;
  const [state, setState] = useState<State>({ kind: "loading" });
  useEffect(() => {
    if (!server) return;
    let live = true;
    void load(run.id).then((s) => live && setState(s));
    return () => {
      live = false;
    };
  }, [server, run.id]);
  if (!server || state.kind === "off") return null;
  return (
    <section className={cn(panel, "mt-6 max-w-2xl p-5")} aria-live="polite">
      <h2 className="flex items-center gap-2 text-xl" style={serif}>
        <MessageCircleHeart className="h-5 w-5" style={{ color: C.amber }} /> Your Coach&apos;s Summary
      </h2>
      {state.kind === "loading" && (
        <p className="mt-3 animate-pulse text-[0.95rem] text-white/65">
          Your coach is reading through every choice you made… this takes about a minute.
        </p>
      )}
      {state.kind === "error" && <p className="mt-3 text-[0.95rem] text-white/65">{state.message}</p>}
      {state.kind === "ready" && (
        <div className="mt-2 text-[0.95rem] leading-relaxed text-white/85">
          <Markdown
            text={state.summary}
            classes={{
              h: "mt-4 mb-1 text-lg text-[#F2B84B]",
              p: "mb-2",
              ul: "mb-2 list-disc space-y-1 pl-5",
              ol: "mb-2 list-decimal space-y-1 pl-5",
            }}
          />
          <p className="mt-3 text-[0.75rem] text-white/40">
            Written by AI from your choices and Spore Log entries. It can get things wrong.
          </p>
        </div>
      )}
    </section>
  );
}

/**
 * The coach's summary for the PDF report: null when there isn't one (browser-only run, AI off,
 * or it failed). Shares the screen's request, so it's only written once.
 */
export async function summaryFor(run: Run): Promise<string | null> {
  if (!onServer(run) || run.level <= 5) return null;
  const s = await load(run.id);
  return s.kind === "ready" ? s.summary : null;
}

/**
 * Downloads the PDF report (on the final screen and the Progress page). When the run is finished
 * and the coach's summary is still being written, it waits for it (about a minute at most), so
 * the PDF includes it. Before the end, the PDF covers the levels played so far.
 */
export function ReportButton({ run, name }: { run: Run; name: string }) {
  const [busy, setBusy] = useState<null | "summary" | "pdf">(null);
  const [failed, setFailed] = useState(false);
  const go = async () => {
    setFailed(false);
    setBusy("summary");
    try {
      const summary = await Promise.race([
        summaryFor(run),
        new Promise<null>((r) => setTimeout(() => r(null), 120_000)),
      ]);
      setBusy("pdf");
      await downloadReport(run, name, summary);
    } catch (err) {
      console.warn("Grove: couldn't make the PDF report.", err);
      setFailed(true);
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={() => void go()}
        disabled={busy !== null}
        className="flex items-center gap-2 rounded-full border border-[#F2B84B]/60 bg-black/40 px-5 py-2.5 text-[0.9rem] backdrop-blur-md hover:bg-white/10 disabled:opacity-70"
      >
        <Download className="h-4 w-4" />
        {busy === "summary"
          ? "Adding your coach's summary…"
          : busy === "pdf"
            ? "Making your PDF…"
            : "Download your report (PDF)"}
      </button>
      {failed && <span className="text-[0.85rem] text-[#F4A497]">Couldn&apos;t make the PDF. Try again.</span>}
    </div>
  );
}
