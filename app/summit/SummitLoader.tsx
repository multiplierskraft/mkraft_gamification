"use client";

/**
 * The Summit Window runs in the browser only (three.js, audio, local saves), so it loads without
 * server rendering, like the Grove.
 */
import dynamic from "next/dynamic";

const SummitApp = dynamic(() => import("@/components/summit/SummitApp"), {
  ssr: false,
  loading: () => (
    <div className="grid min-h-[100dvh] place-items-center bg-[#12161c] text-sm text-white/60">
      Setting up base camp…
    </div>
  ),
});

export default function SummitLoader() {
  return <SummitApp />;
}
