export function ContourField() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="blueprint absolute inset-0 opacity-60" />
      <div className="vignette absolute inset-0" />
      <svg
        className="absolute inset-x-0 bottom-0 h-[62%] w-full opacity-[0.22]"
        viewBox="0 0 1200 500"
        preserveAspectRatio="none"
        fill="none"
      >
        {Array.from({ length: 11 }).map((_, i) => {
          const o = i * 26;
          return (
            <path
              key={i}
              d={`M-40 ${470 - o} C 180 ${400 - o}, 300 ${300 - o}, 470 ${210 - o} S 760 ${
                60 - o
              }, 900 ${180 - o} S 1120 ${320 - o}, 1260 ${250 - o}`}
              stroke="var(--gold)"
              strokeWidth={i % 4 === 0 ? 1.1 : 0.5}
              strokeOpacity={0.5 - i * 0.03}
            />
          );
        })}
      </svg>
      <div
        className="absolute left-1/2 top-0 h-[420px] w-[820px] -translate-x-1/2 rounded-full blur-[120px]"
        style={{ background: "oklch(0.78 0.11 82 / 0.07)" }}
      />
    </div>
  );
}
