import { Maximize2, Minimize2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { cn as cx } from "@/lib/utils";

import { CAST } from "./cast";
import type { CastView, Live } from "./GroveWorld";
import { castRules, type CastId } from "./level1";
import { LEVEL_NAMES } from "./levelNames";
import { PATHS, REGIONS, WORLD_R, regionAt, type Region } from "./map";
import { C } from "./palette";

/** The map's size, small in the corner (smaller on short screens) and opened up. */
const small = () => (typeof window !== "undefined" && window.innerHeight < 760 ? 108 : 140);
const big_ = () => (typeof window !== "undefined" ? Math.min(380, window.innerHeight - 150) : 380);

/** Each mushroom's colour on the map: its cap. */
const DOT: Record<CastId, string> = Object.fromEntries(CAST.map((c) => [c.id, c.look.cap])) as Record<
  CastId,
  string
>;

/**
 * A map of the forest, north up: the paths, the regions (locked ones greyed), the mushrooms
 * (once found), you, and the place you're heading. Click to open it up, with names; click again
 * or press Escape to shrink it. Drawn straight onto a canvas every frame, outside React.
 */
export function Minimap({
  live,
  goal,
  opened,
  cast,
}: {
  live: React.RefObject<Live>;
  goal: { x: number; z: number; label: string } | null;
  opened: number;
  /** How each mushroom looks now: hidden ones aren't shown. */
  cast?: Record<CastId, CastView>;
}) {
  const [big, setBig] = useState(false);
  const SIZE = big ? big_() : small();
  const SCALE = (SIZE / 2 - 6) / WORLD_R;
  const canvas = useRef<HTMLCanvasElement>(null);
  const goalText = useRef<HTMLDivElement>(null);
  const goalRef = useRef(goal);
  goalRef.current = goal;
  const castRef = useRef(cast);
  castRef.current = cast;
  useEffect(() => {
    if (!big) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && setBig(false);
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [big]);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.current!.width = SIZE * dpr;
    canvas.current!.height = SIZE * dpr;
    ctx.scale(dpr, dpr);
    // The view: the small map shows the whole forest; the big one zooms in on you and the
    // mushrooms around you, following you as you walk.
    const view = { cx: 0, cz: 0, s: SCALE, fresh: true };
    const X = (x: number) => SIZE / 2 + (x - view.cx) * view.s;
    const Y = (z: number) => SIZE / 2 + (z - view.cz) * view.s;
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const l = live.current;
      if (!l) return;
      const views = castRef.current;
      const shown = CAST.filter((c) => l.spots?.[c.id] && !views?.[c.id]?.hidden);
      if (big) {
        // Fit you, the mushrooms you can see (and where you're heading, if it's nearby).
        const near = (x: number, z: number) => Math.hypot(x - l.player.x, z - l.player.z) < 30;
        const pts: [number, number][] = [
          [l.player.x, l.player.z],
          ...shown.filter((c) => near(l.spots[c.id].x, l.spots[c.id].z)).map((c) => [l.spots[c.id].x, l.spots[c.id].z] as [number, number]),
        ];
        const g0 = goalRef.current;
        if (g0 && near(g0.x, g0.z)) pts.push([g0.x, g0.z]);
        const xs = pts.map((p) => p[0]);
        const zs = pts.map((p) => p[1]);
        const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
        const cz = (Math.min(...zs) + Math.max(...zs)) / 2;
        const half = Math.max(14, (Math.max(...xs) - Math.min(...xs)) / 2, (Math.max(...zs) - Math.min(...zs)) / 2) + 5;
        const want = (SIZE / 2 - 18) / half;
        // Straight there when the map opens; after that it glides as you walk.
        const k = view.fresh ? 1 : 0.12;
        view.fresh = false;
        view.cx += (cx - view.cx) * k;
        view.cz += (cz - view.cz) * k;
        view.s += (want - view.s) * k;
      } else {
        view.cx = 0;
        view.cz = 0;
        view.s = SCALE;
      }
      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.save();
      ctx.beginPath();
      if (big) ctx.roundRect(1, 1, SIZE - 2, SIZE - 2, 18);
      else ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 2, 0, Math.PI * 2);
      ctx.fillStyle = big ? "rgba(6,22,20,0.97)" : "rgba(6,22,20,0.82)";
      ctx.fill();
      ctx.clip();
      ctx.strokeStyle = "rgba(196,170,110,0.65)";
      ctx.lineWidth = big ? 3 : 2;
      for (const p of PATHS) {
        ctx.beginPath();
        p.pts.forEach(([x, z], i) => (i ? ctx.lineTo(X(x), Y(z)) : ctx.moveTo(X(x), Y(z))));
        ctx.stroke();
      }
      for (const r of REGIONS) {
        const open = r.opens <= opened;
        ctx.beginPath();
        ctx.arc(X(r.x), Y(r.z), r.r * view.s, 0, Math.PI * 2);
        ctx.fillStyle = open ? "rgba(76,122,76,0.45)" : "rgba(120,120,130,0.25)";
        ctx.fill();
        ctx.strokeStyle = open ? "rgba(127,209,163,0.7)" : "rgba(200,200,210,0.35)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      // The Heartwood.
      ctx.beginPath();
      ctx.arc(X(0), Y(0), big ? 6 : 3, 0, Math.PI * 2);
      ctx.fillStyle = C.amber;
      ctx.fill();
      const g = goalRef.current;
      if (g) {
        const pulse = (big ? 7 : 3.5) + Math.sin(performance.now() / 250) * 1.2;
        ctx.beginPath();
        ctx.arc(X(g.x), Y(g.z), pulse, 0, Math.PI * 2);
        ctx.strokeStyle = C.ivory;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      // The mushrooms, once found: a dot in each one's cap colour.
      const r = big ? 7 : 3.6;
      for (const c of shown) {
        const at = l.spots[c.id];
        ctx.beginPath();
        ctx.arc(X(at.x), Y(at.z), r, 0, Math.PI * 2);
        ctx.fillStyle = DOT[c.id];
        ctx.fill();
        ctx.lineWidth = big ? 2 : 1.5;
        ctx.strokeStyle = views?.[c.id]?.done ? "#7fd1a3" : "rgba(255,255,255,0.85)";
        ctx.stroke();
      }
      // You: an arrow pointing the way you face.
      ctx.save();
      ctx.translate(X(l.player.x), Y(l.player.z));
      ctx.rotate(-l.facing + Math.PI);
      if (big) ctx.scale(1.6, 1.6);
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(4.5, 5);
      ctx.lineTo(0, 2.5);
      ctx.lineTo(-4.5, 5);
      ctx.closePath();
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.restore();
      // Names on the big map: each in the first free place around its dot (above, below, right,
      // left, then further out), so no two ever overlap or cover a dot.
      if (big) {
        ctx.font = "600 13px var(--font-barlow), system-ui, sans-serif";
        ctx.textBaseline = "middle";
        type Box = { x: number; y: number; w: number; h: number };
        const taken: Box[] = [
          ...shown.map((c) => ({ x: X(l.spots[c.id].x) - r - 2, y: Y(l.spots[c.id].z) - r - 2, w: 2 * r + 4, h: 2 * r + 4 })),
          { x: X(l.player.x) - 11, y: Y(l.player.z) - 11, w: 22, h: 22 },
        ];
        const hit = (a: Box) =>
          a.x < 4 || a.y < 4 || a.x + a.w > SIZE - 4 || a.y + a.h > SIZE - 4 ||
          taken.some((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h);
        for (const c of shown) {
          const name = castRules(c.id).name;
          const w = ctx.measureText(name).width + 10;
          const h = 18;
          const px = X(l.spots[c.id].x);
          const py = Y(l.spots[c.id].z);
          const gap = r + 4;
          const tries: [number, number][] = [];
          for (const k of [0, 1, 2]) {
            const d = gap + k * 14;
            tries.push([px - w / 2, py - d - h], [px - w / 2, py + d], [px + d, py - h / 2], [px - d - w, py - h / 2]);
            tries.push([px + d * 0.7, py - d * 0.7 - h], [px - d * 0.7 - w, py - d * 0.7 - h], [px + d * 0.7, py + d * 0.7], [px - d * 0.7 - w, py + d * 0.7]);
          }
          const spot = tries.map(([x, y]) => ({ x, y, w, h })).find((b) => !hit(b)) ?? { x: px - w / 2, y: py - gap - h, w, h };
          taken.push(spot);
          // A thin line back to the dot when the name had to move away from it.
          const lx = Math.max(spot.x, Math.min(px, spot.x + w));
          const ly = Math.max(spot.y, Math.min(py, spot.y + h));
          if (Math.hypot(lx - px, ly - py) > gap + 6) {
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(lx, ly);
            ctx.strokeStyle = "rgba(247,243,232,0.45)";
            ctx.lineWidth = 1;
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.roundRect(spot.x, spot.y, w, h, 9);
          ctx.fillStyle = "rgba(0,0,0,0.72)";
          ctx.fill();
          ctx.strokeStyle = DOT[c.id];
          ctx.lineWidth = 1.5;
          ctx.stroke();
          ctx.fillStyle = "#f7f3e8";
          ctx.textAlign = "center";
          ctx.fillText(name, spot.x + w / 2, spot.y + h / 2 + 0.5);
        }
      }
      ctx.restore();
      if (goalText.current) {
        goalText.current.textContent = g
          ? `${g.label} · ${Math.round(Math.hypot(g.x - l.player.x, g.z - l.player.z))} m`
          : (regionAt(l.player.x, l.player.z)?.name ?? "The forest");
      }
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [live, opened, SIZE, SCALE, big]);
  return (
    <div className="pointer-events-auto flex flex-col items-center gap-1">
      <button
        type="button"
        onClick={() => setBig((b) => !b)}
        className={cx(
          "group relative transition-[width,height] duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F2B84B]",
          big ? "rounded-[18px] shadow-2xl ring-1 ring-white/15" : "rounded-full",
        )}
        style={{ width: SIZE, height: SIZE }}
        aria-label={big ? "Shrink the map" : "Open the map"}
        aria-expanded={big}
        title={big ? "Shrink the map (Esc)" : "Open the map"}
      >
        <canvas ref={canvas} style={{ width: SIZE, height: SIZE }} className={big ? "rounded-[18px]" : "rounded-full shadow-lg"} aria-hidden />
        <span className="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full border border-white/20 bg-black/60 text-white/80 opacity-80 group-hover:opacity-100">
          {big ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </span>
        {big && (
          <span className="absolute bottom-2 left-2 flex items-center gap-3 rounded-full bg-black/60 px-2.5 py-1 text-[11px] text-white/75">
            <span className="flex items-center gap-1">
              <span className="inline-block h-0 w-0 border-x-[4px] border-b-[7px] border-x-transparent border-b-white" /> You
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-full border border-[#7fd1a3]" /> Spoken with
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block h-2 w-2 rounded-full bg-[#F2B84B]" /> Heartwood
            </span>
          </span>
        )}
      </button>
      <div
        ref={goalText}
        className="max-w-[240px] truncate rounded-full border border-white/10 bg-black/50 px-3 py-0.5 text-center text-[0.75rem] text-white/85 backdrop-blur-md"
      />
    </div>
  );
}

/**
 * When you walk into a region its name and story appear for a moment; when you walk up to a
 * closed one it tells you when it opens.
 */
export function RegionBanner({ live }: { live: React.RefObject<Live> }) {
  const [shown, setShown] = useState<{ title: string; text: string; key: number } | null>(null);
  const last = useRef<string | null>("glade");
  useEffect(() => {
    let hide: ReturnType<typeof setTimeout> | undefined;
    const id = setInterval(() => {
      const l = live.current;
      if (!l) return;
      const inside = regionAt(l.player.x, l.player.z);
      const near: Region | undefined = REGIONS.find(
        (r) => r.opens > l.opened && Math.hypot(l.player.x - r.x, l.player.z - r.z) < r.r + 5,
      );
      const key = near ? `locked-${near.id}` : (inside?.id ?? "wild");
      if (key === last.current) return;
      last.current = key;
      const show = near
        ? {
            title: `${near.name} — closed`,
            text: `The thorns part after you finish Level ${near.opens - 1}: ${LEVEL_NAMES[near.opens - 2]}.`,
          }
        : inside
          ? { title: inside.name, text: inside.blurb }
          : null;
      if (!show) return;
      setShown({ ...show, key: Date.now() });
      clearTimeout(hide);
      hide = setTimeout(() => setShown(null), 4200);
    }, 300);
    return () => {
      clearInterval(id);
      clearTimeout(hide);
    };
  }, [live]);
  if (!shown) return null;
  return (
    <div className="pointer-events-none absolute inset-x-0 top-24 z-10 flex justify-center px-4">
      <div
        key={shown.key}
        className="animate-rise-in max-w-md rounded-2xl border border-white/10 bg-black/50 px-5 py-3 text-center backdrop-blur-md"
        style={{ color: C.ivory }}
      >
        <div className="text-lg font-semibold">{shown.title}</div>
        <div className="text-[0.85rem] text-white/75">{shown.text}</div>
      </div>
    </div>
  );
}
