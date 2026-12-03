/**
 * The player's details, asked by every game before it starts: name and email (required) and an
 * organisation code (optional; set and fixed when the player came with an invite link). Players
 * and organisations are shared by the three games, so details given in one are already there in
 * the others (same browser, same server player).
 */
import { cleanName, deviceId, loadOrg, loadPlayer, saveOrg, savePlayer, type Org } from "./player";

export const cleanEmail = (email: string) => {
  const e = email.trim().toLowerCase().slice(0, 254);
  return /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/.test(e) ? e : "";
};

/** Has this browser the required details (name and email)? */
export function detailsComplete(): boolean {
  const p = loadPlayer();
  return Boolean(p?.name && p.email);
}

/** What the form starts with: this browser's details, else the server's. */
export async function knownDetails(): Promise<{ name: string; email: string; org: string }> {
  const p = loadPlayer();
  const local = { name: p?.name ?? "", email: p?.email ?? "", org: loadOrg()?.code ?? "" };
  if (local.name && local.email && local.org) return local;
  try {
    deviceId();
    const res = await fetch("/api/me", { credentials: "same-origin" });
    if (res.ok) {
      const me = (await res.json()) as { displayName?: string; email?: string | null; org?: Org | null };
      return {
        name: local.name || (me.displayName && me.displayName !== "Player" ? me.displayName : ""),
        email: local.email || me.email || "",
        org: local.org || me.org?.code || "",
      };
    }
  } catch {
    /* offline */
  }
  return local;
}

/** An organisation by its code, "unknown", or "offline" (no server to ask). */
export async function checkOrgCode(code: string): Promise<Org | "unknown" | "offline"> {
  try {
    const res = await fetch(`/api/orgs?code=${encodeURIComponent(code)}`, { credentials: "same-origin" });
    if (res.status === 200) return (await res.json()) as Org;
    if (res.status === 404) return "unknown";
  } catch {
    /* offline */
  }
  return "offline";
}

export type DetailsError = { field: "name" | "email" | "org"; text: string };

/**
 * Checks and saves the details: on the server (when there is one) and in this browser.
 * Resolves with null when saved, or the field to fix and why.
 */
export async function submitDetails(input: { name: string; email: string; org: string }): Promise<DetailsError | null> {
  const name = cleanName(input.name);
  const email = cleanEmail(input.email);
  const code = input.org.trim().toUpperCase();
  if (!name) return { field: "name", text: "Type your name." };
  if (!email) return { field: "email", text: "Type a valid email address, e.g. name@company.com." };
  // No code: no organisation (it's optional). A code must be one we know.
  const found = code ? await checkOrgCode(code) : null;
  if (found === "unknown")
    return { field: "org", text: "We don't know that code. Check it with your facilitator, or leave it blank." };
  let org: Org | null = !code ? null : found === "offline" ? { code, name: code } : found;
  const offline = found === "offline";
  if (!offline) {
    try {
      deviceId();
      const res = await fetch("/api/me", {
        method: "PATCH",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, orgCode: org?.code ?? "" }),
      });
      if (res.status === 400) return { field: "email", text: "That email address doesn't look right." };
      if (res.status === 404) return { field: "org", text: "We don't know that code. Check it with your facilitator." };
      if (res.ok) {
        const r = (await res.json()) as { org?: Org };
        if (r.org) org = r.org;
      }
    } catch {
      /* offline: kept in this browser for now */
    }
  }
  savePlayer(name, email);
  saveOrg(org);
  return null;
}
