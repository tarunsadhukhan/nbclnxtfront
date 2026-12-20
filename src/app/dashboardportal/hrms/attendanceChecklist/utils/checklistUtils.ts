/**
 * Pure helpers for the Attendance Checklist page: backend-row → grid-row
 * mapping, attendance-type labels, and filter validation.
 */
import { z } from "zod";
import type {
  AttendanceReportRow,
  ChecklistGridRow,
} from "../types/attendanceChecklistTypes";

/** attendance_type codes → readable labels (see vowerp3be mobileapp models). */
export const ATT_TYPE_LABELS: Readonly<Record<string, string>> = Object.freeze({
  R: "Duty",
  O: "OT",
  C: "Voucher",
});

/** Leave rows (att_type L) are not a filter choice, only a display label. */
const DISPLAY_ATT_TYPE_LABELS: Readonly<Record<string, string>> = Object.freeze({
  ...ATT_TYPE_LABELS,
  L: "Leave",
});

export const attTypeLabel = (code: string): string =>
  DISPLAY_ATT_TYPE_LABELS[code || "R"] ?? code;

/** Status labels, same as the attendance entry page (STATUS_LABELS there). */
export const CHECKLIST_STATUS_LABELS: Readonly<Record<number, string>> = Object.freeze({
  21: "Draft",
  1: "Open",
  20: "Pending Approval",
  3: "Approved",
  4: "Rejected",
  5: "Closed",
  6: "Cancelled",
});

export const statusLabel = (id: number | null | undefined): string =>
  id == null ? "" : (CHECKLIST_STATUS_LABELS[id] ?? String(id));

/** The backend sends Python's str(timedelta) ("2:11:08"); pad to HH:MM:SS. */
export const padTime = (t: string | null | undefined): string => {
  if (!t) return "";
  const parts = t.split(":");
  return parts.length === 3 && parts[0].length === 1 ? `0${t}` : t;
};

/**
 * Leave rows (id 0, unioned in when an EB No is searched) all share id 0, so
 * they get a negative id unique within the result set for the grid.
 */
export const mapReportRows = (rows: AttendanceReportRow[]): ChecklistGridRow[] =>
  rows.map((r, i) => ({
    id: r.id || -(i + 1),
    ecode: r.emp_code || "",
    ename: (r.emp_name || "").replace(/\s+/g, " ").trim(),
    grade: r.grade_name || "",
    egroup: r.emp_group || "",
    wdate: r.attendance_date || "",
    shift: r.main_shift || "",
    spell: r.shift_name || "",
    wtime: padTime(r.attendance_time_ist ?? r.attendance_time),
    workHrs: Number(r.working_hours ?? 0),
    gatePassHrs: Number(r.idle_hours ?? 0),
    attType: attTypeLabel(r.att_type),
    deptCode: r.sub_dept_code || "",
    deptName: r.department_name || "",
    occuCode: r.occu_code || "",
    occuName: r.designation_name || "",
    machineCodes: r.machine_nos || "",
    userName: r.user_name || "",
    status: statusLabel(r.status_id),
  }));

/**
 * Mandatory search inputs — guard for manual `safeParse` before fetching
 * (surface the first issue via snackbar). NOT for zodResolver, and the parsed
 * output must not be used to build queries: optional filters (dept_id, etc.)
 * are intentionally absent here and would be stripped.
 */
export const checklistFilterSchema = z
  .object({
    from_date: z.string().min(1, "Please enter the From Date"),
    to_date: z.string().min(1, "Please enter the To Date"),
    branch_id: z.string().min(1, "Please select the Branch"),
  })
  .refine((v) => v.from_date <= v.to_date, {
    message: "From Date should not be greater than To Date",
    path: ["to_date"],
  });

/** Export filename prefix; exportRowsToExcel appends a timestamp + .xlsx. */
export const excelFilename = (fromDate: string, toDate: string): string =>
  `attendance-checklist_${fromDate}_${toDate}`;

/** Filter popup values: one entry per grid column field, blank = no filter. */
export type ChecklistColumnFilters = Partial<Record<keyof Omit<ChecklistGridRow, "id">, string>>;

const NUMBER_FIELDS = new Set<keyof ChecklistGridRow>(["workHrs", "gatePassHrs"]);

/**
 * Apply the Filter popup to every loaded row (not just the page on screen).
 * Text columns match "contains", ignoring case; WORK HRS / GATE PASS HRS match
 * the exact number. All filled-in columns must match.
 */
export const filterChecklistRows = (
  rows: ChecklistGridRow[],
  filters: ChecklistColumnFilters,
): ChecklistGridRow[] => {
  const active = (Object.entries(filters) as [keyof ChecklistGridRow, string | undefined][])
    .map(([field, value]) => [field, (value ?? "").trim().toLowerCase()] as const)
    .filter(([, value]) => value !== "");
  if (!active.length) return rows;
  return rows.filter((row) =>
    active.every(([field, value]) => {
      const cell = row[field];
      if (NUMBER_FIELDS.has(field)) return Number(cell) === Number(value);
      return String(cell ?? "").toLowerCase().includes(value);
    }),
  );
};
