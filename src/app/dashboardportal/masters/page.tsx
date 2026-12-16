"use client";

/**
 * Masters section dashboard at the section's own menu path (/dashboardportal/masters), so clicking
 * "Masters" in the sidebar opens it and expands the section: the company structure the other modules
 * hang off — departments, sub-departments, machines and machine types — for the selected branches.
 * Data: GET /api/mastersDashboard/masters (src/masters/mastersDashboard.py in the backend).
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Building2, Cog, Layers, Network, RefreshCw, Search, Shapes, Users } from "lucide-react";
import { useSidebarContext } from "@/components/dashboard/sidebarContext";
import { apiRoutesPortalMasters } from "@/utils/api";
import { fetchWithCookie } from "@/utils/apiClient2";
import { brand } from "@/styles/brand";
import { INK, SERIES, Legend, StackedCapacityBars, fmt, type StackRow } from "@/components/charts/DashboardCharts";
import { Card, Kpi, Segmented } from "@/components/charts/DashboardLayout";

interface Department {
  dept_id: number; dept_code: string | null; dept_desc: string | null;
  sub_depts: number; machines: number; designations: number; working: number;
}
interface Summary {
  working_days: number;
  kpis: {
    departments: number; sub_departments: number; machines: number; machines_inactive: number;
    machine_types_used: number; machine_types: number; designations: number; empty_departments: number;
  };
  departments: Department[];
  machine_types: { machine_type: string; machines: number }[];
  machine_type_keys: string[];
  machines_by_dept: { dept: string; total: number; parts: Record<string, number> }[];
  recent_changes: { kind: string; context: string | null; changed_on: string; changes: number; first_name: string | null; last_name: string | null }[];
}

const DEPT_ROWS = 10;
const LINKS = [
  { label: "Department Master", href: "/dashboardportal/masters/departmentMaster" },
  { label: "Sub-department Master", href: "/dashboardportal/masters/subDepartmentMaster" },
  { label: "Machine Master", href: "/dashboardportal/masters/mechineMaster" },
  { label: "Machine Type Master", href: "/dashboardportal/masters/machineTypeMaster" },
];
const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

export default function MastersDashboardPage() {
  const { selectedCompany, selectedBranches } = useSidebarContext();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [data, setData] = useState<Summary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [machineView, setMachineView] = useState<"chart" | "table">("chart");
  const [allDepts, setAllDepts] = useState(false);
  const [search, setSearch] = useState("");

  const branchKey = (selectedBranches ?? []).join(",");
  const load = useCallback(async () => {
    if (!branchKey) return;
    setLoading(true);
    setError(null);
    const res = await fetchWithCookie<{ data: Summary }>(`${apiRoutesPortalMasters.MASTERS_DASHBOARD}?branch_ids=${branchKey}`);
    if (res.error || !res.data) setError(res.error ?? "Could not load the dashboard");
    else setData(res.data.data);
    setLoading(false);
  }, [branchKey]);
  useEffect(() => { if (mounted) void load(); }, [mounted, load]);

  // Machine-type colours follow the type in a fixed slot order (biggest types first); "Other" is grey.
  const colorOf = useCallback((t: string) => {
    const i = (data?.machine_type_keys ?? []).filter((k) => k !== "Other").indexOf(t);
    return i >= 0 ? SERIES[i % SERIES.length] : INK.muted;
  }, [data?.machine_type_keys]);

  const machineRows: StackRow[] = (data?.machines_by_dept ?? []).map((r) => ({ label: r.dept, total: r.total, capacity: 0, parts: r.parts }));
  const shownMachineRows = allDepts ? machineRows : machineRows.slice(0, DEPT_ROWS);
  const typeKey = (t: string) => ((data?.machine_type_keys ?? []).includes(t) ? t : "Other");
  const typeRows: StackRow[] = (data?.machine_types ?? []).map((t) => ({
    label: t.machine_type, total: t.machines, capacity: 0, parts: { [typeKey(t.machine_type)]: t.machines },
  }));

  const depts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.departments ?? []).filter((d) => !q || `${d.dept_code ?? ""} ${d.dept_desc ?? ""}`.toLowerCase().includes(q));
  }, [data, search]);
  const working = (data?.departments ?? []).reduce((n, d) => n + d.working, 0);

  const k = data?.kpis;
  const coName = mounted ? selectedCompany?.co_name ?? "" : "";
  const branchNames = mounted
    ? (selectedCompany?.branches ?? []).filter((b) => (selectedBranches ?? []).includes(b.branch_id)).map((b) => b.branch_name).join(", ")
    : "";

  return (
    <div className="min-h-full space-y-4 p-4 sm:p-6" style={{ background: "#f5f7fb" }}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: brand.green }}>Masters Dashboard</p>
          <h1 className="text-xl font-bold" style={{ color: brand.navyInk }}>Company structure</h1>
          <p className="text-xs" style={{ color: INK.secondary }}>{[coName, branchNames].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className="rounded-md border bg-white px-2.5 py-1 text-xs font-medium hover:bg-[#f3f8ff]"
                  style={{ borderColor: INK.grid, color: brand.navyInk }}>{l.label}</Link>
          ))}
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
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <Kpi icon={<Building2 size={18} />} accent={brand.navyInk} label="Departments" value={fmt(k?.departments)}
               note={k ? (k.empty_departments ? `${fmt(k.empty_departments)} without a sub-department` : "All have sub-departments") : undefined} />
          <Kpi icon={<Network size={18} />} accent={SERIES[0]} label="Sub-departments" value={fmt(k?.sub_departments)} note="Where attendance is booked" />
          <Kpi icon={<Cog size={18} />} accent={SERIES[1]} label="Machines" value={fmt(k?.machines)}
               note={k ? (k.machines_inactive ? `${fmt(k.machines_inactive)} more inactive` : "All active") : undefined} />
          <Kpi icon={<Shapes size={18} />} accent={SERIES[2]} label="Machine types in use" value={fmt(k?.machine_types_used)}
               note={k ? `of ${fmt(k.machine_types)} in the type master` : undefined} />
          <Kpi icon={<Layers size={18} />} accent={SERIES[6]} label="Designations" value={fmt(k?.designations)} note="Active, linked to a department" />
          <Kpi icon={<Users size={18} />} accent={brand.green} label="People working" value={fmt(working)}
               note={`Booked to a department, last ${data?.working_days ?? 30} days`} />
        </div>

        <div className="grid gap-4 xl:grid-cols-3">
          <Card
            className="xl:col-span-2"
            title="Machines by department and type"
            subtitle="Active machines"
            action={<Segmented label="Machine view" value={machineView} onChange={setMachineView}
                               options={[{ value: "chart", label: "Chart" }, { value: "table", label: "Table" }]} />}
          >
            {machineRows.length === 0 ? (
              <p className="py-8 text-center text-sm" style={{ color: INK.secondary }}>No machines</p>
            ) : machineView === "chart" ? (
              <>
                <div className="mb-3"><Legend items={(data?.machine_type_keys ?? []).map((t) => ({ label: t, color: colorOf(t) }))} /></div>
                <StackedCapacityBars rows={shownMachineRows} keys={data?.machine_type_keys ?? []} colorOf={colorOf}
                                     capacityLabel="" totalLabel="Machines" partLabel={(t) => t} />
                {machineRows.length > DEPT_ROWS && (
                  <button type="button" onClick={() => setAllDepts((v) => !v)} className="mt-3 text-xs font-medium hover:underline" style={{ color: SERIES[0] }}>
                    {allDepts ? "Show top departments" : `Show all ${machineRows.length} departments`}
                  </button>
                )}
              </>
            ) : (
              <div className="max-h-[420px] overflow-auto">
                <table className="w-full text-xs">
                  <thead className="sticky top-0 bg-white">
                    <tr style={{ color: INK.secondary }}>
                      <th className="py-1.5 text-left font-medium">Department</th>
                      {(data?.machine_type_keys ?? []).map((t) => <th key={t} className="py-1.5 text-right font-medium">{t}</th>)}
                      <th className="py-1.5 text-right font-medium">Machines</th>
                    </tr>
                  </thead>
                  <tbody>
                    {machineRows.map((r) => (
                      <tr key={r.label} className="border-t" style={{ borderColor: INK.grid, color: INK.primary }}>
                        <td className="py-1.5">{r.label}</td>
                        {(data?.machine_type_keys ?? []).map((t) => <td key={t} className="py-1.5 text-right tabular-nums">{fmt(r.parts[t] || 0)}</td>)}
                        <td className="py-1.5 text-right font-semibold tabular-nums">{fmt(r.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <Card title="Machine types" subtitle="Active machines of each type">
            <div className="max-h-[420px] overflow-auto pr-1">
              <StackedCapacityBars rows={typeRows} keys={data?.machine_type_keys ?? []} colorOf={colorOf}
                                   capacityLabel="" totalLabel="Machines" partLabel={(t) => t} />
            </div>
          </Card>
        </div>

        <div className="grid gap-4 xl:grid-cols-3">
          <Card
            className="xl:col-span-2"
            title="Departments"
            subtitle={`Sub-departments, designations, machines and people booked there in the last ${data?.working_days ?? 30} days`}
            action={
              <label className="flex items-center gap-1.5 rounded-md border bg-white px-2 py-1 text-xs" style={{ borderColor: INK.grid, color: INK.secondary }}>
                <Search size={13} />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a department"
                       className="w-36 bg-transparent text-xs outline-none" style={{ color: INK.primary }} aria-label="Find a department" />
              </label>
            }
          >
            <div className="max-h-[420px] overflow-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-white">
                  <tr style={{ color: INK.secondary }}>
                    <th className="py-1.5 text-left font-medium">Code</th>
                    <th className="py-1.5 text-left font-medium">Department</th>
                    <th className="py-1.5 text-right font-medium">Sub-depts</th>
                    <th className="py-1.5 text-right font-medium">Designations</th>
                    <th className="py-1.5 text-right font-medium">Machines</th>
                    <th className="py-1.5 text-right font-medium">Working</th>
                  </tr>
                </thead>
                <tbody>
                  {depts.map((d) => (
                    <tr key={d.dept_id} className="border-t" style={{ borderColor: INK.grid, color: INK.primary }}>
                      <td className="py-1.5 tabular-nums" style={{ color: INK.secondary }}>{d.dept_code ?? "–"}</td>
                      <td className="py-1.5 font-medium">{d.dept_desc ?? "–"}</td>
                      <td className="py-1.5 text-right tabular-nums" style={d.sub_depts ? undefined : { color: "#c0392b", fontWeight: 600 }}>
                        {d.sub_depts ? fmt(d.sub_depts) : "None"}
                      </td>
                      <td className="py-1.5 text-right tabular-nums">{fmt(d.designations)}</td>
                      <td className="py-1.5 text-right tabular-nums">{d.machines ? fmt(d.machines) : "–"}</td>
                      <td className="py-1.5 text-right font-semibold tabular-nums">{d.working ? fmt(d.working) : "–"}</td>
                    </tr>
                  ))}
                  {depts.length === 0 && (
                    <tr><td colSpan={6} className="py-6 text-center" style={{ color: INK.secondary }}>No department matches</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="Recent changes" subtitle="Grouped by day and department">
            {(data?.recent_changes ?? []).length === 0 ? (
              <p className="py-8 text-center text-sm" style={{ color: INK.secondary }}>No changes recorded</p>
            ) : (
              <ul className="divide-y" style={{ borderColor: INK.grid }}>
                {data!.recent_changes.map((c, i) => (
                  <li key={i} className="py-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold" style={{ color: INK.primary }}>
                        {c.changes > 1 ? `${fmt(c.changes)} ${c.kind.toLowerCase()}s` : c.kind}
                        <span className="font-normal" style={{ color: INK.secondary }}> · {c.context ?? "—"}</span>
                      </span>
                      <span className="flex-none text-[11px] tabular-nums" style={{ color: INK.secondary }}>{shortDate(c.changed_on)}</span>
                    </div>
                    <div className="truncate text-[11px]" style={{ color: INK.secondary }}>
                      {c.changes > 1 ? `${c.first_name} … ${c.last_name}` : c.first_name}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <Link href="/dashboardportal/masters/mechineMaster" className="mt-3 inline-flex items-center gap-1 text-xs font-medium hover:underline" style={{ color: SERIES[0] }}>
              Open machine master <ArrowRight size={13} />
            </Link>
          </Card>
        </div>
      </div>
    </div>
  );
}
