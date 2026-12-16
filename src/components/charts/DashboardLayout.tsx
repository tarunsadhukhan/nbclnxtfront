"use client";

/** Layout pieces and data loading shared by the portal section dashboards. */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { RefreshCw } from "lucide-react";
import { useSidebarContext } from "@/components/dashboard/sidebarContext";
import { fetchWithCookie } from "@/utils/apiClient2";
import { brand } from "@/styles/brand";
import { INK } from "./DashboardCharts";

export function Card({ title, subtitle, action, children, className = "" }: {
  title: string; subtitle?: string; action?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  return (
    <section className={`rounded-xl border bg-white p-4 shadow-sm ${className}`} style={{ borderColor: INK.grid }}>
      <header className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold" style={{ color: brand.navyInk }}>{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs" style={{ color: INK.secondary }}>{subtitle}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

export function Segmented<T extends string | number>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-md border bg-white p-0.5" style={{ borderColor: INK.grid }}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          onClick={() => onChange(o.value)}
          aria-pressed={o.value === value}
          className="rounded px-2.5 py-1 text-xs font-medium transition-colors"
          style={o.value === value ? { background: brand.navyInk, color: "#fff" } : { color: INK.secondary }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Kpi({ icon, label, value, note, accent }: {
  icon: React.ReactNode; label: string; value: string; note?: string; accent: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl border bg-white p-4 shadow-sm" style={{ borderColor: INK.grid }}>
      <div className="flex h-9 w-9 flex-none items-center justify-center rounded-lg" style={{ background: `${accent}14`, color: accent }}>
        {icon}
      </div>
      <div className="min-w-0">
        <div className="text-xs font-medium" style={{ color: INK.secondary }}>{label}</div>
        <div className="mt-0.5 text-2xl font-bold tabular-nums leading-tight" style={{ color: INK.primary }}>{value}</div>
        {note && <div className="mt-0.5 truncate text-[11px]" style={{ color: INK.secondary }}>{note}</div>}
      </div>
    </div>
  );
}

/**
 * Loads a dashboard endpoint (`{ data: T }`) for the branches selected in the sidebar and reloads when
 * they or `query` change. Only the newest request may set the page, so a slow old answer can't win.
 */
export function useDashboard<T>(route: string, query: Record<string, string | number | null> = {}) {
  const { selectedCompany, selectedBranches } = useSidebarContext();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const latest = useRef(0);

  const branchKey = (selectedBranches ?? []).join(",");
  const params = new URLSearchParams({ branch_ids: branchKey });
  for (const [k, v] of Object.entries(query)) if (v != null && v !== "") params.set(k, String(v));
  const url = `${route}?${params}`;

  const load = useCallback(async () => {
    if (!branchKey) return;
    const mine = ++latest.current;
    setLoading(true);
    setError(null);
    const res = await fetchWithCookie<{ data: T }>(url);
    if (mine !== latest.current) return;
    if (res.error || !res.data) setError(res.error ?? "Could not load the dashboard");
    else setData(res.data.data);
    setLoading(false);
  }, [branchKey, url]);
  useEffect(() => { if (mounted) void load(); }, [mounted, load]);

  const branches = (selectedCompany?.branches ?? []).filter((b) => (selectedBranches ?? []).includes(b.branch_id));
  const scopeLabel = mounted ? [selectedCompany?.co_name, branches.map((b) => b.branch_name).join(", ")].filter(Boolean).join(" · ") : "";
  return { data, error, loading, reload: load, scopeLabel, noBranch: mounted && !branchKey };
}

/** Page frame: heading, controls, error / no-branch notices, and the content dimmed while reloading. */
export function DashboardPage({ eyebrow, title, scopeLabel, controls, error, noBranch, loading, onReload, children }: {
  eyebrow: string; title: string; scopeLabel: string; controls?: React.ReactNode; error: string | null;
  noBranch: boolean; loading: boolean; onReload: () => void; children: React.ReactNode;
}) {
  return (
    <div className="min-h-full space-y-4 p-4 sm:p-6" style={{ background: "#f5f7fb" }}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: brand.green }}>{eyebrow}</p>
          <h1 className="text-xl font-bold" style={{ color: brand.navyInk }}>{title}</h1>
          <p className="text-xs" style={{ color: INK.secondary }}>{scopeLabel}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {controls}
          <button type="button" onClick={onReload}
                  className="flex items-center gap-1.5 rounded-md border bg-white px-2.5 py-1 text-xs font-medium"
                  style={{ borderColor: INK.grid, color: brand.navyInk }}>
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} /> Reload
          </button>
        </div>
      </div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      {noBranch && (
        <div className="rounded-lg border bg-white px-3 py-2 text-sm" style={{ borderColor: INK.grid, color: INK.secondary }}>
          Select a branch to see the dashboard.
        </div>
      )}
      <div className={`space-y-4 transition-opacity ${loading ? "opacity-60" : ""}`}>{children}</div>
    </div>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-8 text-center text-sm" style={{ color: INK.secondary }}>{children}</p>;
}

/** Plain data table; columns after the first are right-aligned unless `left`. */
export function DataTable({ columns, rows }: {
  columns: { label: string; left?: boolean }[]; rows: { key: string | number; cells: React.ReactNode[] }[];
}) {
  const align = (i: number) => (i === 0 || columns[i].left ? "text-left" : "text-right tabular-nums");
  return (
    <div className="max-h-[420px] overflow-auto">
      <table className="w-full text-xs">
        <thead className="sticky top-0 bg-white">
          <tr style={{ color: INK.secondary }}>
            {columns.map((c, i) => <th key={c.label} className={`px-1 py-1.5 font-medium ${align(i)}`}>{c.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-t" style={{ borderColor: INK.grid, color: INK.primary }}>
              {r.cells.map((c, i) => <td key={i} className={`px-1 py-1.5 ${align(i)}`}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Rupees, in lakh from 1 lakh and crore from 1 crore up. */
export const rupeesShort = (n: number | null | undefined) =>
  n == null ? "–"
    : Math.abs(n) >= 1e7 ? `₹${(n / 1e7).toFixed(2)} Cr`
    : Math.abs(n) >= 1e5 ? `₹${(n / 1e5).toFixed(2)} L`
    : `₹${Math.round(n).toLocaleString("en-IN")}`;
const at = (iso: string) => new Date(`${iso}T00:00:00`);
export const monthShort = (iso: string) => at(iso).toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
export const monthLong = (iso: string) => at(iso).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
export const dayLong = (iso: string) => at(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
