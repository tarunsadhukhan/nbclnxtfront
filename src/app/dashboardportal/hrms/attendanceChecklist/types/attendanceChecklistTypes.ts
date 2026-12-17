/**
 * Types for the Attendance Checklist module (flat attendance register).
 * Single type file per module — do not split (avoids circular deps).
 */

/** One row as returned by GET /attendance-report (Flask mobileapp endpoint). */
export interface AttendanceReportRow {
  id: number;
  emp_code: string;
  eb_id: number;
  emp_name: string;
  department_name: string;
  designation_name: string;
  shift_name: string;
  /** YYYY-MM-DD */
  attendance_date: string;
  attendance_time: string;
  exit_time: string;
  /** attendance_source: "Face" | "Manual" */
  status: string;
  /** "R" (Regular) | "O" (OT) | "C" (Cash) */
  att_type: string;
  shift_hours: number;
  working_hours: number;
  idle_hours: number;
  has_photo: boolean;
  machine_nos: string;
  remarks: string;
  /** Worked sub-department code (DEPT_CODE). */
  sub_dept_code: string;
  /** grade_table.grade_name via the employee's category (GRADE). */
  grade_name: string;
  /** category_mst.cata_desc, e.g. "01 - PERMANENT" (EGROUP). */
  emp_group: string;
  /** shift_mst.shift_name of the spell's shift (SHIFT). */
  main_shift: string;
  /** designation_mst.occu_code (OCCU CODE). */
  occu_code: string;
  /** Last portal user to change the row, else its creator; blank for app punches. */
  user_name: string;
  /** daily_attendance.status_id (1 Open, 20 Pending, 3 Approved, ...). */
  status_id: number | null;
  /** Entry time in IST (live face punches are stored in UTC; converted server-side). */
  attendance_time_ist?: string;
}

/** Body of GET /attendance-report. */
export interface AttendanceReportResponse {
  status: string;
  data: AttendanceReportRow[];
  total: number;
}

/** Row shape consumed by the DataGrid and the Excel/print outputs. Field order
 * is the checklist column order (ECODE … STATUS). */
export interface ChecklistGridRow {
  id: number;
  ecode: string;
  ename: string;
  grade: string;
  egroup: string;
  /** W DATE, YYYY-MM-DD */
  wdate: string;
  shift: string;
  spell: string;
  /** W TIME, HH:MM:SS entry time in IST */
  wtime: string;
  workHrs: number;
  gatePassHrs: number;
  /** Readable label: Regular / OT / Cash / Leave */
  attType: string;
  deptCode: string;
  deptName: string;
  occuCode: string;
  occuName: string;
  machineCodes: string;
  userName: string;
  /** Readable status label */
  status: string;
}

/** Values held by the filter form (all strings — MuiForm field values). */
export interface ChecklistFilterValues {
  from_date: string;
  to_date: string;
  branch_id: string;
  dept_id: string;
  designation_id: string;
  shift_name: string;
  att_type: string;
  emp_code: string;
  emp_name: string;
}

export interface Option {
  label: string;
  value: string;
}

/** Spell entry from /hrms/attendance_create_setup. */
export interface SpellSetupEntry {
  spell_id: number;
  spell_name: string;
}

/** Sub-department entry from /hrms/attendance_create_setup. */
export interface SubDeptSetupEntry {
  sub_dept_id: number;
  sub_dept_desc: string;
}

/** Body of GET /hrms/attendance_create_setup. */
export interface AttendanceSetupResponse {
  data?: {
    spells?: SpellSetupEntry[];
    sub_departments?: SubDeptSetupEntry[];
  };
}
