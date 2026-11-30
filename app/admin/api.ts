/**
 * The admin screen's link to /api/admin. The token lives in this tab's sessionStorage only, and
 * goes with every request as a Bearer header.
 */
import { useCallback, useEffect, useState } from "react";

const KEY = "grove.admin.token";

export const tokenStore = {
  get: () => (typeof window === "undefined" ? null : sessionStorage.getItem(KEY)),
  set: (t: string) => sessionStorage.setItem(KEY, t),
  clear: () => sessionStorage.removeItem(KEY),
};

export class AdminError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: string[],
  ) {
    super(message);
  }
}

/** Calls the admin API. A 401 signs out (the page listens for it). */
export async function adminApi<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api/admin${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${tokenStore.get() ?? ""}`,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 401) window.dispatchEvent(new Event("grove-admin-signout"));
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const d = data as { error?: string; errors?: string[] } | null;
    throw new AdminError(res.status, d?.error ?? `The server answered ${res.status}.`, d?.errors);
  }
  return data as T;
}

/** Downloads a file from the admin API (with the token), e.g. the CSV export. */
export async function adminDownload(path: string, filename: string) {
  const res = await fetch(`/api/admin${path}`, {
    headers: { Authorization: `Bearer ${tokenStore.get() ?? ""}` },
  });
  if (!res.ok) throw new AdminError(res.status, `The server answered ${res.status}.`);
  saveBlob(await res.blob(), filename);
}

export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export const saveJson = (data: unknown, filename: string) =>
  saveBlob(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }), filename);

/**
 * Loads `path` whenever it changes (or `reload()` is called). `data` is null while loading,
 * so no state is set synchronously inside the effect.
 */
export function useAdmin<T>(path: string | null) {
  const [state, setState] = useState<{ key: string; data: T | null; error: string | null }>({
    key: "",
    data: null,
    error: null,
  });
  const [tick, setTick] = useState(0);
  const key = `${path}#${tick}`;
  useEffect(() => {
    if (!path) return;
    let live = true;
    adminApi<T>("GET", path)
      .then((data) => live && setState({ key, data, error: null }))
      .catch((e: Error) => live && setState({ key, data: null, error: e.message }));
    return () => {
      live = false;
    };
  }, [path, key]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  const fresh = state.key === key;
  return {
    data: fresh ? state.data : null,
    // Keep showing the last data while a reload is on its way.
    last: state.data,
    error: fresh ? state.error : null,
    loading: !fresh,
    reload,
  };
}
