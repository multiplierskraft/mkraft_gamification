"use client";

/**
 * The Organisations tab: create an organisation, get its code and join link, and see how many
 * of its people have played. Also the organisation picker the Players and Runs tabs filter by.
 */
import { useState } from "react";

import { adminApi, useAdmin } from "./api";
import { Button, Card, Loading, Table, Td, cx, inputCls, when } from "./ui";

export type OrgRow = {
  id: number;
  code: string;
  name: string;
  createdAt: string;
  players: number;
  runs: number;
  finished: number;
};

type GameId = "grove" | "summit" | "orbit";
const GAME_PATH: Record<GameId, string> = { grove: "/grove", summit: "/summit", orbit: "/orbit" };

/** The join link for one game: the code fills itself in on that game's details screen. */
const linkFor = (code: string, game: GameId) =>
  `${typeof window === "undefined" ? "" : window.location.origin}${GAME_PATH[game]}?org=${code}`;

/**
 * Organisations are shared by every game (one code works in all three); the numbers and the
 * join link are for the game picked at the top of the admin screen.
 */
export function Orgs({ game = "grove", showRuns }: { game?: GameId; showRuns: (orgId: number) => void }) {
  const { data, error, reload } = useAdmin<OrgRow[]>(`/orgs?game=${game}`);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const create = async () => {
    setMsg(null);
    try {
      const o = await adminApi<OrgRow>("POST", "/orgs", { name: name.trim(), code: code.trim() || undefined });
      setName("");
      setCode("");
      setMsg({ ok: true, text: `Created ${o.name}: code ${o.code}. Share the link below with its players.` });
      reload();
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    }
  };
  const rename = async (o: OrgRow) => {
    const n = window.prompt(`New name for ${o.name} (the code ${o.code} stays):`, o.name);
    if (!n || n === o.name) return;
    await adminApi("PATCH", `/orgs/${o.id}`, { name: n }).catch((e: Error) => window.alert(e.message));
    reload();
  };
  const copy = async (o: OrgRow) => {
    await navigator.clipboard.writeText(linkFor(o.code, game));
    setCopied(o.code);
    setTimeout(() => setCopied((c) => (c === o.code ? null : c)), 2000);
  };
  return (
    <div className="space-y-5">
      <Card title="New organisation">
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void create();
          }}
        >
          <input
            className={cx(inputCls, "min-w-[16rem] flex-1")}
            placeholder="Name, e.g. Acme Corp — Leadership cohort 1"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <input
            className={cx(inputCls, "w-48 font-mono uppercase")}
            placeholder="Code (optional)"
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
          />
          <Button kind="primary" type="submit" disabled={!name.trim()}>
            Create
          </Button>
        </form>
        <p className="mt-2 text-xs text-white/45">
          Leave the code blank to make one from the name. Players type the code on the name screen, or open the join
          link and it&apos;s filled in for them. Each run records the organisation the player was in when they played.
        </p>
        {msg && <p className={cx("mt-2 text-sm", msg.ok ? "text-[#bfeec4]" : "text-[#F4A497]")}>{msg.text}</p>}
      </Card>

      <Card title="Organisations">
        {!data ? (
          <Loading error={error} />
        ) : data.length === 0 ? (
          <p className="text-sm text-white/50">None yet. Create one above.</p>
        ) : (
          <Table head={["Name", "Code", "Join link for this game", "Players", "Runs", "Finished", "Created", ""]}>
            {data.map((o) => (
              <tr key={o.id}>
                <Td>{o.name}</Td>
                <Td className="font-mono">{o.code}</Td>
                <Td>
                  <Button kind="quiet" onClick={() => void copy(o)}>
                    {copied === o.code ? "Copied" : "Copy link"}
                  </Button>
                </Td>
                <Td>{o.players}</Td>
                <Td>{o.runs}</Td>
                <Td>{o.finished}</Td>
                <Td className="whitespace-nowrap text-white/60">{when(o.createdAt)}</Td>
                <Td className="whitespace-nowrap">
                  <Button kind="quiet" onClick={() => showRuns(o.id)} disabled={!o.runs}>
                    Runs
                  </Button>
                  <Button kind="quiet" onClick={() => void rename(o)}>
                    Rename
                  </Button>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </div>
  );
}

/** A picker for the Players and Runs tabs: everyone, one organisation, or players with none. */
export function OrgPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { data } = useAdmin<OrgRow[]>("/orgs");
  return (
    <select className={inputCls} value={value} onChange={(e) => onChange(e.target.value)} aria-label="Organisation">
      <option value="">Any organisation</option>
      {(data ?? []).map((o) => (
        <option key={o.id} value={String(o.id)}>
          {o.name} ({o.code})
        </option>
      ))}
      <option value="0">No organisation</option>
    </select>
  );
}
