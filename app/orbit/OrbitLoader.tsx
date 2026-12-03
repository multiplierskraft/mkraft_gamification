"use client";

/**
 * Orbital Horizon runs in the browser only (three.js, audio, local saves), so it loads without
 * server rendering, like the Summit Window it shares its engine and screens with.
 */
import dynamic from "next/dynamic";

import { ORBIT_SPLASH, Splash } from "@/components/Splash";

const SummitApp = dynamic(() => import("@/components/summit/SummitApp"), {
  ssr: false,
  loading: () => (
    <div className="grid min-h-[100dvh] place-items-center bg-[#0b0f1a] text-sm text-white/60">
      Powering up the command deck…
    </div>
  ),
});

export default function OrbitLoader() {
  return (
    <>
      <SummitApp world="space" />
      <Splash theme={ORBIT_SPLASH} />
    </>
  );
}
