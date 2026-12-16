"use client";

/**
 * HRMS section dashboard at the HRMS section's own menu path (/dashboardportal/hrms), so
 * clicking "HRMS" in the sidebar opens it and expands the section.
 * Data: GET /api/hrmsDashboard/summary (one call; see src/hrms/hrmsDashboard.py
 * in the backend for how each figure is counted).
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, Clock, RefreshCw, UserCheck, Users, UserX, Timer, FileClock } from "lucide-react";
import { useSidebarContext } from "@/components/dashboard/sidebarContext";
import { apiRoutesPortalMasters } from "@/utils/api";
import { fetchWithCookie } from "@/utils/apiClient2";
import { brand } from "@/styles/brand";
import {
  INK, SERIES, Legend, StackedCapacityBars, TimeSeriesChart, fmt, type StackRow,
} from "@/components/charts/DashboardCharts";
import { Card, Kpi, Segmented } from "@/components/charts/DashboardLayout";

interface Summary {
  date: string;
  days: number;
  kpis: {
    active_hands: number; present: number; attendance_pct: number | null; ot_hands: number;
    work_hours: number; on_leave: number; pending_leaves: number;
  };
  shifts: string[];
  by_dept: ({ dept: string; active_hands: number; present: number } & Record<string, number | string>)[];
  trend: { day: string; present: number; ot_hands: number; work_hours: number }[];
  pending_leaves: {
    leave_transaction_id: number; emp_code: string | null; name: string; leave_type: string | null;
    leave_from_date: string | null; leave_to_date: string | null; status: number | null;
  }[];
}

const WINDOWS = [7, 30, 60, 90];
const DEPT_ROWS = 12;

const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { weekday: "long", day: "2-digit", month: "long", year: "numeric" });
const shortDate = (iso: string | null) =>
  iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "–";

export default function HrmsDashboardPage() {
  const { selectedCompany, selectedBranches } = useSidebarContext();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const [day, setDay] = useState<string>("");          // "" = latest day with attendance
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [deptView, setDeptView] = useState<"chart" | "table">("chart");
  const [allDepts, setAllDepts] = useState(false);

  const branchKey = (selectedBranches ?? []).join(",");

  const load = useCallback(async () => {
    if (!branchKey) return;
    setLoading(true);
    setError(null);
    const qs = new URLSearchParams({ branch_ids: branchKey, days: String(days) });
    if (day) qs.set("date", day);
    const res = await fetchWithCookie<{ data: Summary }>(`${apiRoutesPortalMasters.HRMS_DASHBOARD_SUMMARY}?${qs}`);
    if (res.error || !res.data) setError(res.error ?? "Could not load the dashboard");
    else setData(res.data.data);
    setLoading(false);
  }, [branchKey, day, days]);

  useEffect(() => { if (mounted) void load(); }, [mounted, load]);

  // Shift colours follow the shift name (fixed slot order), never its rank in the chart.
  const colorOf = useCallback(
    (shift: string) => {
      const order = (data?.shifts ?? []).filter((s) => s !== "-");
      const i = order.indexOf(shift);
      return i >= 0 ? SERIES[i % SERIES.length] : INK.muted;
    },
    [data?.shifts],
  );

  const deptRows: StackRow[] = useMemo(
    () => (data?.by_dept ?? []).map((d) => ({
      label: d.dept,
      total: d.present,
      capacity: d.active_hands,
      parts: Object.fromEntries((data?.shifts ?? []).map((s) => [s, Number(d[s] ?? 0)])),
    })),
    [data],
  );
  const shownDeptRows = allDepts ? deptRows : deptRows.slice(0, DEPT_ROWS);

  const k = data?.kpis;
  const coName = mounted ? selectedCompany?.co_name ?? "" : "";
  const branchNames = mounted
    ? (selectedCompany?.branches ?? []).filter((b) => (selectedBranches ?? []).includes(b.branch_id)).map((b) => b.branch_name).join(", ")
    : "";

  return (
    <div className="min-h-full space-y-4 p-4 sm:p-6" style={{ background: "#f5f7fb" }}>
      {/* ── Header + filters (one row) ─────────────────────────────── */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: brand.green }}>HRMS Dashboard</p>
          <h1 className="text-xl font-bold" style={{ color: brand.navyInk }}>
            {data ? longDate(data.date) : "Workforce overview"}
          </h1>
          <p className="text-xs" style={{ color: INK.secondary }}>
            {[coName, branchNames].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 rounded-md border bg-white px-2 py-1 text-xs" style={{ borderColor: INK.grid, color: INK.secondary }}>
            <CalendarDays size={14} />
            <input
              type="date"
              value={day || data?.date || ""}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(e) => setDay(e.target.value)}
              className="bg-transparent text-xs outline-none"
              style={{ color: INK.primary }}
              aria-label="Dashboard date"
            />
          </label>
          <Segmented
            label="Trend window"
            value={days}
            onChange={setDays}
            options={WINDOWS.map((w) => ({ value: w, label: `${w}D` }))}
          />
          <button
            type="button"
            onClick={() => { setDay(""); void load(); }}
            className="flex items-center gap-1.5 rounded-md border bg-white px-2.5 py-1 text-xs font-medium"
            style={{ borderColor: INK.grid, color: brand.navyInk }}
            title="Latest day, reload"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Latest
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
      )}
      {mounted && !branchKey && (
        <div className="rounded-lg border bg-white px-3 py-2 text-sm" style={{ borderColor: INK.grid, color: INK.secondary }}>
          Select a branch to see the dashboard.
        </div>
      )}

      <div className={`space-y-4 transition-opacity ${loading && data ? "opacity-60" : ""}`}>
        {/* ── KPI tiles ────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Kpi icon={<Users size={18} />} accent={brand.navyInk} label="Active hands"
               value={fmt(k?.active_hands)} note={`Worked in the last ${data?.days ?? days} days`} />
          <Kpi icon={<UserCheck size={18} />} accent={brand.green} label="Present"
               value={fmt(k?.present)} note={k?.attendance_pct != null ? `${fmt(k.attendance_pct, 1)}% of active hands` : undefined} />
          <Kpi icon={<Clock size={18} />} accent={SERIES[1]} label="OT hands" value={fmt(k?.ot_hands)} note="On overtime this day" />
          <Kpi icon={<Timer size={18} />} accent={SERIES[0]} label="Work hours" value={fmt(k?.work_hours)} note="Net of gate-pass hours" />
          <Kpi icon={<UserX size={18} />} accent={SERIES[6]} label="On leave" value={fmt(k?.on_leave)} note="Approved leave covering the day" />
          <Kpi icon={<FileClock size={18} />} accent={SERIES[3]} label="Leaves pending" value={fmt(k?.pending_leaves)} note="Awaiting approval" />
        </div>

        {/* ── Trends ──────────────────────────────────────────────── */}
        <div className="grid gap-4 xl:grid-cols-3">
          <Card
            className="xl:col-span-2"
            title="Daily present hands"
            subtitle={`Last ${data?.days ?? days} days · click a day to open it`}
          >
            <TimeSeriesChart
              kind="line"
              color={SERIES[0]}
              seriesLabel="Present"
              height={230}
              points={(data?.trend ?? []).map((t) => ({ day: t.day, value: t.present }))}
              selectedDay={data?.date}
              onPick={setDay}
            />
          </Card>
          <Card title="Overtime hands per day" subtitle="Employees with an OT attendance row">
            <TimeSeriesChart
              kind="columns"
              color={SERIES[1]}
              seriesLabel="OT hands"
              height={230}
              points={(data?.trend ?? []).map((t) => ({ day: t.day, value: t.ot_hands }))}
              selectedDay={data?.date}
              onPick={setDay}
            />
          </Card>
        </div>

        {/* ── Departments + pending leaves ────────────────────────── */}
        <div className="grid gap-4 xl:grid-cols-3">
          <Card
            className="xl:col-span-2"
            title="Present by department and shift"
            subtitle={`Bar = present on the day, by shift; grey track = active hands (last ${data?.days ?? days} days)`}
            action={
              <Segmented
                label="Department view"
                value={deptView}
                onChange={setDeptView}
                options={[{ value: "chart", label: "Chart" }, { value: "table", label: "Table" }]}
              />
            }
          >
            {deptRows.length === 0 ? (
              <p className="py-8 text-center text-sm" style={{ color: INK.secondary }}>No attendance on this day</p>
            ) : deptView === "chart" ? (
              <>
                <div className="mb-3">
                  <Legend
                    items={[
                      ...(data?.shifts ?? []).map((s) => ({ label: s === "-" ? "No shift" : `Shift ${s}`, color: colorOf(s) })),
                      { label: "Active hands", color: INK.track, hollow: true },
                    ]}
                  />
                </div>
                <StackedCapacityBars
                  rows={shownDeptRows}
                  keys={data?.shifts ?? []}
                  colorOf={colorOf}
                  capacityLabel="Active hands"
                  partLabel={(s) => (s === "-" ? "No shift" : `Shift ${s}`)}
                />
              </>
            ) : (
              <div className="max-h-[420px] overflow-auto">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-white">
                    <tr style={{ color: INK.secondary }}>
                      <th className="py-1.5 text-left font-medium">Department</th>
                      {(data?.shifts ?? []).map((s) => (
                        <th key={s} className="py-1.5 text-right font-medium">{s === "-" ? "No shift" : `Shift ${s}`}</th>
                      ))}
                      <th className="py-1.5 text-right font-medium">Present</th>
                      <th className="py-1.5 text-right font-medium">Active hands</th>
                      <th className="py-1.5 text-right font-medium">Attendance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {deptRows.map((r) => (
                      <tr key={r.label} className="border-t" style={{ borderColor: INK.grid, color: INK.primary }}>
                        <td className="py-1.5">{r.label}</td>
                        {(data?.shifts ?? []).map((s) => (
                          <td key={s} className="py-1.5 text-right tabular-nums">{fmt(r.parts[s] || 0)}</td>
                        ))}
                        <td className="py-1.5 text-right font-semibold tabular-nums">{fmt(r.total)}</td>
                        <td className="py-1.5 text-right tabular-nums">{fmt(r.capacity)}</td>
                        <td className="py-1.5 text-right tabular-nums">
                          {r.capacity ? `${fmt((r.total * 100) / r.capacity, 1)}%` : "–"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {deptView === "chart" && deptRows.length > DEPT_ROWS && (
              <button
                type="button"
                onClick={() => setAllDepts((v) => !v)}
                className="mt-3 text-xs font-medium hover:underline"
                style={{ color: SERIES[0] }}
              >
                {allDepts ? "Show top departments" : `Show all ${deptRows.length} departments`}
              </button>
            )}
          </Card>

          <Card title="Leave requests awaiting approval" subtitle="Latest 10 of current employees">
            {(data?.pending_leaves ?? []).length === 0 ? (
              <p className="py-8 text-center text-sm" style={{ color: INK.secondary }}>Nothing pending</p>
            ) : (
              <ul className="divide-y" style={{ borderColor: INK.grid }}>
                {data!.pending_leaves.map((l) => (
                  <li key={l.leave_transaction_id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold" style={{ color: INK.primary }}>
                        {l.name || "—"} <span className="font-normal" style={{ color: INK.secondary }}>{l.emp_code}</span>
                      </div>
                      <div className="text-[11px]" style={{ color: INK.secondary }}>
                        {l.leave_type ?? "Leave"} · {shortDate(l.leave_from_date)}
                        {l.leave_to_date && l.leave_to_date !== l.leave_from_date ? ` – ${shortDate(l.leave_to_date)}` : ""}
                      </div>
                    </div>
                    <span className="flex-none rounded-full px-2 py-0.5 text-[10px] font-semibold"
                          style={{ background: "#fff4d6", color: "#7a5200" }}>
                      {l.status === 20 ? "Pending approval" : "Open"}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
