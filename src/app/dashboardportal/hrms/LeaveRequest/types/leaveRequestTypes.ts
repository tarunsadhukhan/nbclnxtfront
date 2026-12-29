/**
 * Type definitions for HRMS Leave Request transaction module.
 * Backed by tables `leave_transactions` (header) and `leave_tran_details` (lines).
 */

import type { DayOff } from "../createLeaveRequest/utils/leaveSpan";

export type LeaveRequestStatusId = 21 | 1 | 20 | 3 | 4 | 5 | 6;

export const STATUS_LABELS: Record<number, string> = {
  21: "Draft",
  1: "Open",
  20: "Pending Approval",
  3: "Approved",
  4: "Rejected",
  5: "Closed",
  6: "Cancelled",
};

export const STATUS_COLOR: Record<
  number,
  "default" | "primary" | "warning" | "success" | "error" | "info"
> = {
  21: "default",
  1: "primary",
  20: "warning",
  3: "success",
  4: "error",
  5: "default",
  6: "default",
};

export const STATUS_FILTER_OPTIONS: Array<{ id: number; label: string }> = [
  { id: 1, label: "Open" },
  { id: 20, label: "Pending Approval" },
  { id: 3, label: "Approved" },
  { id: 4, label: "Rejected" },
  { id: 6, label: "Cancelled" },
];

export interface LeaveRequestListRow {
  id: number;
  leave_transaction_id: number;
  eb_id: number;
  eb_no: string;
  worker_name: string;
  leave_type_id: number;
  leave_type: string;
  leave_from_date: string;
  leave_to_date: string;
  /** Fortnight the leave was entered in; null for unpaid and older leaves without one. */
  period_name: string | null;
  non_working_days: number | null;
  day_off: DayOff | null;
  leave_purpose: string | null;
  status: number;
  status_label?: string;
}

export interface LeaveRequestLine {
  leave_tran_detail_id: number;
  leave_transaction_id: number;
  leave_date: string;
  leave_type_id: number;
  remarks: string | null;
}

export interface LeaveRequestHeader {
  leave_transaction_id: number;
  eb_id: number;
  branch_id: number;
  eb_no: string;
  worker_name: string;
  leave_type_id: number;
  leave_type: string;
  leave_from_date: string;
  leave_to_date: string;
  non_working_days: number | null;
  day_off?: DayOff | null;
  leave_purpose: string | null;
  status: number;
  updated_by: number | null;
}

export interface LeaveRequestDetail {
  header: LeaveRequestHeader;
  lines: LeaveRequestLine[];
  /** Days per leave year as saved; empty when the leave type has no balance. */
  leave_years?: LeaveYearBalance[];
  pay_period?: LeavePeriod | null;
  approve_button?: boolean;
  reject_button?: boolean;
}

export interface LeaveTypeOption {
  leave_type_id: number;
  leave_type_code: string;
  leave_type_description: string;
}

export interface LeaveLedgerEntry {
  leave_type_id: number;
  leave_type: string;
  max_leaves_per_month: number;
  leaves_per_year: number;
  leaves_taken_this_month?: number;
  leaves_taken_this_year?: number;
}

/** Balance of one leave year; `taken` is this leave's share of it. */
export interface LeaveYearBalance {
  leave_year: number;
  balance: number;
  taken?: number;
}

/** Pay fortnight a paid leave is entered in; the leave has to end by its to_date. */
export interface LeavePeriod {
  pay_period_id: number;
  name: string;
  from_date: string;
  to_date: string;
  /** Wages were already run for it. */
  wages_run?: boolean;
}

/** A paid leave type whose days are limited by the employee's balance. */
export interface LeaveEntitlement {
  leave_type_id: number;
  years: LeaveYearBalance[];
}

/** Paid leave still available to an employee; `years` maps leave year to days. */
export interface LeaveAvailableRow {
  id: string;
  eb_no: string;
  worker_name: string;
  department: string;
  leave_type: string;
  years: Record<string, number>;
  total: number;
}

/** Row of the Leave Cancellation and Leave Process tabs. */
export interface LeaveProcessRow {
  id: number;
  doc_no: string | number | null;
  eb_no: string;
  worker_name: string;
  department: string;
  leave_from_date: string;
  leave_to_date: string;
  leave_days: number;
  /** Fortnight the leave was entered in. */
  period_name: string | null;
  fn_end_date: string | null;
  /** Fortnight the leave is paid in; null until it is processed. */
  processed_period: string | null;
  wages_run: boolean;
  /** Paid by the wages of its entry period although it is not processed. */
  already_paid: boolean;
}

/** Choice of the Employee Code. */
export interface LeaveEmployee {
  eb_id: number;
  eb_no: string;
  worker_name: string;
}

export interface WorkerLookupResult {
  eb_id: number;
  eb_no: string;
  worker_name: string;
  emp_status: number;
}
