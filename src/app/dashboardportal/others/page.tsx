"use client";

/**
 * Other Menus section dashboard at the section's own menu path (/dashboardportal/others): electric data
 * and the hour / PF / non-PF pay adjustments, per month.
 * Data: GET /api/otherMenusDashboard/summary (src/hrms/otherMenusDashboard.py in the backend).
 */
import React, { useState } from "react";
import Link from "next/link";
import { Clock, PiggyBank, Scale, Users, Zap } from "lucide-react";
import { apiRoutesPortalMasters } from "@/utils/api";
import { SERIES, TimeSeriesChart, fmt } from "@/components/charts/DashboardCharts";
import {
  Card, DashboardPage, DataTable, Empty, Kpi, Segmented, dayLong, monthLong, monthShort, rupeesShort, useDashboard,
} from "@/components/charts/DashboardLayout";

interface Summary {
  month: string; months: number; latest_electric: string | null;
  electric: { employees: number; units: number; amount: number };
  adjustments: { key: "hour" | "pf" | "npf"; label: string; entries: number; employees: number; hours: number; amount: number }[];
  trend: { day: string; electric: number; adjustment_lines: number }[];
  documents: { kind: string; fne_date: string; dept_code: string; dept_name: string; shift: string; entries: number; hours: number; amount: number }[];
  top_electric: { emp_code: string | null; name: string | null; units: number; amount: number }[];
}

const BASE = "/dashboardportal/others";
const WINDOWS = [{ value: 12, label: "1Y" }, { value: 24, label: "2Y" }, { value: 36, label: "3Y" }];
const LINKS = [
  { label: "Electric Data", href: `${BASE}/electricdata` }, { label: "Adjustment Hour", href: `${BASE}/adjustmenthour` },
  { label: "Adjustment PF", href: `${BASE}/adjustmentpf` }, { label: "Adjustment NPF", href: `${BASE}/adjustmentnpf` },
];
const ADJ = {
  hour: { icon: <Clock size={18} />, accent: SERIES[1] }, pf: { icon: <PiggyBank size={18} />, accent: SERIES[2] },
  npf: { icon: <Scale size={18} />, accent: SERIES[6] },
};

export default function OtherMenusDashboardPage() {
  const [months, setMonths] = useState(24);
  const [month, setMonth] = useState("");        // "" = latest month with any entry
  const { data, reload, ...page } = useDashboard<Summary>(apiRoutesPortalMasters.OTHER_MENUS_DASHBOARD_SUMMARY, { months, month });
  const e = data?.electric;

  return (
    <DashboardPage
      {...page} eyebrow="Other Menus Dashboard" title={data ? monthLong(data.month) : "Electric data and adjustments"}
      onReload={() => void reload()}
      controls={<>
        {data && (
          <select value={data.month} onChange={(ev) => setMonth(ev.target.value)} aria-label="Month"
                  className="rounded-md border bg-white px-2 py-1 text-xs outline-none">
            {[...data.trend].reverse().map((t) => <option key={t.day} value={t.day}>{monthLong(t.day)}</option>)}
          </select>
        )}
        {/* a picked month may fall outside a shorter window, so changing it goes back to the latest */}
        <Segmented label="Months shown" value={months} options={WINDOWS} onChange={(v) => { setMonth(""); setMonths(v); }} />
      </>}
    >
      {data && e && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <Kpi icon={<Zap size={18} />} accent={SERIES[0]} label="Electricity charged" value={rupeesShort(e.amount)}
                 note={e.employees ? `${fmt(e.units)} units` : data.latest_electric ? `Last entered: ${monthShort(data.latest_electric)}` : "Never entered"} />
            <Kpi icon={<Users size={18} />} accent={SERIES[0]} label="Employees charged" value={fmt(e.employees)}
                 note={e.employees ? `${rupeesShort(e.amount / e.employees)} each on average` : "No electric data this month"} />
            {data.adjustments.map((a) => (
              <Kpi key={a.key} {...ADJ[a.key]} label={`${a.label} adjustment`} value={rupeesShort(a.amount)}
                   note={a.entries ? `${fmt(a.entries)} ${a.entries === 1 ? "line" : "lines"}${a.hours ? `, ${fmt(a.hours)} hours` : ""}` : "None this month"} />
            ))}
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card title="Electricity charged per month" subtitle="₹ · click a month to open it">
              <TimeSeriesChart kind="columns" color={SERIES[0]} seriesLabel="Electricity (₹)" height={230}
                               points={data.trend.map((t) => ({ day: t.day, value: t.electric }))}
                               selectedDay={data.month} onPick={setMonth} titleOf={monthLong} labelOf={monthShort} />
            </Card>
            <Card title="Adjustment lines per month" subtitle="Hours, PF and non-PF together · click a month to open it">
              <TimeSeriesChart kind="columns" color={SERIES[1]} seriesLabel="Adjustment lines" height={230}
                               points={data.trend.map((t) => ({ day: t.day, value: t.adjustment_lines }))}
                               selectedDay={data.month} onPick={setMonth} titleOf={monthLong} labelOf={monthShort} />
            </Card>
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2" title="Adjustments entered" subtitle={`${monthLong(data.month)} · a minus takes pay back`}>
              {data.documents.length ? (
                <DataTable
                  columns={[{ label: "Fortnight ending" }, { label: "Type", left: true }, { label: "Department", left: true }, { label: "Shift", left: true },
                    { label: "Lines" }, { label: "Hours" }, { label: "Amount ₹" }]}
                  rows={data.documents.map((r, i) => ({ key: i, cells: [dayLong(r.fne_date), r.kind, r.dept_name || r.dept_code, r.shift, fmt(r.entries), fmt(r.hours, 1), fmt(r.amount, 2)] }))}
                />
              ) : <Empty>No adjustments this month</Empty>}
            </Card>
            <Card title="Highest electricity charges" subtitle={monthLong(data.month)}>
              {data.top_electric.length ? (
                <DataTable columns={[{ label: "Employee" }, { label: "Units" }, { label: "Amount ₹" }]}
                           rows={data.top_electric.map((r, i) => ({ key: i, cells: [`${r.emp_code ?? "–"} · ${r.name ?? ""}`, fmt(r.units), fmt(r.amount, 2)] }))} />
              ) : <Empty>No electric data this month</Empty>}
            </Card>
          </div>

          <div className="flex flex-wrap gap-4">
            {LINKS.map((l) => <Link key={l.href} href={l.href} className="text-xs font-medium hover:underline" style={{ color: SERIES[0] }}>Open {l.label}</Link>)}
          </div>
        </>
      )}
    </DashboardPage>
  );
}
