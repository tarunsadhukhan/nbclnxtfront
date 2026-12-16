"use client";

/**
 * Loan Transactions section dashboard at the section's own menu path (/dashboardportal/loanTransactions).
 * Data: GET /api/loanDashboard/summary (src/hrms/loanDashboard.py in the backend). The PF loan balance
 * follows the rule of the Loan / Advance Entry screen.
 */
import React, { useState } from "react";
import Link from "next/link";
import { HandCoins, Landmark, OctagonPause, ReceiptText, Users, Wallet } from "lucide-react";
import { apiRoutesPortalMasters } from "@/utils/api";
import { brand } from "@/styles/brand";
import { INK, SERIES, StackedCapacityBars, TimeSeriesChart, fmt } from "@/components/charts/DashboardCharts";
import {
  Card, DashboardPage, DataTable, Empty, Kpi, Segmented, dayLong, monthLong, monthShort, rupeesShort, useDashboard,
} from "@/components/charts/DashboardLayout";

interface Summary {
  available: boolean; message?: string; months: number; as_of: string;
  kpis: {
    pf_outstanding: number; pf_borrowers: number; recent_months: number; pf_borrowers_recent: number;
    pf_outstanding_recent: number; given: number; loans: number; recovered_wages: number; recovered_repaid: number;
  };
  trend: { day: string; given: number; wages_pf: number; wages_advances: number; repaid: number; recovered: number }[];
  by_type: { label: string; loans: number; amount: number }[];
  top_balances: { ecode: string; ename: string; balance: number }[];
  stops: { pcode: string; to_date: string; types: { label: string; stopped: number }[] } | null;
  stop_all: { pcode: string; to_date: string; reason: string } | null;
  recent: { doc_entry: number; loan_date: string; label: string; employees: number; amount: number; first_name: string }[];
}

const BASE = "/dashboardportal/loanTransactions";
const WINDOWS = [{ value: 12, label: "1Y" }, { value: 24, label: "2Y" }, { value: 36, label: "3Y" }];

export default function LoanDashboardPage() {
  const [months, setMonths] = useState(24);
  const { data, reload, ...page } = useDashboard<Summary>(apiRoutesPortalMasters.LOAN_DASHBOARD_SUMMARY, { months });
  const [view, setView] = useState<"chart" | "table">("chart");
  const k = data?.kpis;
  const recovered = k ? k.recovered_wages + k.recovered_repaid : 0;

  return (
    <DashboardPage
      {...page} eyebrow="Loan Transactions Dashboard" title="Loans and advances" onReload={() => void reload()}
      controls={<>
        <Segmented label="Months shown" value={months} onChange={setMonths} options={WINDOWS} />
        <Segmented label="View" value={view} onChange={setView} options={[{ value: "chart", label: "Chart" }, { value: "table", label: "Table" }]} />
      </>}
    >
      {data && !data.available && <Card title="No loan data"><Empty>{data.message}</Empty></Card>}
      {data?.available && k && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <Kpi icon={<Landmark size={18} />} accent={brand.navyInk} label="PF loan balance" value={rupeesShort(k.pf_outstanding)}
                 note={`${fmt(k.pf_borrowers)} borrowers, today`} />
            <Kpi icon={<Users size={18} />} accent={SERIES[6]} label="Owed by current workers" value={rupeesShort(k.pf_outstanding_recent)}
                 note={`${fmt(k.pf_borrowers_recent)} paid in ${k.recent_months} months`} />
            <Kpi icon={<HandCoins size={18} />} accent={SERIES[0]} label="Given" value={rupeesShort(k.given)}
                 note={`${fmt(k.loans)} loans in ${data.months} months`} />
            <Kpi icon={<Wallet size={18} />} accent={brand.green} label="Recovered" value={rupeesShort(recovered)}
                 note={`${rupeesShort(k.recovered_wages)} through wages`} />
            <Kpi icon={<ReceiptText size={18} />} accent={SERIES[1]} label="Repayment entries" value={rupeesShort(k.recovered_repaid)}
                 note={`In ${data.months} months`} />
          </div>

          {view === "chart" ? (
            <div className="grid gap-4 xl:grid-cols-2">
              <Card title="Given per month" subtitle="₹ sanctioned, all loan and advance types">
                <TimeSeriesChart kind="columns" color={SERIES[0]} seriesLabel="Given (₹)" height={230}
                                 points={data.trend.map((t) => ({ day: t.day, value: t.given }))} titleOf={monthLong} labelOf={monthShort} />
              </Card>
              <Card title="Recovered per month" subtitle="₹ through wages and by repayment entry">
                <TimeSeriesChart kind="columns" color={SERIES[2]} seriesLabel="Recovered (₹)" height={230}
                                 points={data.trend.map((t) => ({ day: t.day, value: t.recovered }))} titleOf={monthLong} labelOf={monthShort} />
              </Card>
            </div>
          ) : (
            <Card title="Given and recovered per month" subtitle="₹">
              <DataTable
                columns={["Month", "Given", "PF loan from wages", "Advances from wages", "Repayment entries", "Recovered"].map((label) => ({ label }))}
                rows={[...data.trend].reverse().map((t) => ({
                  key: t.day, cells: [monthLong(t.day), fmt(t.given), fmt(t.wages_pf), fmt(t.wages_advances), fmt(t.repaid), <b key="r">{fmt(t.recovered)}</b>],
                }))}
              />
            </Card>
          )}
          <p className="text-[11px]" style={{ color: INK.secondary }}>
            The PF loan balance uses the same rule as the Loan / Advance Entry screen. It goes down only by wages processed and
            repayments entered here, so fortnights without wages rows leave it too high.
          </p>

          <div className="grid gap-4 xl:grid-cols-3">
            <Card title="Highest PF loan balances" subtitle="₹ owed today"
                  action={<Link href={`${BASE}/loanAdvanceEntry`} className="text-xs font-medium hover:underline" style={{ color: SERIES[0] }}>Loan entry</Link>}>
              {data.top_balances.length ? (
                <DataTable columns={[{ label: "Employee" }, { label: "Balance" }]}
                           rows={data.top_balances.map((b) => ({ key: b.ecode, cells: [`${b.ecode} · ${b.ename}`, fmt(b.balance)] }))} />
              ) : <Empty>No PF loan balance</Empty>}
            </Card>

            <Card title="Latest loans and advances" subtitle="Not cancelled">
              {data.recent.length ? (
                <DataTable columns={[{ label: "Date" }, { label: "Type", left: true }, { label: "Employees" }, { label: "Amount ₹" }]}
                           rows={data.recent.map((r) => ({ key: `${r.doc_entry}-${r.label}`, cells: [dayLong(r.loan_date), r.label, fmt(r.employees), fmt(r.amount)] }))} />
              ) : <Empty>No loans</Empty>}
            </Card>

            <div className="space-y-4">
              <Card title="Given by type" subtitle={`₹ in the last ${data.months} months`}>
                {data.by_type.length ? (
                  <StackedCapacityBars keys={["v"]} colorOf={() => SERIES[0]} partLabel={() => "₹"} totalLabel="₹" capacityLabel=""
                                       rows={data.by_type.map((t) => ({ label: `${t.label} (${fmt(t.loans)})`, total: t.amount, capacity: 0, parts: { v: t.amount } }))} />
                ) : <Empty>Nothing given</Empty>}
              </Card>
              <Card title="Recovery stops" subtitle="Instalments not deducted from wages"
                    action={<Link href={`${BASE}/loanStopChangeBulk`} className="text-xs font-medium hover:underline" style={{ color: SERIES[0] }}>Stop / change</Link>}>
                <ul className="space-y-2 text-xs" style={{ color: INK.primary }}>
                  {data.stops?.types.map((t) => (
                    <li key={t.label} className="flex justify-between gap-2"><span>{t.label}</span><b className="tabular-nums">{fmt(t.stopped)} employees</b></li>
                  ))}
                  <li className="flex items-start gap-1.5" style={{ color: INK.secondary }}>
                    <OctagonPause size={13} className="mt-0.5 flex-none" />
                    <span>
                      {data.stops ? `Latest bulk change is for the fortnight ending ${dayLong(data.stops.to_date)}.` : "No bulk change entered."}
                      {data.stop_all && ` Last stop for all: fortnight ending ${dayLong(data.stop_all.to_date)}.`}
                    </span>
                  </li>
                </ul>
              </Card>
            </div>
          </div>
        </>
      )}
    </DashboardPage>
  );
}
