"use client";

import dynamic from "next/dynamic";

import { GROVE_SPLASH, Splash } from "@/components/Splash";

/** Shown while the three.js chunk downloads. */
function Growing() {
  return (
    <div className="grid h-[100dvh] place-items-center bg-[#0B2B2B] text-sm text-[#F7F3E8]/70">
      Growing the grove…
    </div>
  );
}

// three.js needs a browser: load the grove only on the client, in its own chunk.
const GroveScene = dynamic(() => import("@/components/mycelia/GroveScene"), {
  ssr: false,
  loading: Growing,
});

export function GroveLoader() {
  return (
    <>
      <GroveScene />
      <Splash theme={GROVE_SPLASH} />
    </>
  );
}
