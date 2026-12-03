/**
 * Who is playing on this device: a name they chose and a random id, so the leaderboard can
 * keep one line per player. There is no login yet; when there is, its user's name and id
 * should replace these.
 */
export type Player = { id: string; name: string; email?: string };

const KEY = "aarohan.player.v1";

export function loadPlayer(): Player | null {
  try {
    const raw = localStorage.getItem(KEY);
    const p = raw ? (JSON.parse(raw) as Player) : null;
    return p?.id && p.name ? p : null;
  } catch {
    return null;
  }
}

export const cleanName = (name: string) =>
  name
     
    .replace(/[\u0000-\u001f<>]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 24);

const DEVICE_KEY = "aarohan.device.v1";
const COOKIE = "grove_player";

const newId = () =>
  `p_${(globalThis.crypto?.randomUUID?.() ?? `${Date.now()}${Math.random()}`).replace(/[^\w]/g, "").slice(0, 24)}`;

/**
 * This browser's player id, made once and kept, even before a name is chosen. It's also put in
 * the `grove_player` cookie, which is how the server knows who is playing until there's a login.
 */
export function deviceId(): string {
  let id = loadPlayer()?.id ?? null;
  try {
    id ??= localStorage.getItem(DEVICE_KEY);
    if (!id) {
      id = newId();
      localStorage.setItem(DEVICE_KEY, id);
    }
  } catch {
    id ??= newId();
  }
  document.cookie = `${COOKIE}=${id}; path=/; max-age=31536000; samesite=lax`;
  return id;
}

/** Saves the name (and email, when given), keeping the id this device already has. */
export function savePlayer(name: string, email?: string): Player {
  const old = loadPlayer();
  const id = old?.id ?? deviceId();
  const p: Player = { id, name: cleanName(name) || "Player", email: email ?? old?.email };
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable: the name lasts until the tab closes */
  }
  return p;
}

// ── Organisation ─────────────────────────────────────────────────────────────

export type Org = { code: string; name: string };
const ORG_KEY = "grove.org.v1";
const ORG_PENDING = "grove.org.pending";

/** The organisation this player joined, as last confirmed by the server. */
export function loadOrg(): Org | null {
  try {
    const o = JSON.parse(localStorage.getItem(ORG_KEY) ?? "null") as Org | null;
    return o?.code ? o : null;
  } catch {
    return null;
  }
}

export function saveOrg(o: Org | null) {
  try {
    if (o) localStorage.setItem(ORG_KEY, JSON.stringify(o));
    else localStorage.removeItem(ORG_KEY);
  } catch {
    /* storage unavailable */
  }
}

/**
 * A code from a join link (/grove?org=CODE), kept until it's used. Reading it also takes it out
 * of the address bar, so a shared screenshot or bookmark doesn't carry it on.
 */
export function orgCodeFromLink(): string | null {
  try {
    const url = new URL(window.location.href);
    const code = url.searchParams.get("org");
    if (code) {
      localStorage.setItem(ORG_PENDING, code);
      url.searchParams.delete("org");
      window.history.replaceState(null, "", url.toString());
    }
    return localStorage.getItem(ORG_PENDING);
  } catch {
    return null;
  }
}

export function clearPendingOrg() {
  try {
    localStorage.removeItem(ORG_PENDING);
  } catch {
    /* ignore */
  }
}

/**
 * Start over, completely: this browser forgets the player (name, organisation, id, saved run,
 * level history and break bonus) and becomes a new player on the server. For shared laptops in
 * a workshop, so the next person's play isn't counted as the last one's. Sound settings and the
 * cached game words stay.
 */
export function forgetPlayer() {
  const keys = [KEY, DEVICE_KEY, ORG_KEY, ORG_PENDING, "mycelia.run.v1", "aarohan.mycelia.v1", "aarohan.sprint.v1"];
  try {
    for (const k of keys) localStorage.removeItem(k);
    sessionStorage.removeItem("aarohan.sprint.ran");
    sessionStorage.removeItem("aarohan.sprint.growthClaimed");
  } catch {
    /* storage unavailable */
  }
  document.cookie = `${COOKIE}=; path=/; max-age=0; samesite=lax`;
}
