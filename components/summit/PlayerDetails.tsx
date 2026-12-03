/**
 * Before a mission starts: the player's name and email (required) and organisation code
 * (optional; fixed when they came with an invite link). The same details as the Grove asks for
 * (players and organisations are shared by every game), so whatever the player gave before is
 * filled in.
 */
import { ArrowRight, X } from "lucide-react";
import { useEffect, useState } from "react";

import { HudButton, useWorld } from "@/components/summit/meta";
import {
  checkOrgCode,
  knownDetails,
  submitDetails,
  type DetailsError,
} from "@/lib/game/details";
import {
  clearPendingOrg,
  loadOrg,
  loadPlayer,
  orgCodeFromLink,
} from "@/lib/game/player";
import { cn } from "@/lib/utils";

/** Does this player need the details screen before starting? */
export function needsDetails(): boolean {
  const p = loadPlayer();
  if (!p?.name || !p.email) return true;
  // Arrived with an organisation link for another organisation: confirm it.
  const link = orgCodeFromLink()?.toUpperCase();
  return Boolean(link && link !== loadOrg()?.code);
}

/** `first`: the opening screen of a visit, which can't be skipped. */
export function PlayerDetails({
  onDone,
  onCancel,
  first = false,
}: {
  onDone: () => void;
  onCancel: () => void;
  first?: boolean;
}) {
  const w = useWorld();
  const [name, setName] = useState(() => loadPlayer()?.name ?? "");
  const [email, setEmail] = useState(() => loadPlayer()?.email ?? "");
  const [linkCode] = useState(() => orgCodeFromLink()?.toUpperCase() ?? null);
  const [org, setOrg] = useState(() => linkCode ?? loadOrg()?.code ?? "");
  const [linkOrg, setLinkOrg] = useState<
    { code: string; name: string } | "bad" | null
  >(null);
  const [error, setError] = useState<DetailsError | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    void knownDetails().then((d) => {
      if (!live) return;
      setName((v) => v || d.name);
      setEmail((v) => v || d.email);
      if (!linkCode) setOrg((v) => v || d.org);
    });
    if (linkCode)
      void checkOrgCode(linkCode).then((found) => {
        if (!live) return;
        if (found === "unknown") {
          setLinkOrg("bad");
          setOrg("");
          setError({
            field: "org",
            text: "Your invite link's code isn't valid. Type the code from your facilitator.",
          });
        } else if (found !== "offline") setLinkOrg(found);
      });
    return () => {
      live = false;
    };
  }, [linkCode]);

  const locked = Boolean(linkCode) && linkOrg !== "bad";
  const ready = name.trim() && email.trim() && !busy;
  const submit = async () => {
    if (!ready) return;
    setBusy(true);
    setError(null);
    const bad = await submitDetails({ name, email, org });
    setBusy(false);
    if (bad) return setError(bad);
    clearPendingOrg();
    onDone();
  };
  const field = (bad: boolean) =>
    cn(
      "mt-1.5 w-full rounded-lg border bg-black/30 px-3.5 py-2.5 text-[0.98rem] text-ivory placeholder:text-muted-foreground focus:outline-none",
      bad ? "border-fall/70" : "border-white/15 focus:border-gold/70",
    );

  return (
    <div
      className="fixed inset-0 z-[70] grid place-items-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="Your details"
    >
      <form
        className="hud-panel relative w-full max-w-md rounded-2xl p-6"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {!first && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            className="absolute right-4 top-4 rounded-full p-1 text-muted-foreground hover:text-ivory"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        <div className="eyebrow text-gold-soft">
          {first
            ? `Welcome to ${w.title}`
            : `Before the ${w.kind.toLowerCase()} begins`}
        </div>
        <h2 className="mt-1 font-display text-3xl leading-tight text-ivory">
          Who&apos;s in command?
        </h2>
        <p className="mt-2 text-[0.9rem] leading-relaxed text-ivory/75">
          Your name goes on the leaderboard and your report. Your facilitator
          uses your email to find your results.
        </p>

        <label
          className="mt-4 block text-[0.82rem] text-ivory/80"
          htmlFor="pd-name"
        >
          Your name
        </label>
        <input
          id="pd-name"
          autoFocus
          required
          maxLength={24}
          autoComplete="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Your name"
          aria-invalid={error?.field === "name"}
          className={field(error?.field === "name")}
        />

        <label
          className="mt-3 block text-[0.82rem] text-ivory/80"
          htmlFor="pd-email"
        >
          Email
        </label>
        <input
          id="pd-email"
          type="email"
          required
          maxLength={254}
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (error?.field === "email") setError(null);
          }}
          placeholder="name@company.com"
          aria-invalid={error?.field === "email"}
          className={field(error?.field === "email")}
        />

        <label
          className="mt-3 block text-[0.82rem] text-ivory/80"
          htmlFor="pd-org"
        >
          Organisation code{" "}
          {!locked && <span className="text-muted-foreground">(optional)</span>}
        </label>
        <input
          id="pd-org"
          maxLength={24}
          autoComplete="off"
          spellCheck={false}
          readOnly={locked}
          value={org}
          onChange={(e) => {
            if (locked) return;
            setOrg(e.target.value.toUpperCase());
            if (error?.field === "org") setError(null);
          }}
          placeholder="e.g. ACME-24"
          aria-invalid={error?.field === "org"}
          className={cn(
            field(error?.field === "org"),
            "font-mono tracking-wider",
            locked && "cursor-not-allowed opacity-80",
          )}
        />
        <p className="mt-1.5 text-[0.78rem] text-muted-foreground">
          {locked
            ? `From your invite link${linkOrg && typeof linkOrg === "object" ? `: you're joining ${linkOrg.name}.` : "."}`
            : "From your facilitator or invite link. Leave it blank if you don't have one."}
        </p>

        {error && (
          <p role="alert" className="mt-3 text-[0.86rem] text-fall">
            {error.text}
          </p>
        )}

        <HudButton
          type="submit"
          sound="open"
          disabled={!ready}
          className="mt-5 flex w-full items-center justify-center gap-2 rounded-full border border-gold bg-gold/90 px-6 py-3 text-background hover:bg-gold disabled:border-white/15 disabled:bg-white/10 disabled:text-muted-foreground"
        >
          <span className="hud-label text-sm font-semibold">
            {busy ? "Checking…" : first ? "Continue" : "Start the mission"}
          </span>
          <ArrowRight className="h-4 w-4" />
        </HudButton>
      </form>
    </div>
  );
}
