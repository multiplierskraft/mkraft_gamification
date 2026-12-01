import { lazy, Suspense } from "react";

import { useWorld } from "./meta";

// The 3D stages (and three.js with them) load only when a mission is on screen,
// and only the one stage that mission uses.
const Mountain3D = lazy(() =>
  import("@/components/summit/Mountain3D").then((m) => ({ default: m.Mountain3D })),
);
// The Workplace tower and the Space route stay in the original app until those worlds move
// across; each would lazy-load here beside the mountain.

type SceneProps = {
  level: number;
  progress?: number;
  pressure?: number;
  className?: string;
  cinematic?: boolean;
  showLabels?: boolean;
};

export function WorldScene(props: SceneProps) {
  return (
    <Suspense fallback={<div aria-hidden className={props.className} />}>
      <Scene {...props} />
    </Suspense>
  );
}

/** Renders the active world's 3D stage. Only the mountain (Expedition) has moved across. */
function Scene({
  level,
  progress = 0,
  pressure = 0,
  className,
  cinematic,
  showLabels,
}: SceneProps) {
  const w = useWorld();
  return (
    <Mountain3D
      camp={level}
      legProgress={progress}
      weather={pressure}
      labels={w.stageLabels}
      className={className}
      cinematic={cinematic}
      showLabels={showLabels}
    />
  );
}
