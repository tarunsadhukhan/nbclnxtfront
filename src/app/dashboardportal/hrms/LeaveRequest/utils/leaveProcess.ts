import type { GridColDef } from "@mui/x-data-grid";
import { z } from "zod";
import type { LeaveProcessRow } from "../types/leaveRequestTypes";

const branchId = z.coerce.number().int().positive("Branch is required");
const leaveIds = z.array(z.number().int().positive()).min(1, "Tick at least one leave");

export const leaveCancelSchema = z.object({
  branch_id: branchId,
  leave_transaction_ids: leaveIds,
});

export const leaveProcessSchema = z.object({
  branch_id: branchId,
  pay_period_id: z.number().int().positive("Select the period to process the leaves in"),
  leave_transaction_ids: leaveIds,
});

export type LeaveCancelPayload = z.infer<typeof leaveCancelSchema>;
export type LeaveProcessPayload = z.infer<typeof leaveProcessSchema>;

/** ISO date (with or without a time) as dd/mm/yyyy, without a time zone shift. */
export const formatIsoDate = (value?: string | null): string =>
  value ? value.slice(0, 10).split("-").reverse().join("/") : "";

/** "3 leaves (25 days)" */
export const describeLeaves = (rows: LeaveProcessRow[]): string => {
  const days = rows.reduce((sum, r) => sum + Number(r.leave_days), 0);
  return `${rows.length} ${rows.length === 1 ? "leave" : "leaves"} (${days} ${days === 1 ? "day" : "days"})`;
};

/** Leaves entered in another fortnight than the one ending on `periodEnd`. */
export const countOtherFortnight = (rows: LeaveProcessRow[], periodEnd: string): number =>
  rows.filter((r) => r.fn_end_date && r.fn_end_date.slice(0, 10) !== periodEnd.slice(0, 10)).length;

const dateColumn = (field: keyof LeaveProcessRow, headerName: string): GridColDef<LeaveProcessRow> => ({
  field,
  headerName,
  width: 110,
  valueFormatter: (value: string | null) => formatIsoDate(value),
});

export const leaveColumns: GridColDef<LeaveProcessRow>[] = [
  { field: "doc_no", headerName: "Doc No", width: 100 },
  { field: "eb_no", headerName: "EB No", width: 100 },
  { field: "worker_name", headerName: "Name", flex: 1, minWidth: 180 },
  { field: "department", headerName: "Department", flex: 0.8, minWidth: 140 },
  dateColumn("leave_from_date", "From"),
  dateColumn("leave_to_date", "To"),
  { field: "leave_days", headerName: "Days", type: "number", width: 70 },
  { field: "period_name", headerName: "Period", width: 110 },
  dateColumn("fn_end_date", "F/N End"),
];

export const leaveCancelColumns: GridColDef<LeaveProcessRow>[] = [
  ...leaveColumns,
  { field: "processed_period", headerName: "Processed In", width: 120 },
  {
    field: "wages_run",
    headerName: "Wages Run",
    width: 100,
    valueFormatter: (value: boolean) => (value ? "Yes" : "No"),
  },
];

/** The leaves that match every value of the Leave Process or Cancellation filter; a blank or missing value matches all. */
export const filterLeaves = (
  rows: LeaveProcessRow[],
  filters: Readonly<Record<string, string>>,
): LeaveProcessRow[] => {
  const contains = (value: string, wanted?: string) =>
    !wanted || value.toLowerCase().includes(wanted.toLowerCase());
  const equals = (value: string | null, wanted?: string) => !wanted || value === wanted;
  return rows.filter((r) =>
    (!filters.from_date || r.leave_from_date.slice(0, 10) >= filters.from_date) &&
    (!filters.to_date || r.leave_to_date.slice(0, 10) <= filters.to_date) &&
    equals(r.fn_end_date?.slice(0, 10) ?? null, filters.fn_end_date) &&
    contains(r.eb_no, filters.eb_no) &&
    contains(r.worker_name, filters.worker_name) &&
    equals(r.department, filters.department) &&
    equals(r.period_name, filters.period_name) &&
    equals(r.processed_period, filters.processed_period) &&
    equals(r.wages_run ? "Y" : "N", filters.wages_run) &&
    equals(r.already_paid ? "Y" : "N", filters.already_paid));
};

/** Low enough for the whole grid to fit on the screen, so its header stays in view. */
export const LEAVE_GRID_HEIGHT = "max(240px, min(600px, calc(100vh - 180px)))";

export const leaveProcessColumns: GridColDef<LeaveProcessRow>[] = [
  ...leaveColumns,
  {
    field: "already_paid",
    headerName: "Already Paid",
    description: "Paid by the wages of its own period before it was processed; can only be processed for that period",
    width: 110,
    valueFormatter: (value: boolean) => (value ? "Yes" : "No"),
  },
];
