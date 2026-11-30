/** Small building blocks shared by the admin tabs. */
import type { ReactNode } from "react";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function Card({ title, children, right }: { title?: ReactNode; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      {(title || right) && (
        <div className="mb-4 flex items-center justify-between gap-3">
          {title && <h2 className="text-[0.95rem] font-semibold text-white/90">{title}</h2>}
          {right}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <div className="text-xs uppercase tracking-wide text-white/50">{label}</div>
      <div className="mt-1 text-2xl font-semibold tabular-nums">{value}</div>
      {hint && <div className="mt-1 text-xs text-white/50">{hint}</div>}
    </div>
  );
}

export function Button({
  children,
  onClick,
  kind = "plain",
  disabled,
  type = "button",
  title,
}: {
  children: ReactNode;
  onClick?: () => void;
  kind?: "plain" | "primary" | "danger" | "quiet";
  disabled?: boolean;
  type?: "button" | "submit";
  title?: string;
}) {
  return (
    <button
      type={type}
      title={title}
      onClick={onClick}
      disabled={disabled}
      className={cx(
        "rounded-lg px-3 py-1.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40",
        kind === "primary" && "bg-[#bfeec4] font-semibold text-[#0B2B2B] hover:bg-[#d4f5d8]",
        kind === "danger" && "border border-[#E86A5A]/50 text-[#F4A497] hover:bg-[#E86A5A]/15",
        kind === "plain" && "border border-white/20 hover:bg-white/10",
        kind === "quiet" && "text-white/60 hover:bg-white/10 hover:text-white",
      )}
    >
      {children}
    </button>
  );
}

export const inputCls =
  "rounded-lg border border-white/15 bg-black/30 px-3 py-1.5 text-sm outline-none placeholder:text-white/35 focus:border-[#bfeec4]/60";

export function Table({ head, children }: { head: ReactNode[]; children: ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase tracking-wide text-white/45">
          <tr>
            {head.map((h, i) => (
              <th key={i} className="whitespace-nowrap px-2 py-2 font-medium">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/5">{children}</tbody>
      </table>
    </div>
  );
}

export const Td = ({ children, className }: { children?: ReactNode; className?: string }) => (
  <td className={cx("px-2 py-2 align-top", className)}>{children}</td>
);

export function Quality({ q }: { q: string | null | undefined }) {
  const c =
    q === "good"
      ? "bg-[#bfeec4]/15 text-[#bfeec4]"
      : q === "bad"
        ? "bg-[#E86A5A]/15 text-[#F4A497]"
        : q === "ok"
          ? "bg-[#F2B84B]/15 text-[#F2B84B]"
          : "bg-white/10 text-white/60";
  return <span className={cx("rounded-full px-2 py-0.5 text-xs", c)}>{q ?? "—"}</span>;
}

export function Loading({ error }: { error?: string | null }) {
  return error ? (
    <p className="text-sm text-[#F4A497]">{error}</p>
  ) : (
    <p className="text-sm text-white/45">Loading…</p>
  );
}

export const when = (v: string | Date | null | undefined) =>
  v ? new Date(v).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }) : "—";

export const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "—");

export function Pager({
  total,
  offset,
  limit,
  onChange,
}: {
  total: number;
  offset: number;
  limit: number;
  onChange: (offset: number) => void;
}) {
  if (total <= limit) return <p className="mt-3 text-xs text-white/45">{total} in all</p>;
  return (
    <div className="mt-3 flex items-center gap-3 text-xs text-white/55">
      <span>
        {offset + 1}–{Math.min(total, offset + limit)} of {total}
      </span>
      <Button kind="quiet" disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - limit))}>
        ← Newer
      </Button>
      <Button kind="quiet" disabled={offset + limit >= total} onClick={() => onChange(offset + limit)}>
        Older →
      </Button>
    </div>
  );
}
