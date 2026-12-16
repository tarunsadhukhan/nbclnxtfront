"use client";

/**
 * Wages Menus section dashboard at the section's own menu path (/dashboardportal/wagesmenus), so
 * clicking "Wages Menus" in the sidebar opens it and expands the section.
 * Data: GET /api/wagesDashboard/summary (src/hrms/wagesDashboard.py in the backend). Wages are per
 * fortnight pay period; the page opens on the latest period whose wages look complete.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, CalendarRange, CheckCircle2, Circle, Clock,
  IndianRupee, Minus, ReceiptText, RefreshCw, Users, Wallet,
} from "lucide-react";
import { useSidebarContext } from "@/components/dashboard/sidebarContext";
import { apiRoutesPortalMasters } from "@/utils/api";
import { fetchWithCookie } from "@/utils/apiClient2";
import { brand } from "@/styles/brand";
import { INK, SERIES, StackedCapacityBars, TimeSeriesChart, fmt, type StackRow } from "@/components/charts/DashboardCharts";
import { Card, Kpi, Segmented } from "@/components/charts/DashboardLayout";

interface Totals { employees: number; gross: number; deductions: number; net: number; work_hours: number; processed_rows: number }
interface Period { id: number; code: string; name: string; from_date: string; to_date: string }
interface Summary {
  available: boolean;
  message?: string;
  period: (Period & { status: "processed" | "migrated" | "mixed" | "not_processed" }) | null;
  periods: Period[];
  current: Totals | null;
  previous: Totals | null;
  checklist: {
    attendance: { employees: number; rows: number; not_approved: number };
    holidays: { holidays: number; processed: number; employees: number };
    adjustments: { key: string; label: string; lines: number }[];
  };
  earnings: { key: string; label: string; amount: number }[];
  deductions: { key: string; label: string; amount: number }[];
  by_dept: { dept_code: string; dept: string | null; employees: number; gross: number; net: number }[];
  by_group: { grp: string; employees: number; gross: number }[];
  trend: (Totals & { day: string; period_id: number; code: string })[];
  salary: (Period & Totals)[];
}

const WINDOWS = [{ value: 6, label: "3M" }, { value: 12, label: "6M" }, { value: 24, label: "12M" }];
const UP = "#0f7b3a";
const DOWN = "#c0392b";
const WARN = "#b35c00";
const DEPT_ROWS = 10;

const d = (iso: string) => new Date(`${iso}T00:00:00`);
const dm = (iso: string) => d(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const periodLabel = (p: { from_date: string; to_date: string }) => `${dm(p.from_date)} – ${dm(p.to_date)} ${d(p.to_date).getFullYear()}`;
const rupees = (n: number | null | undefined) => (n == null ? "–" : `₹${fmt(n)}`);
/** ₹ in lakh for big headline numbers: 97,40,097 -> ₹97.40 L */
const lakh = (n: number | null | undefined) => (n == null ? "–" : n >= 100000 ? `₹${fmt(n / 100000, 2)} L` : rupees(n));

const STATUS: Record<string, { label: string; color: string; bg: string }> = {
  processed: { label: "Processed in VOWERP", color: UP, bg: "#e6f4ea" },
  migrated: { label: "Migrated from Smart-Eye", color: brand.navyInk, bg: "#e8eefb" },
  mixed: { label: "Partly processed in VOWERP", color: WARN, bg: "#fff4e5" },
  not_processed: { label: "Wages not processed yet", color: WARN, bg: "#fff4e5" },
};

function Delta({ cur, prev }: { cur: number; prev: number | null | undefined }) {
  if (!prev) return null;
  const pct = ((cur - prev) * 100) / prev;
  const flat = Math.abs(pct) < 0.5;
  const Icon = flat ? Minus : pct > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex items-center gap-0.5 font-semibold" style={{ color: flat ? INK.secondary : pct > 0 ? UP : DOWN }}>
      <Icon size={12} />{flat ? "Level" : `${fmt(Math.abs(pct), 1)}% ${pct > 0 ? "up" : "down"}`}
    </span>
  );
}

/** One step of the wages run: done / attention / not needed, with a link to the menu that does it. */
function Step({ state, title, detail, href }: { state: "done" | "warn" | "idle"; title: string; detail: string; href: string }) {
  const Icon = state === "done" ? CheckCircle2 : state === "warn" ? AlertTriangle : Circle;
  const color = state === "done" ? UP : state === "warn" ? WARN : INK.muted;
  return (
    <li className="flex items-start gap-3 py-2.5">
      <Icon size={18} className="mt-0.5 flex-none" style={{ color }} aria-label={state === "done" ? "Done" : state === "warn" ? "Needs attention" : "Nothing to do"} />
      <div className="min-w-0 flex-1">
        <div className="text-xs font-semibold" style={{ color: INK.primary }}>{title}</div>
        <div className="text-[11px]" style={{ color: state === "warn" ? WARN : INK.secondary }}>{detail}</div>
      </div>
      <Link href={href} className="flex-none text-[11px] font-medium hover:underline" style={{ color: SERIES[0] }}>Open</Link>
    </li>
  );
}

export default function WagesDashboardPage() {
  const { selectedCompany, selectedBranches } = useSidebarContext();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [periodId, setPeriodId] = useState<number | null>(null);   // null = latest complete period
  const [periods, setPeriods] = useState(12);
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
    const qs = new URLSearchParams({ branch_ids: branchKey, periods: String(periods) });
    if (periodId != null) qs.set("period_id", String(periodId));
    const res = await fetchWithCookie<{ data: Summary }>(`${apiRoutesPortalMasters.WAGES_DASHBOARD_SUMMARY}?${qs}`);
    if (res.error || !res.data) setError(res.error ?? "Could not load the dashboard");
    else setData(res.data.data);
    setLoading(false);
  }, [branchKey, periodId, periods]);
  useEffect(() => { if (mounted) void load(); }, [mounted, load]);

  const byDay = useMemo(() => new Map((data?.trend ?? []).map((t) => [t.day, t])), [data]);
  const pick = (day: string) => { const t = byDay.get(day); if (t) setPeriodId(t.period_id); };
  const titleOf = (day: string) => {
    const t = byDay.get(day);
    const p = data?.periods.find((x) => x.id === t?.period_id);
    return p ? `${p.name || p.code} · ${periodLabel(p)}` : dm(day);
  };

  const c = data?.current;
  const prev = data?.previous;
  const ck = data?.checklist;
  const one = () => SERIES[0];
  const two = () => SERIES[1];
  const earnRows: StackRow[] = (data?.earnings ?? []).map((e) => ({ label: e.label, total: e.amount, capacity: 0, parts: { v: e.amount } }));
  const dedRows: StackRow[] = (data?.deductions ?? []).map((e) => ({ label: e.label, total: e.amount, capacity: 0, parts: { v: e.amount } }));
  const deptRows: StackRow[] = (data?.by_dept ?? []).map((r) => ({ label: r.dept ?? `Dept ${r.dept_code}`, total: r.gross, capacity: 0, parts: { v: r.gross } }));
  const groupRows: StackRow[] = (data?.by_group ?? []).map((r) => ({ label: r.grp, total: r.gross, capacity: 0, parts: { v: r.gross } }));
  const status = data?.period ? STATUS[data.period.status] : null;
  const adjLines = (ck?.adjustments ?? []).reduce((n, a) => n + a.lines, 0);

  const coName = mounted ? selectedCompany?.co_name ?? "" : "";
  const branchNames = mounted
    ? (selectedCompany?.branches ?? []).filter((b) => (selectedBranches ?? []).includes(b.branch_id)).map((b) => b.branch_name).join(", ")
    : "";

  return (
    <div className="min-h-full space-y-4 p-4 sm:p-6" style={{ background: "#f5f7fb" }}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: brand.green }}>Wages Dashboard</p>
          <h1 className="text-xl font-bold" style={{ color: brand.navyInk }}>
            {data?.period ? `Fortnight ${periodLabel(data.period)}` : "Wages overview"}
          </h1>
          <p className="flex flex-wrap items-center gap-2 text-xs" style={{ color: INK.secondary }}>
            {[coName, branchNames, data?.period?.name].filter(Boolean).join(" · ")}
            {status && (
              <span className="rounded-full px-2 py-0.5 text-[10px] font-semibold" style={{ background: status.bg, color: status.color }}>{status.label}</span>
            )}
          </p>
        </div>
        {data?.available && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 rounded-md border bg-white px-2 py-1 text-xs" style={{ borderColor: INK.grid, color: INK.secondary }}>
              <CalendarRange size={14} />
              <select value={data.period?.id ?? ""} onChange={(e) => setPeriodId(Number(e.target.value))}
                      className="bg-transparent text-xs outline-none" style={{ color: INK.primary }} aria-label="Pay period">
                {data.periods.map((p) => <option key={p.id} value={p.id}>{p.name || p.code} · {periodLabel(p)}</option>)}
              </select>
            </label>
            <Segmented label="Trend window" value={periods} onChange={setPeriods} options={WINDOWS} />
            <button type="button" onClick={() => { setPeriodId(null); void load(); }} title="Latest complete period, reload"
                    className="flex items-center gap-1.5 rounded-md border bg-white px-2.5 py-1 text-xs font-medium"
                    style={{ borderColor: INK.grid, color: brand.navyInk }}>
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Latest
            </button>
          </div>
        )}
      </div>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {mounted && !branchKey && (
        <div className="rounded-lg border bg-white px-3 py-2 text-sm" style={{ borderColor: INK.grid, color: INK.secondary }}>Select a branch to see the dashboard.</div>
      )}
      {data && (!data.available || !data.period) && (
        <div className="rounded-lg border bg-white px-3 py-6 text-center text-sm" style={{ borderColor: INK.grid, color: INK.secondary }}>{data.message}</div>
      )}

      {data?.available && data.period && (
        <div className={`space-y-4 transition-opacity ${loading ? "opacity-60" : ""}`}>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Kpi icon={<Users size={18} />} accent={brand.navyInk} label="Employees paid" value={fmt(c?.employees ?? 0)}
                 note={prev ? `${fmt(prev.employees)} the fortnight before` : undefined} />
            <Kpi icon={<IndianRupee size={18} />} accent={SERIES[0]} label="Gross wages" value={lakh(c?.gross ?? 0)}
                 note={prev?.gross ? `vs ${lakh(prev.gross)} before` : undefined} />
            <Kpi icon={<ReceiptText size={18} />} accent={SERIES[1]} label="Deductions" value={lakh(c?.deductions ?? 0)}
                 note={c?.gross ? `${fmt((c.deductions * 100) / c.gross, 1)}% of gross` : undefined} />
            <Kpi icon={<Wallet size={18} />} accent={brand.green} label="Net payable" value={lakh(c?.net ?? 0)}
                 note={prev?.net ? `vs ${lakh(prev.net)} before` : undefined} />
            <Kpi icon={<IndianRupee size={18} />} accent={SERIES[6]} label="Average net pay" value={c?.employees ? rupees(c.net / c.employees) : "–"}
                 note="Per employee paid" />
            <Kpi icon={<Clock size={18} />} accent={SERIES[2]} label="Work hours paid" value={fmt(c?.work_hours ?? 0)}
                 note={c?.employees ? `${fmt(c.work_hours / c.employees, 1)} per employee` : undefined} />
          </div>
          {prev && c && (
            <p className="-mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px]" style={{ color: INK.secondary }}>
              <span>Against the fortnight before — employees <Delta cur={c.employees} prev={prev.employees} /></span>
              <span>gross <Delta cur={c.gross} prev={prev.gross} /></span>
              <span>net <Delta cur={c.net} prev={prev.net} /></span>
            </p>
          )}

          <div className="grid gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2" title="Gross wages per fortnight" subtitle="₹ · click a fortnight to open it">
              <TimeSeriesChart kind="columns" color={SERIES[0]} seriesLabel="Gross wages (₹)" height={240}
                               points={(data.trend ?? []).map((t) => ({ day: t.day, value: t.gross }))}
                               selectedDay={data.period.to_date} onPick={pick} titleOf={titleOf} />
            </Card>
            <Card title="Wages run checklist" subtitle={`What went into ${data.period.name || data.period.code}`}>
              <ul className="divide-y" style={{ borderColor: INK.grid }}>
                <Step
                  state={!ck?.attendance.employees ? "warn" : ck.attendance.not_approved ? "warn" : "done"}
                  title="Daily attendance"
                  detail={!ck?.attendance.employees ? "No attendance in this fortnight"
                    : `${fmt(ck.attendance.employees)} employees, ${fmt(ck.attendance.rows)} rows` +
                      (ck.attendance.not_approved ? ` · ${fmt(ck.attendance.not_approved)} rows not approved` : " · all approved")}
                  href="/dashboardportal/hrms"
                />
                <Step
                  state={!ck?.holidays.holidays ? "idle" : ck.holidays.processed < ck.holidays.holidays ? "warn" : "done"}
                  title="Holiday process"
                  detail={!ck?.holidays.holidays ? "No holiday in this fortnight"
                    : ck.holidays.processed < ck.holidays.holidays
                      ? `${fmt(ck.holidays.holidays - ck.holidays.processed)} of ${fmt(ck.holidays.holidays)} holidays not processed`
                      : `${fmt(ck.holidays.holidays)} holiday${ck.holidays.holidays > 1 ? "s" : ""} paid to ${fmt(ck.holidays.employees)} employees`}
                  href="/dashboardportal/hrms/holidayProcessEntry"
                />
                <Step
                  state={adjLines ? "done" : "idle"}
                  title="Adjustment entries"
                  detail={adjLines ? (ck?.adjustments ?? []).filter((a) => a.lines).map((a) => `${fmt(a.lines)} ${a.label} lines`).join(", ")
                    : "No adjustments entered"}
                  href="/dashboardportal/others/adjustmenthour"
                />
                <Step
                  state={!c ? "warn" : ck && ck.attendance.employees && c.employees < ck.attendance.employees * 0.8 ? "warn" : "done"}
                  title="Wages process"
                  detail={!c ? "Not processed yet"
                    : `${fmt(c.employees)} paid${ck?.attendance.employees ? ` of ${fmt(ck.attendance.employees)} with attendance` : ""} · ${status?.label}`}
                  href="/dashboardportal/wagesmenus/wagesSalaryProcess"
                />
              </ul>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
            <Card title="Earnings" subtitle={`What makes up the gross of ${rupees(c?.gross ?? 0)}`}>
              {earnRows.length ? <StackedCapacityBars rows={earnRows} keys={["v"]} colorOf={one} partLabel={() => "₹"} totalLabel="₹" capacityLabel="" />
                : <p className="py-6 text-center text-sm" style={{ color: INK.secondary }}>Not processed</p>}
            </Card>
            <Card title="Deductions" subtitle={`What makes up the deductions of ${rupees(c?.deductions ?? 0)}`}>
              {dedRows.length ? <StackedCapacityBars rows={dedRows} keys={["v"]} colorOf={two} partLabel={() => "₹"} totalLabel="₹" capacityLabel="" />
                : <p className="py-6 text-center text-sm" style={{ color: INK.secondary }}>No deductions</p>}
            </Card>
            <Card title="Employees paid per fortnight" subtitle="Wages rows per period">
              <TimeSeriesChart kind="line" color={brand.navyInk} seriesLabel="Employees paid" height={220}
                               points={(data.trend ?? []).map((t) => ({ day: t.day, value: t.employees }))}
                               selectedDay={data.period.to_date} onPick={pick} titleOf={titleOf} />
            </Card>
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <Card
              className="xl:col-span-2"
              title="Gross wages by department"
              subtitle="₹ this fortnight"
              action={<Segmented label="Department view" value={deptView} onChange={setDeptView}
                                 options={[{ value: "chart", label: "Chart" }, { value: "table", label: "Table" }]} />}
            >
              {deptRows.length === 0 ? (
                <p className="py-8 text-center text-sm" style={{ color: INK.secondary }}>Not processed</p>
              ) : deptView === "chart" ? (
                <>
                  <StackedCapacityBars rows={allDepts ? deptRows : deptRows.slice(0, DEPT_ROWS)} keys={["v"]} colorOf={one}
                                       partLabel={() => "₹"} totalLabel="Gross ₹" capacityLabel="" />
                  {deptRows.length > DEPT_ROWS && (
                    <button type="button" onClick={() => setAllDepts((v) => !v)} className="mt-3 text-xs font-medium hover:underline" style={{ color: SERIES[0] }}>
                      {allDepts ? "Show top departments" : `Show all ${deptRows.length} departments`}
                    </button>
                  )}
                </>
              ) : (
                <div className="max-h-[420px] overflow-auto">
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 bg-white">
                      <tr style={{ color: INK.secondary }}>
                        <th className="py-1.5 text-left font-medium">Code</th>
                        <th className="py-1.5 text-left font-medium">Department</th>
                        <th className="py-1.5 text-right font-medium">Employees</th>
                        <th className="py-1.5 text-right font-medium">Gross ₹</th>
                        <th className="py-1.5 text-right font-medium">Net ₹</th>
                        <th className="py-1.5 text-right font-medium">Avg net ₹</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.by_dept.map((r) => (
                        <tr key={r.dept_code} className="border-t" style={{ borderColor: INK.grid, color: INK.primary }}>
                          <td className="py-1.5 tabular-nums" style={{ color: INK.secondary }}>{r.dept_code}</td>
                          <td className="py-1.5">{r.dept ?? "—"}</td>
                          <td className="py-1.5 text-right tabular-nums">{fmt(r.employees)}</td>
                          <td className="py-1.5 text-right font-semibold tabular-nums">{fmt(r.gross)}</td>
                          <td className="py-1.5 text-right tabular-nums">{fmt(r.net)}</td>
                          <td className="py-1.5 text-right tabular-nums">{r.employees ? fmt(r.net / r.employees) : "–"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <div className="space-y-4">
              <Card title="By worker group" subtitle="Gross ₹ this fortnight">
                <div className="max-h-[220px] overflow-auto pr-1">
                  {groupRows.length ? <StackedCapacityBars rows={groupRows} keys={["v"]} colorOf={one} partLabel={() => "₹"} totalLabel="Gross ₹" capacityLabel="" />
                    : <p className="py-6 text-center text-sm" style={{ color: INK.secondary }}>Not processed</p>}
                </div>
              </Card>
              <Card title="Staff salary" subtitle="Latest monthly salary periods">
                <ul className="divide-y" style={{ borderColor: INK.grid }}>
                  {data.salary.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-3 py-1.5 text-xs">
                      <span style={{ color: INK.primary }}>{s.name || s.code}</span>
                      {s.employees ? (
                        <span className="tabular-nums" style={{ color: INK.secondary }}>
                          {fmt(s.employees)} staff · <b style={{ color: INK.primary }}>{lakh(s.gross)}</b>
                        </span>
                      ) : <span className="text-[11px] font-medium" style={{ color: WARN }}>Not processed</span>}
                    </li>
                  ))}
                </ul>
                <Link href="/dashboardportal/wagesmenus/staffSalaryProcess" className="mt-2 inline-flex items-center gap-1 text-xs font-medium hover:underline" style={{ color: SERIES[0] }}>
                  Open salary process <ArrowRight size={13} />
                </Link>
              </Card>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
