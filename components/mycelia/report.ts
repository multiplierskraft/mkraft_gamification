/**
 * The end-of-run report as a PDF the player downloads: a colourful one-to-two page keepsake
 * with their Heartwood score, how they led, each level's story, their badges, and their
 * coach's AI-written summary when there is one. Drawn with jsPDF (loaded only when asked for),
 * so it's real, selectable text rather than a picture.
 */
import { LESSON, SPORE_LOG } from "@/engine/grove/content";

import { totalScore } from "./leaderboard";
import { RANKS } from "./profiles";
import { BADGES, ENDINGS, LEVELS, badgesOf, healthOf, shadowOf, type Run } from "./run";

export { LESSON };

type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;

const INK = hex("#1d2b28");
const MUTED = hex("#6b7a76");
const FOREST = hex("#0c2724");
const FOREST2 = hex("#16403a");
const AMBER = hex("#F2B84B");
const IVORY = hex("#F7F3E8");
const PAPER = hex("#FBF8F1");
const LINE = hex("#e3e8e6");

const STYLE = {
  collaborate: { label: "Collaborate", color: hex("#4caf7d") },
  command: { label: "Command", color: hex("#e2a93b") },
  avoid: { label: "Avoid", color: hex("#d9604f") },
} as const;

const STYLE_LINE = {
  collaborate: "You brought people with you: you asked, listened and built on what you heard.",
  command: "You took charge and kept things moving: decisive, sometimes at the cost of other voices.",
  avoid: "You kept the peace and gave space, though some hard moments went unaddressed.",
} as const;

/** Each level's colour on paper. */
const LEVEL_COLOR: Record<number, RGB> = {
  1: hex("#E0A030"),
  2: hex("#8A6BBE"),
  3: hex("#3fa79b"),
  4: hex("#5f7f8c"),
  5: hex("#e8862a"),
};

const ENDING_COLOR = { bloom: hex("#4caf7d"), flicker: hex("#E0A030"), dark: hex("#c0584a") };

/** The PDF's built-in fonts only know Western European characters: swap or drop the rest. */
const clean = (s: string) =>
  s
    .replace(/[→⟶]/g, "->")
    .replace(/[≥]/g, ">=")
    .replace(/[≤]/g, "<=")
    .replace(/[✓✔]/g, "")
    .replace(/[^\u0000-ÿ–—‘’“”•…€]/g, "");

type Block =
  | { kind: "h"; text: string }
  | { kind: "label"; text: string }
  | { kind: "p"; text: string }
  | { kind: "li"; text: string; n?: number };

/** The coach's Markdown as blocks: headings, bold labels, paragraphs and list items. */
function blocksOf(md: string): Block[] {
  const out: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push({ kind: "p", text: para.join(" ") });
    para = [];
  };
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    const h = line.match(/^#{1,4}\s+(.*)$/);
    const li = line.match(/^[-*•]\s+(.*)$/);
    const ol = line.match(/^(\d+)[.)]\s+(.*)$/);
    const label = line.match(/^\*\*([^*]+)\*\*:?$/);
    if (h || li || ol || label) flush();
    if (h) out.push({ kind: "h", text: h[1] });
    else if (label) out.push({ kind: "label", text: label[1] });
    else if (li) out.push({ kind: "li", text: li[1] });
    else if (ol) out.push({ kind: "li", text: ol[2], n: Number(ol[1]) });
    else {
      // A paragraph that opens with a bold lead-in: the lead becomes its own small headline.
      const lead = !para.length && line.match(/^\*\*([^*]+)\*\*\s+(.+)$/);
      if (lead) {
        out.push({ kind: "label", text: lead[1] });
        para.push(lead[2]);
      } else para.push(line);
    }
  }
  flush();
  // Inline **bold** and *italic* markers: the words stay, the stars go.
  return out.map((b) => ({ ...b, text: clean(b.text.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\*([^*\s][^*]*)\*/g, "$1")) }));
}

/** The MultipliersKraft logo as a data URL, for the PDF (null where it can't be fetched). */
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

export async function reportPdf(run: Run, name: string, summary: string | null) {
  const logo = await logoData();
  const { jsPDF, GState } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const W = 210;
  const H = 297;
  const M = 16;
  const CW = W - 2 * M;
  let y = 0;

  const fill = (c: RGB) => doc.setFillColor(c[0], c[1], c[2]);
  const stroke = (c: RGB) => doc.setDrawColor(c[0], c[1], c[2]);
  const color = (c: RGB) => doc.setTextColor(c[0], c[1], c[2]);
  const font = (family: "helvetica" | "times", style: "normal" | "bold" | "italic", size: number) => {
    doc.setFont(family, style);
    doc.setFontSize(size);
  };
  const alpha = (a: number) => doc.setGState(new GState({ opacity: a }));
  const text = (s: string, x: number, yy: number, opts?: Parameters<typeof doc.text>[3]) =>
    doc.text(clean(s), x, yy, opts);
  const wrap = (s: string, width: number) => doc.splitTextToSize(clean(s), width) as string[];
  /** Line height in mm for the current font size. */
  const lh = () => (doc.getFontSize() * 0.3528) * 1.35;

  const pageHeader = () => {
    fill(FOREST);
    doc.rect(0, 0, W, 14, "F");
    font("times", "bold", 11);
    color(AMBER);
    text("Tree of Life", M, 9);
    font("helvetica", "normal", 8.5);
    color(IVORY);
    text(`Leadership report  ·  ${name}`, W - M, 9, { align: "right" });
    y = 24;
  };
  /** Room for `h` mm more on this page, or a new page. */
  const ensure = (h: number) => {
    if (y + h > H - 15) {
      doc.addPage();
      pageHeader();
    }
  };

  // ── Hero ──────────────────────────────────────────────────────────────────
  // (The MultipliersKraft logo goes in the hero's top right corner, drawn after the background.)
  const health = healthOf(run);
  const ending = run.ending ?? (health >= 50 ? "flicker" : "dark");
  /** A report before the end: no ending yet, just the story so far. */
  const finished = run.level > 5;
  const played = run.results.length;
  const ringColor = finished ? ENDING_COLOR[ending] : AMBER;
  const won = run.results.filter((r) => r.won).length;
  fill(FOREST);
  doc.rect(0, 0, W, 96, "F");
  // Fireflies and soft glows.
  alpha(0.12);
  fill(AMBER);
  doc.circle(176, 18, 34, "F");
  fill(hex("#7fd1a3"));
  doc.circle(24, 62, 22, "F");
  alpha(0.85);
  const flies: [number, number, number][] = [
    [120, 12, 0.9], [138, 30, 0.6], [100, 64, 0.7], [150, 72, 0.5], [70, 16, 0.5], [88, 40, 0.4],
    [196, 58, 0.8], [60, 74, 0.6], [128, 50, 0.4], [112, 26, 0.5],
  ];
  fill(AMBER);
  for (const [fx, fy, r] of flies) doc.circle(fx, fy, r, "F");
  alpha(1);

  // The MultipliersKraft logo leads the report, top left.
  if (logo) doc.addImage(logo, "PNG", M, 5, 31, 15);
  font("helvetica", "bold", 8.5);
  color(AMBER);
  doc.setCharSpace(0.8);
  text("TREE OF LIFE  ·  THE TRUST GROVE", M, 28);
  doc.setCharSpace(0);
  font("times", "normal", 15);
  color(IVORY);
  text("Leadership report for", M, 41);
  font("times", "bold", 32);
  color(AMBER);
  const nameLines = wrap(name, 118);
  text(nameLines[0], M, 55);
  font("helvetica", "normal", 9.5);
  color(hex("#bfd6d0"));
  text(new Date().toLocaleDateString(undefined, { dateStyle: "long" }), M, 64);

  // Rank pill.
  const rank = RANKS[Math.min(won, RANKS.length - 1)];
  font("helvetica", "bold", 9.5);
  const pw = doc.getTextWidth(clean(rank)) + 12;
  fill(FOREST2);
  stroke(AMBER);
  doc.setLineWidth(0.4);
  doc.roundedRect(M, 70, pw, 8.5, 4.2, 4.2, "FD");
  color(AMBER);
  text(rank, M + 6, 75.8);
  font("helvetica", "normal", 9);
  color(hex("#bfd6d0"));
  text(`${won} of 5 levels won`, M + pw + 4, 75.8);

  // Heartwood ring.
  const cx = 168;
  const cy = 54;
  const R = 22;
  doc.setLineWidth(4.2);
  doc.setLineCap("round");
  stroke(FOREST2);
  doc.circle(cx, cy, R, "S");
  stroke(ringColor);
  const sweep = (Math.max(0.5, health) / 100) * Math.PI * 2;
  const steps = Math.max(2, Math.round(sweep / 0.06));
  for (let i = 0; i < steps; i++) {
    const a0 = -Math.PI / 2 + (sweep * i) / steps;
    const a1 = -Math.PI / 2 + (sweep * (i + 1)) / steps;
    doc.line(cx + R * Math.cos(a0), cy + R * Math.sin(a0), cx + R * Math.cos(a1), cy + R * Math.sin(a1));
  }
  doc.setLineCap("butt");
  font("times", "bold", 26);
  color(IVORY);
  text(String(health), cx, cy + 3, { align: "center" });
  font("helvetica", "normal", 7.5);
  color(hex("#bfd6d0"));
  text("HEARTWOOD / 100", cx, cy + 9, { align: "center" });

  // Ending banner.
  y = 86;
  const e = finished
    ? ENDINGS[ending]
    : {
        title: "Your journey so far",
        line: `${played} of 5 levels played. The Heartwood is at ${health} / 100 so far, and the ending is still to be written.`,
      };
  font("helvetica", "normal", 10);
  const eLines = wrap(e.line, CW - 16);
  const bh = 12 + eLines.length * lh();
  fill(finished ? ENDING_COLOR[ending] : FOREST2);
  doc.roundedRect(M, y, CW, bh, 3, 3, "F");
  font("times", "bold", 14);
  color(hex("#ffffff"));
  text(e.title, M + 8, y + 8);
  font("helvetica", "normal", 10);
  doc.text(eLines, M + 8, y + 8 + lh() + 0.5);
  y += bh + 8;

  // ── Tiles ─────────────────────────────────────────────────────────────────
  const sh = shadowOf(run);
  const allStyle = Math.max(1, sh.collaborate + sh.command + sh.avoid);
  const top = (Object.keys(STYLE) as (keyof typeof STYLE)[]).reduce((a, b) => (sh[b] > sh[a] ? b : a));
  const earned = badgesOf(run);
  const tiles: [string, string, string][] = [
    ["Total points", String(totalScore(run)), "earned across the grove"],
    ["Levels won", `${won} / 5`, won >= 4 ? "a strong showing" : won >= 2 ? "solid ground" : "room to grow"],
    ["Badges", `${earned.length} / ${BADGES.length}`, earned[0] ? `latest: ${earned.at(-1)}` : "none yet"],
    ["Your style", STYLE[top].label, `${Math.round((sh[top] / allStyle) * 100)}% of your choices`],
  ];
  const tw = (CW - 3 * 4) / 4;
  tiles.forEach(([k, v, sub], i) => {
    const x = M + i * (tw + 4);
    fill(PAPER);
    stroke(LINE);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, tw, 24, 2.5, 2.5, "FD");
    font("helvetica", "bold", 7);
    color(MUTED);
    text(k.toUpperCase(), x + 4, y + 6);
    font("times", "bold", 17);
    color(INK);
    text(v, x + 4, y + 14.5);
    font("helvetica", "normal", 7.5);
    color(MUTED);
    text(wrap(sub, tw - 8)[0], x + 4, y + 20);
  });
  y += 32;

  // ── How you led ───────────────────────────────────────────────────────────
  const heading = (t: string, accent: RGB = AMBER) => {
    ensure(14);
    fill(accent);
    doc.rect(M, y - 4.2, 1.6, 6, "F");
    font("times", "bold", 15);
    color(INK);
    text(t, M + 4.5, y + 0.6);
    y += 8;
  };
  heading("How you led");
  let bx = M;
  for (const k of Object.keys(STYLE) as (keyof typeof STYLE)[]) {
    const w = (sh[k] / allStyle) * CW;
    if (w <= 0) continue;
    fill(STYLE[k].color);
    doc.rect(bx, y, w, 5, "F");
    bx += w;
  }
  y += 10;
  let lx = M;
  font("helvetica", "normal", 9);
  for (const k of Object.keys(STYLE) as (keyof typeof STYLE)[]) {
    fill(STYLE[k].color);
    doc.circle(lx + 1.5, y - 1.2, 1.5, "F");
    color(INK);
    const t = `${STYLE[k].label} ${Math.round((sh[k] / allStyle) * 100)}%`;
    text(t, lx + 4.5, y);
    lx += doc.getTextWidth(t) + 12;
  }
  y += 6;
  font("helvetica", "italic", 10);
  color(hex("#45534f"));
  const sl = wrap(STYLE_LINE[top], CW);
  doc.text(sl, M, y);
  y += sl.length * lh() + 6;

  // ── Level by level ────────────────────────────────────────────────────────
  heading("Your five levels");
  for (const l of LEVELS) {
    const r = run.results.find((x) => x.level === l.n);
    const c = LEVEL_COLOR[l.n];
    const skill = r ? Object.values(r.skills)[0] : undefined;
    font("helvetica", "normal", 9.5);
    const body = wrap(r ? r.summary : finished ? "Not played in this run." : "Still ahead of you.", CW - 62);
    // (What they wrote is in "Your journal", below.)
    const log: string[] = [];
    font("helvetica", "normal", 8.5);
    const lesson = wrap(`Take with you: ${LESSON[l.n]}`, CW - 20);
    const ch = 17 + body.length * 4.6 + (log.length ? log.length * 4.3 + 2 : 0) + lesson.length * 4 + 3;
    ensure(ch + 4);
    fill(PAPER);
    stroke(LINE);
    doc.setLineWidth(0.3);
    doc.roundedRect(M, y, CW, ch, 2.5, 2.5, "FD");
    fill(c);
    doc.roundedRect(M, y, 2.2, ch, 1.1, 1.1, "F");
    // Number badge.
    doc.circle(M + 10, y + 8.5, 4.6, "F");
    font("times", "bold", 12);
    color(hex("#ffffff"));
    text(String(l.n), M + 10, y + 10.3, { align: "center" });
    font("times", "bold", 13);
    color(INK);
    text(l.name, M + 18, y + 8);
    const nameW = doc.getTextWidth(clean(l.name));
    font("helvetica", "normal", 8.5);
    color(MUTED);
    text(l.skill, M + 18, y + 12.6);
    if (r?.won) {
      font("helvetica", "bold", 7.5);
      fill(c);
      const ww = doc.getTextWidth("WON") + 6;
      doc.roundedRect(M + 18 + nameW + 3, y + 4.4, ww, 4.8, 2.4, 2.4, "F");
      color(hex("#ffffff"));
      text("WON", M + 18 + nameW + 6, y + 7.9);
    }
    // Skill bar and Heartwood chip on the right.
    const rx = M + CW - 52;
    font("helvetica", "bold", 7);
    color(MUTED);
    text("SKILL", rx, y + 6.5);
    fill(LINE);
    doc.roundedRect(rx, y + 8.2, 34, 3, 1.5, 1.5, "F");
    if (skill !== undefined) {
      fill(c);
      doc.roundedRect(rx, y + 8.2, Math.max(3, (skill / 100) * 34), 3, 1.5, 1.5, "F");
    }
    font("helvetica", "bold", 10);
    color(INK);
    text(skill !== undefined ? String(skill) : "–", rx + 38, y + 11);
    if (r?.heart) {
      font("helvetica", "normal", 7.5);
      color(MUTED);
      text(`Heartwood +${r.heart.gain}${r.heart.lost ? ` / Gloom -${r.heart.lost}` : ""}`, rx, y + 15.6);
    }
    let yy = y + 18;
    font("helvetica", "normal", 9.5);
    color(INK);
    doc.text(body, M + 18, yy);
    yy += body.length * 4.6;
    if (log.length) {
      font("helvetica", "italic", 9);
      color(hex("#45534f"));
      doc.text(log, M + 8, yy + 1);
      yy += log.length * 4.3 + 2;
    }
    font("helvetica", "normal", 8.5);
    color(c);
    doc.text(lesson, M + 8, yy + 0.5);
    y += ch + 4;
  }

  // ── Your journal ─────────────────────────────────────────────────────────
  // What the player wrote after each level, under the question they were asked.
  const journal = LEVELS.filter((l) => run.results.some((r) => r.level === l.n));
  if (journal.length) {
    y += 5;
    heading("Your journal", hex("#8A6BBE"));
    font("helvetica", "normal", 8.5);
    color(MUTED);
    text("In your own words: what you wrote in the Spore Log after each level.", M, y);
    y += 6;
    for (const l of journal) {
      const r = run.results.find((x) => x.level === l.n)!;
      font("helvetica", "bold", 9.5);
      const q = wrap(`Level ${l.n} · ${SPORE_LOG[l.n].question}`, CW - 8);
      font("times", "italic", 11);
      const a = wrap(r.reflection ? `“${r.reflection}”` : "Nothing written for this level.", CW - 8);
      const h = q.length * 4.4 + a.length * 5 + 7;
      ensure(h + 2);
      fill(PAPER);
      stroke(LINE);
      doc.setLineWidth(0.3);
      doc.roundedRect(M, y, CW, h, 2.5, 2.5, "FD");
      fill(LEVEL_COLOR[l.n]);
      doc.roundedRect(M, y, 1.6, h, 0.8, 0.8, "F");
      font("helvetica", "bold", 9.5);
      color(INK);
      doc.text(q, M + 5, y + 5.5);
      font("times", "italic", 11);
      color(r.reflection ? hex("#33413d") : MUTED);
      doc.text(a, M + 5, y + 5.5 + q.length * 4.4 + 1);
      y += h + 3;
    }
  }

  // ── What you learned ─────────────────────────────────────────────────────
  if (played) {
    y += 5;
    heading("What you learned", hex("#4caf7d"));
    for (const l of LEVELS.filter((x) => run.results.some((r) => r.level === x.n))) {
      font("helvetica", "normal", 9.5);
      const ls = wrap(LESSON[l.n], CW - 34);
      ensure(ls.length * 4.6 + 3);
      font("helvetica", "bold", 9);
      color(LEVEL_COLOR[l.n]);
      text(l.skill, M, y);
      font("helvetica", "normal", 9.5);
      color(INK);
      doc.text(ls, M + 34, y);
      y += ls.length * 4.6 + 2.5;
    }
  }

  // ── Badges ────────────────────────────────────────────────────────────────
  y += 5;
  heading("Badges");
  ensure(12);
  let cxp = M;
  font("helvetica", "bold", 8.5);
  for (const b of BADGES) {
    const got = earned.includes(b.id);
    const w = doc.getTextWidth(clean(b.id)) + 10;
    if (cxp + w > M + CW) {
      cxp = M;
      y += 10;
      ensure(10);
      font("helvetica", "bold", 8.5);
    }
    fill(got ? LEVEL_COLOR[b.level] : LINE);
    doc.roundedRect(cxp, y - 4.8, w, 7, 3.5, 3.5, "F");
    color(got ? hex("#ffffff") : MUTED);
    text(b.id, cxp + 5, y);
    cxp += w + 3;
  }
  y += 10;

  // ── Coach's summary ──────────────────────────────────────────────────────
  if (summary) {
    // On this page if there's room for the banner and a section, else on the next.
    y += 4;
    ensure(70);
    // A banner for the coach's words, with a few fireflies.
    fill(FOREST2);
    doc.roundedRect(M, y, CW, 20, 3, 3, "F");
    fill(AMBER);
    for (const [fx, fy, r] of [[150, 6, 0.8], [162, 13, 0.6], [171, 5, 0.9], [158, 16, 0.5]] as const)
      doc.circle(M + fx, y + fy, r, "F");
    font("times", "bold", 18);
    color(AMBER);
    text("Your coach's summary", M + 7, y + 9.5);
    font("helvetica", "normal", 8.5);
    color(hex("#bfd6d0"));
    text("Written by AI from every choice you made and what you wrote in your Spore Log.", M + 7, y + 15.5);
    y += 30;
    let section = 0;
    const accents = [AMBER, hex("#4caf7d"), hex("#8A6BBE"), hex("#3fa79b"), hex("#e8862a")];
    for (const b of blocksOf(summary)) {
      if (b.kind === "h") {
        y += 3;
        heading(b.text, accents[section++ % accents.length]);
        continue;
      }
      if (b.kind === "label") {
        // Keep a lead-in with the start of what it leads.
        ensure(20);
        font("helvetica", "bold", 10.5);
        color(INK);
        text(b.text, M, y + 1);
        y += 6;
        continue;
      }
      if (b.kind === "p") {
        font("helvetica", "normal", 10.5);
        const ls = wrap(b.text, CW);
        // Whole if it's short; a long one may run on to the next page, line by line.
        ensure(Math.min(ls.length, 4) * lh() + 2);
        for (const line of ls) {
          ensure(lh());
          // A new page resets the font: set it again.
          font("helvetica", "normal", 10.5);
          color(INK);
          doc.text(line, M, y);
          y += lh();
        }
        y += 3;
        continue;
      }
      font("helvetica", "normal", 10.5);
      const ls = wrap(b.text, CW - 7);
      ensure(ls.length * lh() + 1.5);
      font("helvetica", "normal", 10.5);
      const accent = accents[(section + accents.length - 1) % accents.length];
      if (b.n !== undefined) {
        font("helvetica", "bold", 10.5);
        color(accent);
        text(`${b.n}.`, M + 1, y);
        font("helvetica", "normal", 10.5);
      } else {
        fill(accent);
        doc.circle(M + 2, y - 1.3, 1.1, "F");
      }
      color(INK);
      doc.text(ls, M + 7, y);
      y += ls.length * lh() + 1.5;
    }
  }

  // ── Footers ───────────────────────────────────────────────────────────────
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    stroke(LINE);
    doc.setLineWidth(0.3);
    doc.line(M, H - 12, W - M, H - 12);
    font("helvetica", "normal", 7.5);
    color(MUTED);
    text("Tree of Life: The Trust Grove  ·  a MultipliersKraft leadership game", M, H - 7);
    text(`${p} / ${pages}`, W - M, H - 7, { align: "right" });
  }
  return doc;
}

/** Builds the PDF and saves it to the player's downloads. */
export async function downloadReport(run: Run, name: string, summary: string | null = null) {
  const doc = await reportPdf(run, name, summary);
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "player";
  doc.save(`tree-of-life-report-${slug}.pdf`);
}
