import Link from "next/link";

import { BrandLogo } from "@/components/Brand";

const GAMES = [
  {
    href: "/grove",
    name: "Tree of Life: The Trust Grove",
    text: "Lead a grove of mushrooms to wake the Heartwood. Five levels of leadership practice.",
  },
  {
    href: "/summit",
    name: "The Summit Window",
    text: "Lead five climbers up Mt. Kaelen in five days, before the weather turns. A decision-card simulation where every call echoes.",
  },
  {
    href: "/orbit",
    name: "Orbital Horizon",
    text: "Command a damaged research ship forty-one days from Earth. Four crew, five days, and each one knows something the others don't.",
  },
];

export default function Home() {
  return (
    <main className="mx-auto flex min-h-[100dvh] max-w-3xl flex-col justify-center gap-8 p-8">
      <BrandLogo className="h-auto w-56" priority />
      <h1 className="text-3xl" style={{ fontFamily: "var(--font-fraunces), Georgia, serif" }}>
        Leadership games
      </h1>
      <ul className="grid gap-4">
        {GAMES.map((g) => (
          <li key={g.href}>
            <Link
              href={g.href}
              className="block rounded-2xl border border-white/15 p-5 transition-colors hover:bg-white/5"
            >
              <span className="block text-lg font-semibold">{g.name}</span>
              <span className="mt-1 block text-sm text-white/65">{g.text}</span>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
