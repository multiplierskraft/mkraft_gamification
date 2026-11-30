import Link from "next/link";

/** Stand-in for a page the Grove links to that hasn't moved from the original app yet. */
export function NotMigrated({ name }: { name: string }) {
  return (
    <main className="grid min-h-[100dvh] place-items-center bg-[#0B2B2B] p-6 text-center text-[#F7F3E8]">
      <div className="max-w-sm space-y-4">
        <h1 className="text-2xl" style={{ fontFamily: "var(--font-fraunces), Georgia, serif" }}>
          {name}
        </h1>
        <p className="text-sm text-[#F7F3E8]/70">This part hasn&apos;t moved to the new app yet.</p>
        <Link href="/grove" className="inline-block rounded-full border border-white/25 px-5 py-2 text-sm hover:bg-white/10">
          Back to the Grove
        </Link>
      </div>
    </main>
  );
}
