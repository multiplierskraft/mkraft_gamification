import { useEffect, useRef, useState } from "react";

import type { Live } from "./GroveWorld";
import { LEVEL_NAMES } from "./levelNames";
import { PATHS, REGIONS, WORLD_R, regionAt, type Region } from "./map";
import { C } from "./palette";

const SIZE = 140;
const SCALE = (SIZE / 2 - 6) / WORLD_R;

/**
 * A small map of the forest, north up: the paths, the regions (locked ones greyed), you, and
 * the place you're heading. Drawn straight onto a canvas every frame, outside React.
 */
export function Minimap({
  live,
  goal,
  opened,
}: {
  live: React.RefObject<Live>;
  goal: { x: number; z: number; label: string } | null;
  opened: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const goalText = useRef<HTMLDivElement>(null);
  const goalRef = useRef(goal);
  goalRef.current = goal;
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.current!.width = SIZE * dpr;
    canvas.current!.height = SIZE * dpr;
    ctx.scale(dpr, dpr);
    const X = (x: number) => SIZE / 2 + x * SCALE;
    const Y = (z: number) => SIZE / 2 + z * SCALE;
    let raf = 0;
    const draw = () => {
      raf = requestAnimationFrame(draw);
      const l = live.current;
      if (!l) return;
      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.save();
      ctx.beginPath();
      ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 2, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(6,22,20,0.82)";
      ctx.fill();
      ctx.clip();
      ctx.strokeStyle = "rgba(196,170,110,0.65)";
      ctx.lineWidth = 2;
      for (const p of PATHS) {
        ctx.beginPath();
        p.pts.forEach(([x, z], i) => (i ? ctx.lineTo(X(x), Y(z)) : ctx.moveTo(X(x), Y(z))));
        ctx.stroke();
      }
      for (const r of REGIONS) {
        const open = r.opens <= opened;
        ctx.beginPath();
        ctx.arc(X(r.x), Y(r.z), r.r * SCALE, 0, Math.PI * 2);
        ctx.fillStyle = open ? "rgba(76,122,76,0.45)" : "rgba(120,120,130,0.25)";
        ctx.fill();
        ctx.strokeStyle = open ? "rgba(127,209,163,0.7)" : "rgba(200,200,210,0.35)";
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      // The Heartwood.
      ctx.beginPath();
      ctx.arc(X(0), Y(0), 3, 0, Math.PI * 2);
      ctx.fillStyle = C.amber;
      ctx.fill();
      const g = goalRef.current;
      if (g) {
        const pulse = 3.5 + Math.sin(performance.now() / 250) * 1.2;
        ctx.beginPath();
        ctx.arc(X(g.x), Y(g.z), pulse, 0, Math.PI * 2);
        ctx.strokeStyle = C.ivory;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      // You: an arrow pointing the way you face.
      ctx.save();
      ctx.translate(X(l.player.x), Y(l.player.z));
      ctx.rotate(-l.facing + Math.PI);
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(4.5, 5);
      ctx.lineTo(0, 2.5);
      ctx.lineTo(-4.5, 5);
      ctx.closePath();
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.restore();
      ctx.restore();
      if (goalText.current) {
        goalText.current.textContent = g
          ? `${g.label} · ${Math.round(Math.hypot(g.x - l.player.x, g.z - l.player.z))} m`
          : (regionAt(l.player.x, l.player.z)?.name ?? "The forest");
      }
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [live, opened]);
  return (
    <div className="flex flex-col items-center gap-1">
      <canvas
        ref={canvas}
        style={{ width: SIZE, height: SIZE }}
        className="rounded-full shadow-lg"
        aria-label="Map of the forest"
      />
      <div
        ref={goalText}
        className="max-w-[200px] truncate rounded-full border border-white/10 bg-black/50 px-3 py-0.5 text-center text-[0.75rem] text-white/85 backdrop-blur-md"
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
