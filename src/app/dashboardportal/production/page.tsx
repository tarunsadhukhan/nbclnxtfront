"use client";

/**
 * Productions section dashboard at the section's own menu path (/dashboardportal/production), so
 * clicking "Productions" in the sidebar opens it and expands the section.
 * Data: GET /api/productionDashboard/summary (one call; see src/production/productionDashboard.py
 * in the backend). Production is entered per fortnight, so everything here is per fortnight, and
 * the stages are never added together: each counts its own unit.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowDownRight, ArrowRight, ArrowUpRight, CalendarRange, Minus, RefreshCw } from "lucide-react";
import { useSidebarContext } from "@/components/dashboard/sidebarContext";
import { apiRoutesPortalMasters } from "@/utils/api";
import { fetchWithCookie } from "@/utils/apiClient2";
import { brand } from "@/styles/brand";
import {
  INK, SERIES, Legend, StackedCapacityBars, TimeSeriesChart, fmt, type StackRow,
} from "@/components/charts/DashboardCharts";
import { Card, Segmented } from "@/components/charts/DashboardLayout";

interface Totals { entries: number; qty: number; amount: number; hours: number; lost_hours: number; units: number }
interface Stage {
  key: string; label: string; unit: string | null; by: "hands" | "machines"; has_lost_hours: boolean; path: string;
  current: Totals; previous: Totals | null;
  trend: (Totals & { day: string })[];
  shifts: { shift: string; qty: number; entries: number }[];
  qualities: { quality: string; qty: number; parts: Record<string, number> }[];
  quality_count: number;
  top: { code: string | null; name: string | null; qty: number; hours: number; amount: number; entries: number }[];
}
interface Summary { fortnight: string; fortnight_start: string; periods: number; fortnights: string[]; stages: Stage[] }

const WINDOWS = [{ value: 6, label: "3M" }, { value: 12, label: "6M" }, { value: 24, label: "12M" }];
const UP = "#0f7b3a";
const DOWN = "#c0392b";

const d = (iso: string) => new Date(`${iso}T00:00:00`);
/** "16–30 Nov 2026" for the fortnight ending on `end`. */
const fortnightLabel = (end: string) => {
  const e = d(end);
  const start = e.getDate() === 15 ? 1 : 16;
  return `${start}–${e.getDate()} ${e.toLocaleDateString("en-IN", { month: "short" })} ${e.getFullYear()}`;
};
const shiftLabel = (s: string) => (s === "-" ? "No shift" : `Shift ${s}`);
const unitOf = (s: Stage) => s.unit ?? "qty";

/** Change against the previous fortnight: arrow + text, never colour alone. */
function Delta({ cur, prev }: { cur: number; prev: number | null | undefined }) {
  if (!prev) return <span className="text-[11px]" style={{ color: INK.secondary }}>No entries the fortnight before</span>;
  const pct = ((cur - prev) * 100) / prev;
  const flat = Math.abs(pct) < 0.5;
  const color = flat ? INK.secondary : pct > 0 ? UP : DOWN;
  const Icon = flat ? Minus : pct > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold" style={{ color }}>
      <Icon size={13} /> {flat ? "Level" : `${fmt(Math.abs(pct), 1)}% ${pct > 0 ? "up" : "down"}`}
      <span className="font-normal" style={{ color: INK.secondary }}>&nbsp;vs fortnight before</span>
    </span>
  );
}

function Sparkline({ values, highlight }: { values: number[]; highlight: number }) {
  const w = 120, h = 30;
  const max = Math.max(1, ...values);
  const step = values.length > 1 ? w / (values.length - 1) : 0;
  const pts = values.map((v, i) => [i * step, h - 3 - (v / max) * (h - 6)]);
  return (
    <svg width={w} height={h} aria-hidden className="overflow-visible">
      <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke={brand.navyInk} strokeOpacity={0.55} strokeWidth={1.5} />
      {pts[highlight] && <circle cx={pts[highlight][0]} cy={pts[highlight][1]} r={3} fill={brand.navyInk} stroke="#fff" strokeWidth={1.5} />}
    </svg>
  );
}

function StageCard({ stage, selected, fortnight, onSelect }: {
  stage: Stage; selected: boolean; fortnight: string; onSelect: () => void;
}) {
  const c = stage.current;
  const idx = stage.trend.findIndex((t) => t.day === fortnight);
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className="flex flex-col gap-1.5 rounded-xl border bg-white p-4 text-left shadow-sm transition-colors hover:bg-[#f3f8ff]"
      style={{ borderColor: selected ? brand.navyInk : INK.grid, boxShadow: selected ? `inset 0 0 0 1px ${brand.navyInk}` : undefined }}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide" style={{ color: selected ? brand.navyInk : INK.secondary }}>
          {stage.label}
        </span>
        <span className="text-[11px] tabular-nums" style={{ color: INK.secondary }}>{fmt(c.entries)} entries</span>
      </div>
      <div className="flex items-baseline gap-1.5">
        <span className="text-2xl font-bold tabular-nums leading-tight" style={{ color: INK.primary }}>
          {c.entries ? fmt(c.qty) : "–"}
        </span>
        {c.entries > 0 && <span className="text-xs" style={{ color: INK.secondary }}>{unitOf(stage)}</span>}
      </div>
      {c.entries ? <Delta cur={c.qty} prev={stage.previous?.qty} /> : (
        <span className="text-[11px]" style={{ color: INK.secondary }}>No entries this fortnight yet</span>
      )}
      <div className="flex items-end justify-between gap-2 pt-1">
        <div className="text-[11px] leading-4" style={{ color: INK.secondary }}>
          <div><b className="tabular-nums" style={{ color: INK.primary }}>{fmt(c.units)}</b> {stage.by}</div>
          <div><b className="tabular-nums" style={{ color: INK.primary }}>{fmt(c.hours)}</b> work hrs</div>
        </div>
        <Sparkline values={stage.trend.map((t) => t.qty)} highlight={idx} />
      </div>
    </button>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-lg px-3 py-2" style={{ background: "#f5f7fb" }}>
      <div className="text-[11px]" style={{ color: INK.secondary }}>{label}</div>
      <div className="text-base font-bold tabular-nums" style={{ color: INK.primary }}>{value}</div>
      {note && <div className="text-[10px]" style={{ color: INK.secondary }}>{note}</div>}
    </div>
  );
}

export default function ProductionDashboardPage() {
  const { selectedCompany, selectedBranches } = useSidebarContext();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const [fortnight, setFortnight] = useState("");     // "" = latest fortnight with entries
  const [periods, setPeriods] = useState(12);
  const [stageKey, setStageKey] = useState("");       // "" = first stage with entries
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [qualityView, setQualityView] = useState<"chart" | "table">("chart");

  const branchKey = (selectedBranches ?? []).join(",");

  const load = useCallback(async () => {
    if (!branchKey) return;
    setLoading(true);
    setError(null);
    const qs = new URLSearchParams({ branch_ids: branchKey, periods: String(periods) });
    if (fortnight) qs.set("fortnight", fortnight);
    const res = await fetchWithCookie<{ data: Summary }>(`${apiRoutesPortalMasters.PRODUCTION_DASHBOARD_SUMMARY}?${qs}`);
    if (res.error || !res.data) setError(res.error ?? "Could not load the dashboard");
    else setData(res.data.data);
    setLoading(false);
  }, [branchKey, fortnight, periods]);

  useEffect(() => { if (mounted) void load(); }, [mounted, load]);

  const stage = data?.stages.find((s) => s.key === stageKey)
    ?? data?.stages.find((s) => s.current.entries > 0) ?? data?.stages[0];

  // Shift colours follow the shift name in a fixed slot order (A, B, C as on the HRMS dashboard).
  const shiftKeys = useMemo(() => {
    const all = new Set<string>();
    (data?.stages ?? []).forEach((s) => s.shifts.forEach((x) => all.add(x.shift)));
    return [...all].sort();
  }, [data]);
  const colorOf = useCallback((s: string) => {
    const i = shiftKeys.filter((k) => k !== "-").indexOf(s);
    return i >= 0 ? SERIES[i % SERIES.length] : INK.muted;
  }, [shiftKeys]);

  const stageShifts = stage ? stage.shifts.map((x) => x.shift) : [];
  const shiftRows: StackRow[] = (stage?.shifts ?? []).map((x) => ({
    label: shiftLabel(x.shift), total: x.qty, capacity: 0, parts: { [x.shift]: x.qty },
  }));
  const qualityRows: StackRow[] = (stage?.qualities ?? []).map((q) => ({
    label: q.quality, total: q.qty, capacity: 0, parts: q.parts,
  }));

  const coName = mounted ? selectedCompany?.co_name ?? "" : "";
  const branchNames = mounted
    ? (selectedCompany?.branches ?? []).filter((b) => (selectedBranches ?? []).includes(b.branch_id)).map((b) => b.branch_name).join(", ")
    : "";
  const fortnightOptions = data
    ? Array.from(new Set([data.fortnight, ...data.fortnights])).sort().reverse()
    : [];
  const c = stage?.current;
  const perHour = c && c.hours ? c.qty / c.hours : null;
  const unitWord = stage?.by === "machines" ? "machine" : "worker";

  return (
    <div className="min-h-full space-y-4 p-4 sm:p-6" style={{ background: "#f5f7fb" }}>
      {/* ── Header + filters (one row) ─────────────────────────────── */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: brand.green }}>Productions Dashboard</p>
          <h1 className="text-xl font-bold" style={{ color: brand.navyInk }}>
            {data ? `Fortnight ${fortnightLabel(data.fortnight)}` : "Production overview"}
          </h1>
          <p className="text-xs" style={{ color: INK.secondary }}>{[coName, branchNames].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 rounded-md border bg-white px-2 py-1 text-xs" style={{ borderColor: INK.grid, color: INK.secondary }}>
            <CalendarRange size={14} />
            <select
              value={fortnight || data?.fortnight || ""}
              onChange={(e) => setFortnight(e.target.value)}
              className="bg-transparent text-xs outline-none"
              style={{ color: INK.primary }}
              aria-label="Fortnight"
            >
              {fortnightOptions.map((f) => <option key={f} value={f}>{fortnightLabel(f)}</option>)}
            </select>
          </label>
          <Segmented label="Trend window" value={periods} onChange={setPeriods} options={WINDOWS} />
          <button
            type="button"
            onClick={() => { setFortnight(""); void load(); }}
            className="flex items-center gap-1.5 rounded-md border bg-white px-2.5 py-1 text-xs font-medium"
            style={{ borderColor: INK.grid, color: brand.navyInk }}
            title="Latest fortnight with entries, reload"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Latest
          </button>
        </div>
      </div>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {mounted && !branchKey && (
        <div className="rounded-lg border bg-white px-3 py-2 text-sm" style={{ borderColor: INK.grid, color: INK.secondary }}>
          Select a branch to see the dashboard.
        </div>
      )}

      <div className={`space-y-4 transition-opacity ${loading && data ? "opacity-60" : ""}`}>
        {/* ── One card per stage; click to look into it ───────────── */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          {(data?.stages ?? []).map((s) => (
            <StageCard key={s.key} stage={s} selected={s.key === stage?.key} fortnight={data!.fortnight} onSelect={() => setStageKey(s.key)} />
          ))}
        </div>

        {stage && c && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <h2 className="text-base font-bold" style={{ color: brand.navyInk }}>{stage.label}</h2>
              <Link
                href={`/dashboardportal/production/${stage.path}`}
                className="inline-flex items-center gap-1 text-xs font-medium hover:underline"
                style={{ color: SERIES[0] }}
              >
                Open {stage.label.toLowerCase()} entries <ArrowRight size={13} />
              </Link>
            </div>

            {/* ── Trend + this fortnight's figures ─────────────────── */}
            <div className="grid gap-4 xl:grid-cols-3">
              <Card
                className="xl:col-span-2"
                title={`${stage.label} production per fortnight`}
                subtitle={`${unitOf(stage) === "qty" ? "Quantity" : `Quantity (${stage.unit})`} · click a fortnight to open it`}
              >
                <TimeSeriesChart
                  kind="columns"
                  color={brand.navyInk}
                  seriesLabel={stage.unit ? `Production (${stage.unit})` : "Production"}
                  height={240}
                  points={stage.trend.map((t) => ({ day: t.day, value: t.qty }))}
                  selectedDay={data?.fortnight}
                  onPick={setFortnight}
                  titleOf={(day) => `Fortnight ${fortnightLabel(day)}`}
                />
              </Card>
              <Card title="This fortnight" subtitle={fortnightLabel(data!.fortnight)}>
                <div className="grid grid-cols-2 gap-2">
                  <Stat label="Production" value={c.entries ? `${fmt(c.qty)} ${stage.unit ?? ""}`.trim() : "–"} />
                  <Stat label={stage.by === "machines" ? "Machines" : "Hands"} value={fmt(c.units)} />
                  <Stat label="Work hours" value={fmt(c.hours)} />
                  <Stat label="Per work hour" value={perHour != null ? fmt(perHour, perHour < 100 ? 1 : 0) : "–"} note={unitOf(stage)} />
                  {stage.has_lost_hours && (
                    <Stat label="Lost hours" value={fmt(c.lost_hours)}
                          note={c.hours + c.lost_hours ? `${fmt((c.lost_hours * 100) / (c.hours + c.lost_hours), 1)}% of all hours` : undefined} />
                  )}
                  <Stat label="Amount" value={fmt(c.amount, 2)} note="As entered" />
                </div>
                <div className="mt-4">
                  <div className="mb-2 text-xs font-semibold" style={{ color: brand.navyInk }}>By shift</div>
                  {shiftRows.length === 0 ? (
                    <p className="py-3 text-center text-xs" style={{ color: INK.secondary }}>No entries</p>
                  ) : (
                    <StackedCapacityBars rows={shiftRows} keys={stageShifts} colorOf={colorOf}
                                         capacityLabel="" totalLabel="Production" partLabel={shiftLabel} />
                  )}
                </div>
              </Card>
            </div>

            {/* ── Qualities + top workers / machines ───────────────── */}
            <div className="grid gap-4 xl:grid-cols-3">
              <Card
                className="xl:col-span-2"
                title="Top qualities"
                subtitle={stage.quality_count > stage.qualities.length
                  ? `${stage.qualities.length} of ${stage.quality_count} qualities, by production, split by shift`
                  : "By production, split by shift"}
                action={
                  <Segmented label="Quality view" value={qualityView} onChange={setQualityView}
                             options={[{ value: "chart", label: "Chart" }, { value: "table", label: "Table" }]} />
                }
              >
                {qualityRows.length === 0 ? (
                  <p className="py-8 text-center text-sm" style={{ color: INK.secondary }}>No entries this fortnight</p>
                ) : qualityView === "chart" ? (
                  <>
                    {stageShifts.length > 1 && (
                      <div className="mb-3"><Legend items={stageShifts.map((s) => ({ label: shiftLabel(s), color: colorOf(s) }))} /></div>
                    )}
                    <StackedCapacityBars rows={qualityRows} keys={stageShifts} colorOf={colorOf}
                                         capacityLabel="" totalLabel="Production" partLabel={shiftLabel} />
                  </>
                ) : (
                  <div className="max-h-[420px] overflow-auto">
                    <table className="w-full text-xs">
                      <thead className="sticky top-0 bg-white">
                        <tr style={{ color: INK.secondary }}>
                          <th className="py-1.5 text-left font-medium">Quality</th>
                          {stageShifts.map((s) => <th key={s} className="py-1.5 text-right font-medium">{shiftLabel(s)}</th>)}
                          <th className="py-1.5 text-right font-medium">Production</th>
                        </tr>
                      </thead>
                      <tbody>
                        {qualityRows.map((r) => (
                          <tr key={r.label} className="border-t" style={{ borderColor: INK.grid, color: INK.primary }}>
                            <td className="py-1.5">{r.label}</td>
                            {stageShifts.map((s) => <td key={s} className="py-1.5 text-right tabular-nums">{fmt(r.parts[s] || 0)}</td>)}
                            <td className="py-1.5 text-right font-semibold tabular-nums">{fmt(r.total)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>

              <Card title={`Top ${unitWord}s`} subtitle={`By production this fortnight`}>
                {stage.top.length === 0 ? (
                  <p className="py-8 text-center text-sm" style={{ color: INK.secondary }}>No entries this fortnight</p>
                ) : (
                  <table className="w-full text-xs">
                    <thead>
                      <tr style={{ color: INK.secondary }}>
                        <th className="py-1.5 text-left font-medium">#</th>
                        <th className="py-1.5 text-left font-medium">{stage.by === "machines" ? "Machine" : "Worker"}</th>
                        <th className="py-1.5 text-right font-medium">Production</th>
                        <th className="py-1.5 text-right font-medium">Hrs</th>
                        <th className="py-1.5 text-right font-medium">Per hr</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stage.top.map((u, i) => (
                        <tr key={`${u.code}-${i}`} className="border-t" style={{ borderColor: INK.grid, color: INK.primary }}>
                          <td className="py-1.5 tabular-nums" style={{ color: INK.secondary }}>{i + 1}</td>
                          <td className="max-w-[150px] py-1.5">
                            <div className="truncate font-semibold" title={u.name ?? u.code ?? ""}>{u.name ?? u.code ?? "—"}</div>
                            {u.name && <div className="text-[10px]" style={{ color: INK.secondary }}>{u.code}</div>}
                          </td>
                          <td className="py-1.5 text-right font-semibold tabular-nums">{fmt(u.qty)}</td>
                          <td className="py-1.5 text-right tabular-nums">{fmt(u.hours)}</td>
                          <td className="py-1.5 text-right tabular-nums">{u.hours ? fmt(u.qty / u.hours, u.qty / u.hours < 100 ? 1 : 0) : "–"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </Card>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
