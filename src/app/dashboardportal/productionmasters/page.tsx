"use client";

/**
 * Production Masters section dashboard at the section's own menu path (/dashboardportal/productionmasters):
 * the wages quality master — its size and rates per department, gaps, and which qualities are in use.
 * Data: GET /api/mastersDashboard/production_masters (src/masters/mastersDashboard.py in the backend).
 */
import React, { useState } from "react";
import Link from "next/link";
import { BadgeIndianRupee, Building2, CheckCircle2, FileQuestion, Layers } from "lucide-react";
import { apiRoutesPortalMasters } from "@/utils/api";
import { brand } from "@/styles/brand";
import { SERIES, StackedCapacityBars, fmt } from "@/components/charts/DashboardCharts";
import { Card, DashboardPage, DataTable, Empty, Kpi, Segmented, dayLong, useDashboard } from "@/components/charts/DashboardLayout";

interface Summary {
  used_months: number;
  kpis: { qualities: number; used: number; not_approved: number; no_rate: number; no_desc: number; no_dept: number; duplicate_codes: number };
  departments: { dept: string; qualities: number; used: number; no_desc: number; min_rate: number | null; max_rate: number | null }[];
  most_used: { code: string | null; desc: string | null; dept: string | null; rate: number; stages: string[]; entries: number; last_used: string }[];
}

const QUALITY_MASTER = "/dashboardportal/production/qualitymaster";
/** Rates run from 0.0008 to a few rupees, so show the digits they are entered with. */
const rate = (n: number | null) => (n == null ? "–" : n.toLocaleString("en-IN", { maximumFractionDigits: 7 }));

export default function ProductionMastersDashboardPage() {
  const { data, reload, ...page } = useDashboard<Summary>(apiRoutesPortalMasters.PRODUCTION_MASTERS_DASHBOARD);
  const [view, setView] = useState<"chart" | "table">("chart");
  const k = data?.kpis;

  return (
    <DashboardPage
      {...page} eyebrow="Production Masters Dashboard" title="Quality master" onReload={() => void reload()}
      controls={<Link href={QUALITY_MASTER} className="rounded-md border bg-white px-2.5 py-1 text-xs font-medium hover:bg-[#f3f8ff]" style={{ color: brand.navyInk }}>Quality Master</Link>}
    >
      {data && k && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <Kpi icon={<Layers size={18} />} accent={brand.navyInk} label="Qualities" value={fmt(k.qualities)}
                 note={k.duplicate_codes ? `${fmt(k.duplicate_codes)} codes entered twice` : "No duplicate codes"} />
            <Kpi icon={<CheckCircle2 size={18} />} accent={brand.green} label="In use" value={fmt(k.used)} note={`In production, last ${data.used_months} months`} />
            <Kpi icon={<BadgeIndianRupee size={18} />} accent={SERIES[0]} label="Without a rate" value={fmt(k.no_rate)}
                 note={k.not_approved ? `${fmt(k.not_approved)} not approved` : "All approved"} />
            <Kpi icon={<FileQuestion size={18} />} accent={SERIES[1]} label="Without a description" value={fmt(k.no_desc)} note="Code and rate only" />
            <Kpi icon={<Building2 size={18} />} accent={SERIES[6]} label="Without a department" value={fmt(k.no_dept)} note="Or the department is missing" />
          </div>

          <div className="grid gap-4 xl:grid-cols-2">
            <Card title="Qualities by department" subtitle={`Blue = used in the last ${data.used_months} months, grey = all qualities`}
                  action={<Segmented label="Department view" value={view} onChange={setView} options={[{ value: "chart", label: "Chart" }, { value: "table", label: "Table" }]} />}>
              {view === "chart" ? (
                <StackedCapacityBars keys={["v"]} colorOf={() => SERIES[0]} partLabel={() => "Used"} totalLabel="Used" capacityLabel="Qualities" ratioLabel="In use"
                                     rows={data.departments.map((d) => ({ label: d.dept, total: d.used, capacity: d.qualities, parts: { v: d.used } }))} />
              ) : (
                <DataTable columns={["Department", "Qualities", "Used", "No description", "Lowest rate", "Highest rate"].map((label) => ({ label }))}
                           rows={data.departments.map((d) => ({ key: d.dept, cells: [d.dept, fmt(d.qualities), fmt(d.used), fmt(d.no_desc), rate(d.min_rate), rate(d.max_rate)] }))} />
              )}
            </Card>
            <Card title="Most used qualities" subtitle={`By production entries, last ${data.used_months} months`}>
              {data.most_used.length ? (
                <DataTable columns={[{ label: "Quality" }, { label: "Stage", left: true }, { label: "Rate" }, { label: "Entries" }, { label: "Last used" }]}
                           rows={data.most_used.map((q, i) => ({ key: i, cells: [`${q.code ?? "–"} · ${q.desc ?? "No description"}`, q.stages.join(", "), rate(q.rate), fmt(q.entries), dayLong(q.last_used)] }))} />
              ) : <Empty>No production entries in this period</Empty>}
            </Card>
          </div>
        </>
      )}
    </DashboardPage>
  );
}
