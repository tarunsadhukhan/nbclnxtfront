"use client";

/**
 * HRMS Master section dashboard at the section's own menu path (/dashboardportal/hrmsmasters), so
 * clicking "HRMS Master" in the sidebar opens it and expands the section: how healthy the employee
 * master is (who is on record vs who actually works, completeness of the working hands' records),
 * joiners, holidays and the size of every HRMS master, for the selected branches.
 * Data: GET /api/mastersDashboard/hrms_masters (src/masters/mastersDashboard.py in the backend).
 */
import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, CalendarDays, RefreshCw, UserCheck, UserPlus, Users } from "lucide-react";
import { useSidebarContext } from "@/components/dashboard/sidebarContext";
import { apiRoutesPortalMasters } from "@/utils/api";
import { fetchWithCookie } from "@/utils/apiClient2";
import { brand } from "@/styles/brand";
import { INK, SERIES, StackedCapacityBars, TimeSeriesChart, fmt, type StackRow } from "@/components/charts/DashboardCharts";
import { Card, Kpi } from "@/components/charts/DashboardLayout";

interface Summary {
  working_days: number;
  kpis: {
    on_record: number; working: number; left_but_active: number; joined_this_year: number;
    joined_last_12m: number; holidays_this_year: number; next_holiday: { date: string; name: string } | null;
  };
  statuses: { status: string; status_id: number | null; employees: number }[];
  completeness: { key: string; label: string; filled: number; of: number }[];
  working_by_category: { category: string; working: number }[];
  joined_by_month: { day: string; joined: number }[];
  upcoming_holidays: { holiday_date: string; holiday: string; branch_name: string | null }[];
  masters: { key: string; label: string; path: string; count: number }[];
}

const WARN = "#b35c00";
const d = (iso: string) => new Date(`${iso}T00:00:00`);
const longDate = (iso: string) => d(iso).toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
const monthLabel = (iso: string) => d(iso).toLocaleDateString("en-IN", { month: "short" });
const monthTitle = (iso: string) => d(iso).toLocaleDateString("en-IN", { month: "long", year: "numeric" });

export default function HrmsMastersDashboardPage() {
  const { selectedCompany, selectedBranches } = useSidebarContext();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const branchKey = (selectedBranches ?? []).join(",");
  const load = useCallback(async () => {
    if (!branchKey) return;
    setLoading(true);
    setError(null);
    const res = await fetchWithCookie<{ data: Summary }>(`${apiRoutesPortalMasters.HRMS_MASTERS_DASHBOARD}?branch_ids=${branchKey}`);
    if (res.error || !res.data) setError(res.error ?? "Could not load the dashboard");
    else setData(res.data.data);
    setLoading(false);
  }, [branchKey]);
  useEffect(() => { if (mounted) void load(); }, [mounted, load]);

  const k = data?.kpis;
  const one = () => SERIES[0];
  // filled share over a grey track for the whole working workforce: the gap is what's missing
  const completeRows: StackRow[] = (data?.completeness ?? []).map((c) => ({ label: c.label, total: c.filled, capacity: c.of, parts: { v: c.filled } }));
  const statusRows: StackRow[] = (data?.statuses ?? []).map((s) => ({ label: s.status, total: s.employees, capacity: 0, parts: { v: s.employees } }));
  const categoryRows: StackRow[] = (data?.working_by_category ?? []).map((c) => ({ label: c.category, total: c.working, capacity: 0, parts: { v: c.working } }));
  const gaps = (data?.completeness ?? []).filter((c) => c.of - c.filled > 0);

  const coName = mounted ? selectedCompany?.co_name ?? "" : "";
  const branchNames = mounted
    ? (selectedCompany?.branches ?? []).filter((b) => (selectedBranches ?? []).includes(b.branch_id)).map((b) => b.branch_name).join(", ")
    : "";

  return (
    <div className="min-h-full space-y-4 p-4 sm:p-6" style={{ background: "#f5f7fb" }}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: brand.green }}>HRMS Master Dashboard</p>
          <h1 className="text-xl font-bold" style={{ color: brand.navyInk }}>Employee master health</h1>
          <p className="text-xs" style={{ color: INK.secondary }}>{[coName, branchNames].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link href="/dashboardportal/hrms/employeeDatabase" className="rounded-md border bg-white px-2.5 py-1 text-xs font-medium hover:bg-[#f3f8ff]"
                style={{ borderColor: INK.grid, color: brand.navyInk }}>Employee Master</Link>
          <button type="button" onClick={() => void load()} title="Reload"
                  className="flex items-center gap-1.5 rounded-md border bg-white px-2.5 py-1 text-xs font-medium"
                  style={{ borderColor: INK.grid, color: brand.navyInk }}>
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Reload
          </button>
        </div>
      </div>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {mounted && !branchKey && (
        <div className="rounded-lg border bg-white px-3 py-2 text-sm" style={{ borderColor: INK.grid, color: INK.secondary }}>Select a branch to see the dashboard.</div>
      )}

      <div className={`space-y-4 transition-opacity ${loading && data ? "opacity-60" : ""}`}>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          <Kpi icon={<Users size={18} />} accent={brand.navyInk} label="On record" value={fmt(k?.on_record)} note="Employees with status Joined" />
          <Kpi icon={<UserCheck size={18} />} accent={brand.green} label="Working" value={fmt(k?.working)}
               note={k?.on_record ? `${fmt((k.working * 100) / k.on_record, 1)}% of on record · last ${data?.working_days} days` : undefined} />
          <Kpi icon={<AlertTriangle size={18} />} accent={WARN} label="Left, still in master" value={fmt(k?.left_but_active)}
               note={k?.left_but_active ? "Status other than Joined" : "None"} />
          <Kpi icon={<UserPlus size={18} />} accent={SERIES[0]} label="Joined this year" value={fmt(k?.joined_this_year)}
               note={k ? `${fmt(k.joined_last_12m)} in the last 12 months` : undefined} />
          <Kpi icon={<CalendarDays size={18} />} accent={SERIES[6]} label="Holidays this year" value={fmt(k?.holidays_this_year)}
               note={k ? (k.next_holiday ? `Next: ${k.next_holiday.name}, ${longDate(k.next_holiday.date)}` : "No upcoming holiday entered") : undefined} />
        </div>

        <div className="grid gap-4 xl:grid-cols-3">
          <Card
            className="xl:col-span-2"
            title="Record completeness of working hands"
            subtitle={`Employees who worked in the last ${data?.working_days ?? 30} days whose record has each detail; grey = missing`}
          >
            <StackedCapacityBars rows={completeRows} keys={["v"]} colorOf={one} partLabel={() => "Filled"}
                                 totalLabel="Filled" capacityLabel="Working hands" ratioLabel="Complete" />
            <p className="mt-3 text-xs" style={{ color: INK.secondary }}>
              {gaps.length === 0
                ? "Every working hand has all of these details."
                : `Missing: ${gaps.map((g) => `${g.label} for ${fmt(g.of - g.filled)}`).join(" · ")}`}
            </p>
          </Card>

          <Card title="Employee records by status" subtitle="Everyone with a current record in the employee master">
            <StackedCapacityBars rows={statusRows} keys={["v"]} colorOf={one} partLabel={() => "Employees"}
                                 totalLabel="Employees" capacityLabel="" />
            {!!k?.left_but_active && (
              <p className="mt-3 rounded-md px-2.5 py-2 text-xs" style={{ background: "#fff4e5", color: "#7a3e00" }}>
                <AlertTriangle size={12} className="mr-1 inline" />
                {fmt(k.left_but_active)} of these people are no longer Joined. The employee list includes them unless it is
                filtered, so filter by status Joined for a headcount.
              </p>
            )}
          </Card>
        </div>

        <div className="grid gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2" title="Joined per month" subtitle="By date of joining, last 12 months">
            <TimeSeriesChart kind="columns" color={SERIES[0]} seriesLabel="Joined" height={220}
                             points={(data?.joined_by_month ?? []).map((m) => ({ day: m.day, value: m.joined }))}
                             titleOf={monthTitle} labelOf={monthLabel} />
          </Card>
          <Card title="Working hands by category" subtitle={`Worker category of those who worked in the last ${data?.working_days ?? 30} days`}>
            <div className="max-h-[260px] overflow-auto pr-1">
              <StackedCapacityBars rows={categoryRows} keys={["v"]} colorOf={one} partLabel={() => "Working"}
                                   totalLabel="Working" capacityLabel="" />
            </div>
          </Card>
        </div>

        <div className="grid gap-4 xl:grid-cols-3">
          <Card className="xl:col-span-2" title="HRMS masters" subtitle="Active records in each master · click to open">
            <div className="grid grid-cols-2 gap-2 md:grid-cols-3">
              {(data?.masters ?? []).map((m) => (
                <Link key={m.key} href={`/dashboardportal/${m.path}`}
                      className="group flex items-center justify-between gap-2 rounded-lg border px-3 py-2.5 transition-colors hover:bg-[#f3f8ff]"
                      style={{ borderColor: INK.grid }}>
                  <div className="min-w-0">
                    <div className="truncate text-xs" style={{ color: INK.secondary }}>{m.label}</div>
                    <div className="text-lg font-bold tabular-nums" style={{ color: m.count ? INK.primary : INK.muted }}>{fmt(m.count)}</div>
                  </div>
                  <ArrowRight size={14} className="flex-none opacity-40 group-hover:opacity-100" style={{ color: brand.navyInk }} />
                </Link>
              ))}
            </div>
          </Card>

          <Card title="Upcoming holidays" subtitle="From the holiday master">
            {(data?.upcoming_holidays ?? []).length === 0 ? (
              <div className="py-6 text-center">
                <p className="text-sm" style={{ color: INK.secondary }}>No upcoming holiday entered.</p>
                <Link href="/dashboardportal/hrmsmasters/holdidayMasters" className="mt-2 inline-flex items-center gap-1 text-xs font-medium hover:underline" style={{ color: SERIES[0] }}>
                  Set up next year&apos;s holidays <ArrowRight size={13} />
                </Link>
              </div>
            ) : (
              <ul className="divide-y" style={{ borderColor: INK.grid }}>
                {data!.upcoming_holidays.map((h, i) => (
                  <li key={i} className="flex items-center justify-between gap-3 py-2">
                    <span className="truncate text-xs font-semibold" style={{ color: INK.primary }}>{h.holiday}</span>
                    <span className="flex-none text-[11px] tabular-nums" style={{ color: INK.secondary }}>{longDate(h.holiday_date)}</span>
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
