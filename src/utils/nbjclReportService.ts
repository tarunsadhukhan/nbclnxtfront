import { fetchWithCookie } from "./apiClient2";
import { apiRoutesPortalMasters } from "./api";

/**
 * Service for NBJCL Reports > Attendance Register (ports of the legacy Smart-Eye
 * Crystal reports). Backend: GET /api/hrmsReports/nbjcl/attendance-register/*
 * (src/hrms/nbjclAttendanceReports.py), tenant-scoped by subdomain.
 */

/** One report of the group, as the setup endpoint describes it. */
export interface NbjclReportMeta {
  title: string;
  /** "range" = From + To, "single" = one date, "none" = no date. */
  dates: "range" | "single" | "none";
  /** Default period the page opens on. */
  span: "day" | "fortnight" | "month" | "thisYear" | "lastYear";
  /** The report's one filter (shift, department or main shift), if it has one. */
  extra: { label: string; options: { value: string; label: string }[] } | null;
  /** One-page report: the Excel export stretches its rows to fill the A4 landscape page. */
  fill_page?: boolean;
  /** Numbers typed on the page (e.g. production figures), sent as query parameters of these names. */
  inputs?: { name: string; label: string }[] | null;
}

/** Column of a report, sent with the rows because the date columns depend on the period. */
export interface NbjclReportColumn {
  field: string;
  headerName: string;
  type: "text" | "number";
  width: number;
  /** Decimals shown for a number column (default 2). */
  decimals?: number;
  /** Horizontal alignment (default: numbers right, text left). */
  align?: "left" | "center" | "right";
  /** Heading merged above this column and its neighbours of the same group (e.g. "A SHIFT"). */
  group?: string;
}

/** A file a report offers beside its grid (e.g. pay slips for pre-printed stationery). */
export interface NbjclReportDownload {
  filename: string;
  /** Text file (pay slips) ... */
  text?: string;
  /** ... or a binary file (an .xlsx workbook), base64 encoded, with its MIME type. */
  base64?: string;
  mime?: string;
}

/** What a report endpoint returns. */
export interface NbjclReportResult {
  columns: NbjclReportColumn[];
  data: NbjclReportRow[];
  download?: NbjclReportDownload | null;
}

/** A display row: detail, group header, "Total" or "Grand Total" — already in print order. */
export type NbjclReportRow = { id: number } & Record<string, string | number | null>;

/** Report list (keyed by the last segment of the menu path) with the branch's filter options. */
export async function fetchAttendanceRegisterSetup(
  branchId: number,
): Promise<Record<string, NbjclReportMeta>> {
  const url = `${apiRoutesPortalMasters.NBJCL_ATTENDANCE_REGISTER}/setup?branch_id=${branchId}`;
  const result = await fetchWithCookie<{ data: Record<string, NbjclReportMeta> }>(url);
  if (result.error || !result.data) {
    throw new Error(result.error ?? "Failed to load the report list");
  }
  return result.data.data;
}

/** Rows and columns of one Attendance Register report. */
export async function fetchAttendanceRegisterReport(p: {
  report: string;
  branchId: number;
  dateFrom: string;
  dateTo: string;
  extra: string;
}): Promise<{ columns: NbjclReportColumn[]; data: NbjclReportRow[] }> {
  const qs = new URLSearchParams({ branch_id: String(p.branchId), date_to: p.dateTo });
  if (p.dateFrom) qs.set("date_from", p.dateFrom);
  if (p.extra) qs.set("extra", p.extra);
  const url = `${apiRoutesPortalMasters.NBJCL_ATTENDANCE_REGISTER}/${encodeURIComponent(p.report)}?${qs.toString()}`;
  const result = await fetchWithCookie<{ columns: NbjclReportColumn[]; data: NbjclReportRow[] }>(url);
  if (result.error || !result.data) {
    throw new Error(result.error ?? "Failed to load the report");
  }
  return result.data;
}

/**
 * Every other NBJCL report group (wages, salary, loans, outsider, PF, ...), keyed "<group>/<report>" = the
 * menu path after hrms/nbjclreports/. Backend: GET /api/hrmsReports/nbjcl/reports/* (src/hrms/nbjclreports/).
 */
export const fetchNbjclReportsSetup = (branchId: number) => fetchReportsSetup(apiRoutesPortalMasters.NBJCL_REPORTS, branchId);

/** Rows, columns and optional download of one NBJCL report ("<group>/<report>"). */
export const fetchNbjclReport = (p: ReportParams) => fetchReport(apiRoutesPortalMasters.NBJCL_REPORTS, p);

/** Winsome Reports, same contract. Backend: GET /api/hrmsReports/winsome/reports/* (src/hrms/winsomereports/). */
export const fetchWinsomeReportsSetup = (branchId: number) => fetchReportsSetup(apiRoutesPortalMasters.WINSOME_REPORTS, branchId);

/** Rows, columns and optional download of one Winsome report ("<group>/<report>"). */
export const fetchWinsomeReport = (p: ReportParams) => fetchReport(apiRoutesPortalMasters.WINSOME_REPORTS, p);

type ReportParams = {
  report: string;
  branchId: number;
  dateFrom: string;
  dateTo: string;
  extra: string;
  /** Values of the report's typed inputs, by name. */
  inputs?: Record<string, string>;
};

async function fetchReportsSetup(base: string, branchId: number): Promise<Record<string, NbjclReportMeta>> {
  const result = await fetchWithCookie<{ data: Record<string, NbjclReportMeta> }>(`${base}/setup?branch_id=${branchId}`);
  if (result.error || !result.data) {
    throw new Error(result.error ?? "Failed to load the report list");
  }
  return result.data.data;
}

async function fetchReport(base: string, p: ReportParams): Promise<NbjclReportResult> {
  const qs = new URLSearchParams({ branch_id: String(p.branchId) });
  if (p.dateTo) qs.set("date_to", p.dateTo);
  if (p.dateFrom) qs.set("date_from", p.dateFrom);
  if (p.extra) qs.set("extra", p.extra);
  for (const [k, v] of Object.entries(p.inputs ?? {})) if (v.trim()) qs.set(k, v.trim());
  const path = p.report.split("/").map(encodeURIComponent).join("/");
  const result = await fetchWithCookie<NbjclReportResult>(`${base}/${path}?${qs.toString()}`);
  if (result.error || !result.data) {
    throw new Error(result.error ?? "Failed to load the report");
  }
  return result.data;
}
