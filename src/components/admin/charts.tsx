"use client";
import { useEffect, useMemo, useRef, useState } from "react";

/** Single chart series colour (validated: lightness band + 3:1 contrast on white). */
export const SERIES = "#7d3fb0";
const GRID = "#ece7f0";

const nf = new Intl.NumberFormat("en-IN");
export const fmt = (n: number) => nf.format(n);
export const fmtDuration = (s: number) => (s < 60 ? `${Math.round(s)}s` : `${Math.floor(s / 60)}m ${String(Math.round(s % 60)).padStart(2, "0")}s`);

function niceMax(v: number) {
  if (v <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(v));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((m) => v / m <= 4) ?? 10 * pow;
  return Math.ceil(v / step) * step;
}
const tick = (n: number) => (n >= 10000 ? `${Math.round(n / 1000)}K` : fmt(n));

export function StatTile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-card p-4">
      <p className="text-[0.8rem] font-medium text-muted">{label}</p>
      <p className="mt-1 font-display text-[1.9rem] font-semibold leading-none tracking-tight text-ink tabular-nums">{value}</p>
      {hint && <p className="mt-2 text-xs text-muted">{hint}</p>}
    </div>
  );
}

type Point = { bucket: string; value: number };

/** Line + 10% wash, hairline grid, crosshair tooltip (pointer and arrow keys), table view. */
export function TrendChart({ points, label, monthly }: { points: Point[]; label: string; monthly?: boolean }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(720);
  const [hover, setHover] = useState<number | null>(null);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const h = 240, padL = 44, padR = 16, padT = 16, padB = 28;
  const max = niceMax(Math.max(0, ...points.map((p) => p.value)));
  const x = (i: number) => padL + (points.length <= 1 ? 0 : (i * (w - padL - padR)) / (points.length - 1));
  const y = (v: number) => padT + (h - padT - padB) * (1 - v / max);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join("");
  const area = points.length ? `${line}L${x(points.length - 1)},${y(0)}L${x(0)},${y(0)}Z` : "";
  const dateLabel = (b: string) => {
    const d = new Date(monthly ? `${b}-01T00:00:00` : `${b}T00:00:00`);
    return d.toLocaleDateString("en-IN", monthly ? { month: "short", year: "2-digit" } : { day: "numeric", month: "short" });
  };
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(max * f));
  const every = Math.max(1, Math.ceil(points.length / Math.floor(w / 80)));
  const onMove = (clientX: number) => {
    const r = wrap.current!.getBoundingClientRect();
    const rel = clientX - r.left - padL;
    const i = Math.round((rel / (w - padL - padR)) * (points.length - 1));
    setHover(Math.min(points.length - 1, Math.max(0, i)));
  };
  const last = points.length - 1;
  const hp = hover !== null ? points[hover] : null;
  const total = useMemo(() => points.reduce((a, p) => a + p.value, 0), [points]);

  return (
    <div>
      <div ref={wrap} className="relative outline-none" tabIndex={0} role="img"
        aria-label={`${label} over time: total ${fmt(total)}. Use left and right arrow keys to read each ${monthly ? "month" : "day"}.`}
        onPointerMove={(e) => onMove(e.clientX)} onPointerLeave={() => setHover(null)}
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") setHover((v) => Math.min(last, (v ?? -1) + 1));
          if (e.key === "ArrowLeft") setHover((v) => Math.max(0, (v ?? last + 1) - 1));
          if (e.key === "Escape") setHover(null);
        }} onBlur={() => setHover(null)}>
        <svg width={w} height={h} className="block">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={padL} x2={w - padR} y1={y(t)} y2={y(t)} stroke={GRID} strokeWidth={1} />
              <text x={padL - 8} y={y(t) + 4} textAnchor="end" className="fill-muted text-[11px] tabular-nums">{tick(t)}</text>
            </g>
          ))}
          {points.map((p, i) => i % every === 0 && (
            <text key={p.bucket} x={x(i)} y={h - 8} textAnchor={i === 0 ? "start" : "middle"} className="fill-muted text-[11px]">{dateLabel(p.bucket)}</text>
          ))}
          <path d={area} fill={SERIES} opacity={0.1} />
          <path d={line} fill="none" stroke={SERIES} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {last >= 0 && <circle cx={x(last)} cy={y(points[last].value)} r={4.5} fill={SERIES} stroke="#fff" strokeWidth={2} />}
          {hover !== null && hp && (
            <g>
              <line x1={x(hover)} x2={x(hover)} y1={padT} y2={y(0)} stroke="#b9adc4" strokeWidth={1} />
              <circle cx={x(hover)} cy={y(hp.value)} r={5} fill={SERIES} stroke="#fff" strokeWidth={2} />
            </g>
          )}
        </svg>
        {hover !== null && hp && (
          <div className="pointer-events-none absolute top-1 z-10 rounded-lg border border-line bg-card px-3 py-2 text-sm shadow-lg"
            style={{ left: Math.min(Math.max(x(hover) - 70, 0), w - 150) }}>
            <p className="font-semibold tabular-nums text-ink">{fmt(hp.value)}</p>
            <p className="flex items-center gap-1.5 text-xs text-muted"><span className="inline-block h-0.5 w-3 rounded" style={{ background: SERIES }} />{label} · {dateLabel(hp.bucket)}</p>
          </div>
        )}
      </div>
      <details className="mt-2 text-sm">
        <summary className="cursor-pointer text-muted hover:text-ink">Show as table</summary>
        <div className="mt-2 max-h-64 overflow-auto rounded-lg border border-line">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-paper"><tr><th className="px-3 py-1.5 font-medium">{monthly ? "Month" : "Date"}</th><th className="px-3 py-1.5 text-right font-medium">{label}</th></tr></thead>
            <tbody>{points.map((p) => <tr key={p.bucket} className="border-t border-line"><td className="px-3 py-1">{dateLabel(p.bucket)}</td><td className="px-3 py-1 text-right tabular-nums">{fmt(p.value)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

export type BarRow = { label: string; value: number; note?: string };

/** Ranked horizontal bars: one series colour, value at the tip, label above the bar. */
export function BarList({ title, rows, empty = "No data in this period yet.", format = fmt, max: limit = 8 }: {
  title: string; rows: BarRow[]; empty?: string; format?: (n: number) => string; max?: number;
}) {
  const shown = rows.slice(0, limit);
  const top = Math.max(1, ...shown.map((r) => r.value));
  return (
    <section className="rounded-2xl border border-line bg-card p-5">
      <h2 className="font-display text-base font-semibold">{title}</h2>
      {shown.length === 0 ? <p className="mt-4 text-sm text-muted">{empty}</p> : (
        <ul className="mt-4 space-y-3">
          {shown.map((r) => (
            <li key={r.label} className="group text-sm" title={`${r.label}: ${format(r.value)}${r.note ? ` · ${r.note}` : ""}`}>
              <div className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-ink-2">{r.label}</span>
                <span className="shrink-0 tabular-nums font-medium text-ink">{format(r.value)}{r.note && <span className="ml-2 font-normal text-muted">{r.note}</span>}</span>
              </div>
              <div className="mt-1.5 h-2 rounded-r bg-transparent">
                <div className="h-full rounded-r-[4px] transition-opacity group-hover:opacity-80" style={{ width: `${Math.max(1.5, (r.value / top) * 100)}%`, background: SERIES }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
