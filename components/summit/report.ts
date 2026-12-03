/**
 * The mission report as a PDF (The Summit Window, Orbital Horizon): how the mission ended, the
 * vitals, the crew, the leadership fingerprint, each day (plan, crisis call, objectives, journal)
 * and the final calls. Built in the browser with jsPDF from the run's state, so the player's
 * debrief and the admin's run detail download the same report. Real, selectable text.
 */
import { expeditionHealth, fingerprint, fmtDuration, W } from "@/engine/summit/engine";
import { MEDALLIONS } from "@/engine/summit/medallions";
import type { GameState, MetricKey } from "@/engine/summit/types";

type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;

const INK = hex("#1b2430");
const MUTED = hex("#667085");
const NIGHT = hex("#0f1722");
const NIGHT2 = hex("#1c2938");
const GOLD = hex("#e0b25a");
const TEAL = hex("#4cc3c9");
const IVORY = hex("#f5f1e8");
const LINE = hex("#e4e7ec");
const GOOD = hex("#3f9e6e");
const BAD = hex("#c0584a");
const AMBER = hex("#d99a2b");

const METRICS: MetricKey[] = ["trust", "momentum", "delivery", "self"];
const LEVEL_COLOR: Record<string, RGB> = {
  Strong: GOOD,
  Solid: TEAL,
  Developing: AMBER,
  Emerging: BAD,
  "Not observed": MUTED,
};

/** jsPDF's built-in fonts only know Western European characters: swap or drop the rest. */
const clean = (s: string) =>
  s
    .replace(/[→⟶]/g, "->")
    .replace(/[≥]/g, ">=")
    .replace(/[≤]/g, "<=")
    .replace(/[−]/g, "-")
    .replace(/[✓✔]/g, "")
    .replace(/[^\u0000-ÿ–—‘’“”•…€]/g, "");

async function logoData(): Promise<string | null> {
  if (typeof window === "undefined") return null;
  try {
    const blob = await (await fetch("/brand/multiplierskraft-logo.png")).blob();
    return await new Promise((resolve) => {
      const r = new FileReader();
      r.onload = () => resolve(typeof r.result === "string" ? r.result : null);
      r.onerror = () => resolve(null);
      r.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function missionReportPdf(s: GameState, name: string) {
  const w = W(s);
  const logo = await logoData();
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const PW = 210;
  const PH = 297;
  const M = 16;
  const CW = PW - 2 * M;
  let y = 0;

  const fill = (c: RGB) => doc.setFillColor(c[0], c[1], c[2]);
  const stroke = (c: RGB) => doc.setDrawColor(c[0], c[1], c[2]);
  const color = (c: RGB) => doc.setTextColor(c[0], c[1], c[2]);
  const font = (style: "normal" | "bold" | "italic", size: number) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
  };
  const text = (t: string, x: number, yy: number, opts?: Parameters<typeof doc.text>[3]) =>
    doc.text(clean(t), x, yy, opts);
  const wrap = (t: string, width: number) => doc.splitTextToSize(clean(t), width) as string[];
  const lh = () => doc.getFontSize() * 0.3528 * 1.35;

  const pageHeader = () => {
    fill(NIGHT);
    doc.rect(0, 0, PW, 13, "F");
    font("bold", 10);
    color(GOLD);
    text(w.title, M, 8.5);
    font("normal", 8.5);
    color(IVORY);
    text(`Leadership report  ·  ${name}`, PW - M, 8.5, { align: "right" });
    y = 22;
  };
  const ensure = (h: number) => {
    if (y + h > PH - 15) {
      doc.addPage();
      pageHeader();
    }
  };
  const heading = (t: string) => {
    ensure(16);
    y += 4;
    font("bold", 13);
    color(INK);
    text(t, M, y);
    stroke(GOLD);
    doc.setLineWidth(0.6);
    doc.line(M, y + 2, M + 18, y + 2);
    y += 8;
  };
  const para = (t: string, size = 10, c: RGB = INK, indent = 0, style: "normal" | "italic" | "bold" = "normal") => {
    font(style, size);
    color(c);
    for (const line of wrap(t, CW - indent)) {
      ensure(lh());
      text(line, M + indent, y);
      y += lh();
    }
  };

  // ── Hero ──────────────────────────────────────────────────────────────────
  const finished = s.phase === "debrief" && Boolean(s.outcome);
  const outcome = s.outcome ? w.outcomes[s.outcome] : null;
  const health = Math.round(expeditionHealth(s));
  fill(NIGHT);
  doc.rect(0, 0, PW, 92, "F");
  fill(NIGHT2);
  doc.circle(176, 30, 42, "F");
  fill(GOLD);
  for (const [fx, fy, r] of [[120, 14, 0.6], [140, 40, 0.4], [96, 70, 0.5], [190, 74, 0.6], [70, 20, 0.4], [160, 8, 0.5]] as const)
    doc.circle(fx, fy, r, "F");
  if (logo) doc.addImage(logo, "PNG", M, 5, 31, 15);
  font("bold", 8.5);
  color(TEAL);
  doc.setCharSpace(0.8);
  text(`${w.kind.toUpperCase()}  ·  ${w.title.toUpperCase()}`, M, 29);
  doc.setCharSpace(0);
  font("normal", 14);
  color(IVORY);
  text("Leadership report for", M, 41);
  font("bold", 28);
  color(GOLD);
  text(wrap(name, 120)[0], M, 54);
  font("normal", 9.5);
  color(hex("#c3cad6"));
  text(new Date().toLocaleDateString(undefined, { dateStyle: "long" }), M, 62);
  const leader = w.leaderOptions?.find((o) => o.id === s.leader);
  if (leader) text(`${w.leaderTitle}: ${leader.name}`, M, 68);

  // Health ring.
  const cx = 170;
  const cy = 46;
  const R = 20;
  doc.setLineWidth(4);
  doc.setLineCap("round");
  stroke(NIGHT2);
  doc.circle(cx, cy, R, "S");
  stroke(health >= 60 ? GOOD : health >= 40 ? GOLD : BAD);
  const sweep = (Math.max(0.5, health) / 100) * Math.PI * 2;
  const steps = Math.max(2, Math.round(sweep / 0.06));
  for (let i = 0; i < steps; i++) {
    const a0 = -Math.PI / 2 + (sweep * i) / steps;
    const a1 = -Math.PI / 2 + (sweep * (i + 1)) / steps;
    doc.line(cx + R * Math.cos(a0), cy + R * Math.sin(a0), cx + R * Math.cos(a1), cy + R * Math.sin(a1));
  }
  doc.setLineCap("butt");
  font("bold", 24);
  color(IVORY);
  text(String(health), cx, cy + 3, { align: "center" });
  font("normal", 7);
  color(hex("#c3cad6"));
  text("MISSION HEALTH / 100", cx, cy + 9, { align: "center" });

  // Outcome banner.
  y = 76;
  const title = finished && outcome ? outcome.title : "The mission so far";
  const line =
    finished && outcome
      ? outcome.line
      : `${Math.min(s.chapter + 1, w.chapters.length)} of ${w.chapters.length} days reached. The ending is still to be written.`;
  font("normal", 10);
  const lines = wrap(line, CW - 16);
  const bh = 12 + lines.length * lh();
  fill(finished ? (s.outcome === "summit" ? GOOD : s.outcome === "partial" ? AMBER : BAD) : NIGHT2);
  doc.roundedRect(M, y, CW, bh, 3, 3, "F");
  font("bold", 13);
  color(hex("#ffffff"));
  text(title, M + 8, y + 8);
  font("normal", 10);
  lines.forEach((l, i) => text(l, M + 8, y + 14 + i * lh()));
  y += bh + 8;

  // Numbers.
  const stats: [string, string][] = [
    ["Days", `${Math.min(s.chapter + (finished ? 1 : 0), w.chapters.length)} / ${w.chapters.length}`],
    ["Objectives met", String(s.objectivesMet.length)],
    ["Decisions", String(s.played.length)],
    ["Time in mission", fmtDuration(s.activeMs)],
  ];
  const sw = (CW - 9) / 4;
  stats.forEach(([k, v], i) => {
    const x = M + i * (sw + 3);
    fill(hex("#f4f6f8"));
    doc.roundedRect(x, y, sw, 16, 2, 2, "F");
    font("bold", 13);
    color(INK);
    text(v, x + 4, y + 8);
    font("normal", 7.5);
    color(MUTED);
    text(k.toUpperCase(), x + 4, y + 13);
  });
  y += 24;

  // ── Vitals ────────────────────────────────────────────────────────────────
  heading("Vitals at the end");
  for (const k of METRICS) {
    ensure(9);
    const v = Math.round(s.metrics[k]);
    font("normal", 9.5);
    color(INK);
    text(w.metrics[k].label, M, y + 3);
    fill(hex("#eef0f3"));
    doc.roundedRect(M + 52, y, CW - 66, 4, 2, 2, "F");
    fill(v >= 60 ? GOOD : v >= 40 ? GOLD : BAD);
    doc.roundedRect(M + 52, y, Math.max(2, ((CW - 66) * v) / 100), 4, 2, 2, "F");
    font("bold", 9.5);
    text(String(v), PW - M, y + 3.4, { align: "right" });
    y += 8;
  }

  // ── Crew ──────────────────────────────────────────────────────────────────
  heading(/^your /i.test(w.teamLabel) ? w.teamLabel : `Your ${w.teamLabel.toLowerCase()}`);
  for (const c of w.characters) {
    const st = s.chars[c.id];
    if (!st) continue;
    ensure(8);
    font("bold", 9.5);
    color(INK);
    text(c.name, M, y);
    font("normal", 9);
    color(MUTED);
    text(c.role, M + 48, y);
    text(`Trust ${Math.round(st.relationship)}  ·  Stress ${Math.round(st.stress)}  ·  ${st.mood}`, PW - M, y, { align: "right" });
    y += 6;
  }

  // ── Leadership fingerprint ────────────────────────────────────────────────
  const fp = fingerprint(s);
  heading("How you led: your leadership fingerprint");
  for (const r of fp) {
    ensure(11);
    font("bold", 9.5);
    color(INK);
    text(r.label, M, y);
    const c = LEVEL_COLOR[r.level] ?? MUTED;
    font("bold", 8.5);
    color(c);
    text(r.level, PW - M, y, { align: "right" });
    if (r.level !== "Not observed") {
      fill(hex("#eef0f3"));
      doc.roundedRect(M + 70, y - 3, 70, 3, 1.5, 1.5, "F");
      fill(c);
      doc.roundedRect(M + 70, y - 3, Math.max(2, (70 * r.score) / 100), 3, 1.5, 1.5, "F");
    }
    y += 4.5;
    const best = r.evidence[0];
    if (best) {
      para(`${best.weight >= 0 ? "Seen" : "Watch"}: ${best.note}`, 8.5, MUTED, 2);
    }
    y += 1.5;
  }

  // ── Day by day ────────────────────────────────────────────────────────────
  heading("Day by day");
  for (const ch of w.chapters) {
    if (ch.index > s.chapter) break;
    const plan = s.plans?.[ch.index];
    const journal = s.journal?.find((j) => j.chapter === ch.index);
    ensure(14);
    font("bold", 11);
    color(INK);
    text(`${ch.day.split(" · ")[0]}  ·  ${ch.title}`, M, y);
    y += 6;
    if (plan?.results.length) {
      const done = plan.results.filter((r) => r.result !== "slip").length;
      para(`Plan: ${done} of ${plan.results.length} jobs done.`, 9, INK, 2, "bold");
      for (const r of plan.results)
        para(`• ${r.label}: ${r.result === "slip" ? "slipped" : r.result === "win" ? "went well" : "done"}. ${r.line}`, 8.5, MUTED, 4);
    }
    for (const id of ch.crises) {
      const crisis = w.crises.find((c) => c.id === id);
      const opt = crisis?.options.find((o) => o.id === s.crisisChoices[id]);
      if (!crisis) continue;
      para(`Crisis: ${crisis.title}`, 9, INK, 2, "bold");
      para(opt ? `You backed: ${opt.label}. ${crisis.outcomes[opt.id]?.leadershipLesson ?? ""}` : "Not decided.", 8.5, MUTED, 4);
    }
    const met = ch.objectives.filter((o) => s.objectivesMet.includes(o.id));
    if (ch.objectives.length) para(`Objectives: ${met.length} of ${ch.objectives.length} met.`, 9, INK, 2, "bold");
    if (journal && !journal.skipped) {
      const said = [journal.change, ...(journal.answers ?? []).map((a) => a.a), journal.commitment].filter(Boolean);
      if (said.length) para(`Your reflection: "${said.join(" ")}"`, 8.5, MUTED, 4, "italic");
    }
    y += 3;
  }

  // ── Final calls ───────────────────────────────────────────────────────────
  if (s.climaxCalls?.length) {
    heading(w.climax?.title ?? "The final calls");
    for (const c of s.climaxCalls) {
      para(`${c.title}: ${c.froze ? "no call made in time" : c.label}`, 9, INK, 0, "bold");
      para(c.because || c.text, 8.5, MUTED, 2);
      y += 1;
    }
  }

  // ── Medallions ────────────────────────────────────────────────────────────
  const earned = (s.medallions ?? []).map((id) => MEDALLIONS.find((m) => m.id === id)).filter(Boolean);
  if (earned.length) {
    heading("Medallions earned");
    for (const m of earned) para(`• ${m!.title} (${m!.subtitle}): ${m!.milestone}`, 9, INK, 2);
  }

  // ── Back at work ──────────────────────────────────────────────────────────
  if (w.transfer.length) {
    heading("Take it back to work");
    for (const q of w.transfer) para(`• ${q}`, 9.5, INK, 2);
  }

  // Footers.
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    stroke(LINE);
    doc.setLineWidth(0.3);
    doc.line(M, PH - 11, PW - M, PH - 11);
    font("normal", 7.5);
    color(MUTED);
    text(`${w.title}  ·  a MultipliersKraft leadership game`, M, PH - 7);
    text(`${p} / ${pages}`, PW - M, PH - 7, { align: "right" });
  }
  return doc;
}

/** Builds the report and saves it to the downloads folder. */
export async function downloadMissionReport(s: GameState, name: string) {
  const doc = await missionReportPdf(s, name);
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "player";
  const world = W(s).title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  doc.save(`${world}-report-${slug}.pdf`);
}
