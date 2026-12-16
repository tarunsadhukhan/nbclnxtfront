"use client";

/**
 * Small dependency-free charts for portal dashboards (plain SVG / HTML).
 *
 * Conventions (see the data-viz guide): categorical colours are assigned in a
 * fixed slot order and follow the entity, one y-axis per chart, thin marks with
 * 4px rounded data ends and 2px gaps between segments, recessive grid, a hover
 * tooltip on every mark, and text in text inks rather than series colours.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

/** Validated categorical slots (light surface), in fixed order. */
export const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"];
export const INK = { primary: "#191919", secondary: "#666666", grid: "#e6e8ec", track: "#e9edf3", muted: "#b9c0cb" };

const nf = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
export const fmt = (n: number | null | undefined, digits = 0) =>
  n == null ? "–" : digits ? n.toLocaleString("en-IN", { maximumFractionDigits: digits, minimumFractionDigits: digits }) : nf.format(n);

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/* ── Tooltip ─────────────────────────────────────────────────────────────── */

export interface TipLine { label: string; value: string; color?: string }
interface TipState { x: number; y: number; title: string; lines: TipLine[] }

function Tooltip({ tip }: { tip: TipState | null }) {
  if (!tip) return null;
  return (
    <div
      role="tooltip"
      className="pointer-events-none absolute z-20 min-w-[140px] rounded-md border bg-white px-3 py-2 text-xs shadow-lg"
      style={{ left: tip.x, top: tip.y, transform: "translate(-50%, calc(-100% - 10px))", borderColor: INK.grid, color: INK.primary }}
    >
      <div className="mb-1 font-semibold">{tip.title}</div>
      {tip.lines.map((l) => (
        <div key={l.label} className="flex items-center justify-between gap-4 leading-5">
          <span className="flex items-center gap-1.5" style={{ color: INK.secondary }}>
            {l.color && <span className="inline-block h-2 w-2 rounded-sm" style={{ background: l.color }} />}
            {l.label}
          </span>
          <span className="font-semibold tabular-nums">{l.value}</span>
        </div>
      ))}
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string; hollow?: boolean }[] }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs" style={{ color: INK.secondary }}>
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <span
            className="inline-block h-2.5 w-2.5 rounded-sm"
            style={i.hollow ? { background: INK.track, border: `1px solid ${INK.muted}` } : { background: i.color }}
          />
          {i.label}
        </span>
      ))}
    </div>
  );
}

/* ── Horizontal stacked bars over a capacity track ───────────────────────── */

export interface StackRow { label: string; total: number; capacity: number; parts: Record<string, number> }

/**
 * One row per category: stacked segments (e.g. present per shift) drawn over a
 * light track for the capacity (e.g. active hands), all on one people scale.
 */
export function StackedCapacityBars({
  rows, keys, colorOf, capacityLabel, partLabel, totalLabel = "Present", ratioLabel = "Attendance",
}: {
  rows: StackRow[];
  keys: string[];
  colorOf: (key: string) => string;
  /** Name of the grey track; rows with capacity 0 draw no track and no ratio. */
  capacityLabel: string;
  partLabel: (key: string) => string;
  totalLabel?: string;
  ratioLabel?: string;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<TipState | null>(null);
  const max = Math.max(1, ...rows.map((r) => Math.max(r.capacity, r.total)));

  const show = (e: React.MouseEvent, r: StackRow, focus?: string) => {
    const box = boxRef.current?.getBoundingClientRect();
    if (!box) return;
    // with one series the part line would only repeat the total
    const lines: TipLine[] = keys.length < 2 ? [] : keys
      .filter((k) => r.parts[k])
      .map((k) => ({ label: partLabel(k), value: fmt(r.parts[k]), color: colorOf(k) }));
    lines.push({ label: totalLabel, value: fmt(r.total) });
    if (r.capacity) {
      lines.push({ label: capacityLabel, value: fmt(r.capacity) });
      lines.push({ label: ratioLabel, value: `${fmt((r.total * 100) / r.capacity, 1)}%` });
    }
    setTip({
      x: e.clientX - box.left, y: e.clientY - box.top,
      title: focus && keys.length > 1 ? `${r.label} · ${partLabel(focus)}` : r.label, lines,
    });
  };

  return (
    <div ref={boxRef} className="relative" onMouseLeave={() => setTip(null)}>
      <div className="flex flex-col gap-[6px]">
        {rows.map((r) => (
          <div
            key={r.label}
            className="grid items-center gap-3 rounded px-1 py-[3px] hover:bg-slate-50"
            style={{ gridTemplateColumns: "minmax(110px, 180px) 1fr 92px" }}
            onMouseMove={(e) => show(e, r)}
          >
            <div className="truncate text-xs" style={{ color: INK.primary }} title={r.label}>{r.label}</div>
            <div className="relative h-[14px]">
              {/* capacity track */}
              <div className="absolute inset-y-0 left-0 rounded-r" style={{ width: `${(r.capacity / max) * 100}%`, background: INK.track }} />
              {/* stacked present segments, 2px surface gaps, rounded data end */}
              <div className="absolute inset-y-0 left-0 flex overflow-hidden rounded-r-[4px]" style={{ width: `${(r.total / max) * 100}%` }}>
                {keys.filter((k) => r.parts[k]).map((k, i, arr) => (
                  <div
                    key={k}
                    onMouseMove={(e) => { e.stopPropagation(); show(e, r, k); }}
                    style={{
                      flex: `${r.parts[k]} 0 0`,
                      background: colorOf(k),
                      borderRight: i < arr.length - 1 ? "2px solid #fff" : undefined,
                    }}
                  />
                ))}
              </div>
            </div>
            <div className="text-right text-xs tabular-nums" style={{ color: INK.secondary }}>
              <span className="font-semibold" style={{ color: INK.primary }}>{fmt(r.total)}</span>
              {r.capacity > 0 && <> / {fmt(r.capacity)}</>}
            </div>
          </div>
        ))}
      </div>
      <Tooltip tip={tip} />
    </div>
  );
}

/* ── Time series (line+area or columns), one axis ────────────────────────── */

export interface SeriesPoint { day: string; value: number }

const shortDay = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
};

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

/**
 * Daily series over the window. `kind` "line" draws a 2px line over a faint
 * area; "columns" draws thin columns. A crosshair + tooltip follows the cursor;
 * clicking a day calls `onPick` (the dashboard re-centres on that day).
 */
const longDay = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });

export function TimeSeriesChart({
  points, kind, color, seriesLabel, height = 200, selectedDay, onPick, digits = 0, titleOf = longDay, labelOf = shortDay,
}: {
  points: SeriesPoint[];
  kind: "line" | "columns";
  color: string;
  seriesLabel: string;
  height?: number;
  selectedDay?: string;
  onPick?: (day: string) => void;
  digits?: number;
  /** Tooltip title for a point's date (default: the weekday and date). */
  titleOf?: (day: string) => string;
  /** X-axis label for a point's date (default: day and month). */
  labelOf?: (day: string) => string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  // Counts (digits 0) keep at least 0-4 so an all-zero or tiny series still gets whole-number ticks.
  const yMax = Math.max(digits ? 0 : 4, niceMax(Math.max(0, ...points.map((p) => p.value))));
  const tickText = (t: number) => fmt(t, digits && yMax < 4 ? 1 : 0);
  // left gutter wide enough for the longest tick label (e.g. 12,00,000)
  const pad = { l: Math.max(36, 14 + tickText(yMax).length * 6.2), r: 12, t: 10, b: 24 };
  const w = Math.max(0, width - pad.l - pad.r);
  const h = height - pad.t - pad.b;
  const n = points.length;
  const step = n ? w / n : 0;
  const x = useCallback((i: number) => pad.l + step * i + step / 2, [pad.l, step]);
  const y = (v: number) => pad.t + h - (v / yMax) * h;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => yMax * f);
  const labelEvery = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(w / 56))));

  const linePath = useMemo(
    () => points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(""),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [points, width, yMax],
  );

  const indexAt = (e: React.MouseEvent<SVGRectElement>) => {
    const box = (e.currentTarget as SVGRectElement).getBoundingClientRect();
    const i = Math.floor((e.clientX - box.left) / (step || 1));
    return i >= 0 && i < n ? i : null;
  };
  const onMove = (e: React.MouseEvent<SVGRectElement>) => setHover(indexAt(e));

  const hp = hover != null ? points[hover] : null;

  return (
    <div ref={ref} className="relative w-full" style={{ height }}>
      {width > 0 && n > 0 && (
        <svg width={width} height={height} role="img" aria-label={`${seriesLabel} over time`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={pad.l + w} y1={y(t)} y2={y(t)} stroke={INK.grid} strokeWidth={1} />
              <text x={pad.l - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize={10} fill={INK.secondary}>
                {tickText(t)}
              </text>
            </g>
          ))}
          {points.map((p, i) =>
            i % labelEvery === 0 ? (
              <text key={p.day} x={x(i)} y={height - 6} textAnchor="middle" fontSize={10} fill={INK.secondary}>
                {labelOf(p.day)}
              </text>
            ) : null,
          )}

          {selectedDay && points.findIndex((p) => p.day === selectedDay) >= 0 && (
            <rect
              x={x(points.findIndex((p) => p.day === selectedDay)) - step / 2} y={pad.t}
              width={step} height={h} fill={color} opacity={0.08}
            />
          )}

          {kind === "line" ? (
            <>
              <path d={`${linePath}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z`} fill={color} opacity={0.1} />
              <path d={linePath} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
            </>
          ) : (
            points.map((p, i) => {
              const bw = Math.max(2, Math.min(18, step - 4));
              const top = y(p.value);
              const bh = Math.max(0, y(0) - top);
              return bh > 0 ? (
                <path
                  key={p.day}
                  d={`M${x(i) - bw / 2},${y(0)}V${top + Math.min(4, bh)}q0,-${Math.min(4, bh)} ${Math.min(4, bw / 2)},-${Math.min(4, bh)}H${x(i) + bw / 2 - Math.min(4, bw / 2)}q${Math.min(4, bw / 2)},0 ${Math.min(4, bw / 2)},${Math.min(4, bh)}V${y(0)}Z`}
                  fill={color}
                  opacity={hover == null || hover === i ? 1 : 0.55}
                />
              ) : null;
            })
          )}

          {hp && hover != null && (
            <g pointerEvents="none">
              <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={pad.t + h} stroke={INK.muted} strokeDasharray="3 3" />
              {kind === "line" && (
                <circle cx={x(hover)} cy={y(hp.value)} r={4.5} fill={color} stroke="#fff" strokeWidth={2} />
              )}
            </g>
          )}

          <rect
            x={pad.l} y={pad.t} width={w} height={h} fill="transparent"
            style={{ cursor: onPick ? "pointer" : "default" }}
            onMouseMove={onMove}
            onMouseLeave={() => setHover(null)}
            onClick={(e) => { const i = indexAt(e); if (i != null) onPick?.(points[i].day); }}
          />
        </svg>
      )}
      {hp && hover != null && (
        <Tooltip
          tip={{
            x: x(hover), y: kind === "line" ? y(hp.value) : Math.max(pad.t + 20, y(hp.value)),
            title: titleOf(hp.day),
            lines: [{ label: seriesLabel, value: fmt(hp.value, digits), color }],
          }}
        />
      )}
      {width > 0 && n === 0 && (
        <div className="flex h-full items-center justify-center text-sm" style={{ color: INK.secondary }}>
          No data for this period
        </div>
      )}
    </div>
  );
}
