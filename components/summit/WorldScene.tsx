import { lazy, Suspense } from "react";

import { useWorld } from "./meta";

// The 3D stages (and three.js with them) load only when a mission is on screen,
// and only the one stage that mission uses.
const Mountain3D = lazy(() =>
  import("@/components/summit/Mountain3D").then((m) => ({ default: m.Mountain3D })),
);
const Space3D = lazy(() =>
  import("@/components/summit/Space3D").then((m) => ({ default: m.Space3D })),
);
// The Workplace tower stays in the original app until that world moves across.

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

/** Renders the active world's 3D stage: mountain (Expedition) or starship route (Space). */
function Scene({
  level,
  progress = 0,
  pressure = 0,
  className,
  cinematic,
  showLabels,
}: SceneProps) {
  const w = useWorld();
  if (w.visual === "space")
    return (
      <Space3D
        level={level}
        progress={progress}
        pressure={pressure}
        labels={w.stageLabels}
        className={className}
        cinematic={cinematic}
        showLabels={showLabels}
      />
    );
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
