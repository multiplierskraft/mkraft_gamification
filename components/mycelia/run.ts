/**
 * The run's rules live in the shared engine (engine/grove/run.ts) so the server can use them.
 * This file adds the browser storage the Grove uses until runs are kept on the server.
 */
import type { Run } from "@/engine/grove/run";

export * from "@/engine/grove/run";

const KEY = "mycelia.run.v1";

export function loadRun(): Run | null {
  try {
    const raw = localStorage.getItem(KEY);
    const r = raw ? (JSON.parse(raw) as Run) : null;
    return r?.version === 1 ? r : null;
  } catch {
    return null;
  }
}

export function saveRun(r: Run) {
  try {
    localStorage.setItem(KEY, JSON.stringify(r));
  } catch {
    /* storage unavailable: the run lasts until the tab closes */
  }
}

export function clearRun() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
