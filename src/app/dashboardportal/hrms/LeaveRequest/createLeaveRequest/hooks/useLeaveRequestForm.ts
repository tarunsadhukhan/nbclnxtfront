"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchLeaveLedgerByEb,
  fetchLeaveEmployees,
  fetchLeavePeriods,
  fetchLeaveRequestById,
  fetchLeaveTypeOptions,
  fetchWorkerByEbNo,
} from "@/utils/hrmsService";
import type {
  LeaveEmployee,
  LeaveEntitlement,
  LeaveLedgerEntry,
  LeavePeriod,
  LeaveRequestDetail,
  LeaveTypeOption,
  LeaveYearBalance,
  WorkerLookupResult,
} from "../../types/leaveRequestTypes";
import type { LeaveRequestFormValues } from "../utils/schema";

export type FormMode = "create" | "edit" | "view";

const ACTIVE_EMP_STATUS = 35;

interface EmployeeInfo {
  department: string;
  lastWorkingDate: string;
  holidays: string[];
}

const NO_EMPLOYEE_INFO: Readonly<EmployeeInfo> = Object.freeze({
  department: "",
  lastWorkingDate: "",
  holidays: [],
});

const blankValues: LeaveRequestFormValues = {
  branch_id: 0,
  eb_no: "",
  eb_id: 0,
  leave_type_id: 0,
  pay_period_id: 0,
  leave_from_date: "",
  leave_to_date: "",
  non_working_days: 0,
  day_off: "",
  continue_leave: false,
  leave_purpose: "",
};

export function useLeaveRequestForm(params: {
  coId: string;
  defaultBranchId: number;
  mode: FormMode;
  id: string | null;
}) {
  const { coId, defaultBranchId, mode, id } = params;

  const [values, setValues] = useState<LeaveRequestFormValues>(() => ({
    ...blankValues,
    branch_id: defaultBranchId,
  }));
  const [statusId, setStatusId] = useState<number>(21);
  const [workerName, setWorkerName] = useState<string>("");
  // True when the last emp-code lookup failed to resolve an active worker; the
  // UI uses this to flag the worker-name field as invalid.
  const [workerInvalid, setWorkerInvalid] = useState(false);
  const [empStatus, setEmpStatus] = useState<number | null>(null);
  const [leaveTypeOptions, setLeaveTypeOptions] = useState<LeaveTypeOption[]>([]);
  const [ledger, setLedger] = useState<LeaveLedgerEntry[]>([]);
  const [entitlements, setEntitlements] = useState<LeaveEntitlement[]>([]);
  const [employeeInfo, setEmployeeInfo] = useState<EmployeeInfo>(NO_EMPLOYEE_INFO);
  const [periods, setPeriods] = useState<LeavePeriod[]>([]);
  const [employees, setEmployees] = useState<LeaveEmployee[]>([]);
  const [savedPeriod, setSavedPeriod] = useState<LeavePeriod | null>(null);
  const [savedYears, setSavedYears] = useState<LeaveYearBalance[]>([]);
  const [approveButton, setApproveButton] = useState(false);
  const [rejectButton, setRejectButton] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const updateField = useCallback(
    <K extends keyof LeaveRequestFormValues>(
      field: K,
      value: LeaveRequestFormValues[K],
    ) => setValues((prev) => ({ ...prev, [field]: value })),
    [],
  );

  // Number of the latest employee lookup; an answer to an older one is ignored.
  const lookupRef = useRef(0);
  // The code being looked up now; "" for none.
  const lookingUpRef = useRef("");

  const clearLedger = useCallback(() => {
    setLedger([]);
    setEntitlements([]);
    setEmployeeInfo(NO_EMPLOYEE_INFO);
  }, []);

  // Leaves taken and paid leave balances. In edit mode the request's own days
  // are left out (excludeId), so they count as available.
  const loadLedger = useCallback(
    async (branchId: number, ebNo: string, excludeId?: string, isStale?: () => boolean): Promise<boolean> => {
      const { data, error: err } = await fetchLeaveLedgerByEb(
        branchId,
        ebNo,
        excludeId,
      );
      if (isStale?.()) return false;
      if (err || !data) {
        setError(err || "Failed to load the leave balance and holidays");
        return false;
      }
      const res = data.data as {
        ledgers?: LeaveLedgerEntry[];
        entitlements?: LeaveEntitlement[];
        department?: string;
        last_working_date?: string | null;
        holidays?: string[];
      };
      setLedger(res?.ledgers ?? []);
      setEntitlements(res?.entitlements ?? []);
      setEmployeeInfo({
        department: res?.department ?? "",
        lastWorkingDate: res?.last_working_date ?? "",
        holidays: res?.holidays ?? [],
      });
      return true;
    },
    [],
  );

  // Editing the emp code invalidates any previously resolved worker so a stale
  // eb_id can never be submitted; onBlur re-runs lookupWorker to re-resolve.
  const updateEbNo = useCallback((raw: string) => {
    lookupRef.current += 1;
    lookingUpRef.current = "";
    setValues((prev) => ({ ...prev, eb_no: raw.toUpperCase(), eb_id: 0 }));
    setWorkerName("");
    setWorkerInvalid(false);
    clearLedger();
  }, [clearLedger]);

  // Load leave types
  useEffect(() => {
    if (!coId) return;
    let cancelled = false;
    (async () => {
      const { data, error: err } = await fetchLeaveTypeOptions(coId);
      if (cancelled) return;
      if (err || !data) return;
      const options = ((data.data ?? []) as Record<string, unknown>[]).map(
        (r) => ({
          leave_type_id: Number(r.leave_type_id),
          leave_type_code: String(r.leave_type_code ?? ""),
          leave_type_description: String(r.leave_type_description ?? ""),
        }),
      );
      setLeaveTypeOptions(options);
    })();
    return () => {
      cancelled = true;
    };
  }, [coId]);

  // Employees of the branch to choose from; the code can also be typed without them.
  useEffect(() => {
    setEmployees([]);
    if (mode !== "create" || !values.branch_id) return;
    let cancelled = false;
    (async () => {
      const { data, error: err } = await fetchLeaveEmployees(values.branch_id);
      if (cancelled) return;
      if (err || !data) setError(err || "Failed to load the employees");
      setEmployees(data?.data ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [values.branch_id, mode]);

  // Fortnights of the branch, so the period can be chosen before the employee.
  useEffect(() => {
    if (!values.branch_id || mode === "view") return;
    let cancelled = false;
    setPeriods([]);
    (async () => {
      const { data, error: err } = await fetchLeavePeriods(values.branch_id);
      if (cancelled) return;
      if (err || !data) setError(err || "Failed to load the periods");
      setPeriods(data?.data ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [values.branch_id, mode]);

  // Load existing detail for edit/view
  useEffect(() => {
    if (!coId || !id || mode === "create") return;
    let cancelled = false;
    setLoadingDetail(true);
    (async () => {
      try {
        const { data, error: err } = await fetchLeaveRequestById(id);
        if (cancelled) return;
        if (err || !data?.data) {
          setError(err || "Failed to load leave request");
          return;
        }
        const detail = data.data as LeaveRequestDetail;
        const h = detail.header;
        setValues({
          branch_id: h.branch_id ?? defaultBranchId,
          eb_no: h.eb_no ?? "",
          eb_id: h.eb_id,
          leave_type_id: h.leave_type_id,
          pay_period_id: detail.pay_period?.pay_period_id ?? 0,
          leave_from_date: h.leave_from_date ?? "",
          leave_to_date: h.leave_to_date ?? "",
          non_working_days: h.non_working_days ?? 0,
          day_off: h.day_off ?? "",
          continue_leave: Boolean(
            detail.pay_period && h.leave_to_date > detail.pay_period.to_date,
          ),
          leave_purpose: h.leave_purpose ?? "",
        });
        setStatusId(Number(h.status));
        setWorkerName(h.worker_name ?? "");
        setApproveButton(Boolean(detail.approve_button));
        setRejectButton(Boolean(detail.reject_button));
        setSavedYears(detail.leave_years ?? []);
        setSavedPeriod(detail.pay_period ?? null);
        if (mode === "edit" && h.eb_no) {
          await loadLedger(h.branch_id ?? defaultBranchId, h.eb_no, id);
        }
      } catch (err: unknown) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Load failed");
        }
      } finally {
        if (!cancelled) setLoadingDetail(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [coId, id, mode, loadLedger]);

  // Marks the current emp code as unresolved: clears the worker name, flags it
  // invalid, and drops any stale eb_id / ledger tied to a previous lookup.
  const markWorkerInvalid = useCallback(() => {
    setWorkerName("");
    setWorkerInvalid(true);
    setValues((prev) => ({ ...prev, eb_id: 0 }));
    clearLedger();
  }, [clearLedger]);

  // Resolves the typed emp code against the worker API. Returns the resolved
  // eb_id (0 when unresolved/invalid) so callers like save can validate the
  // code via the API instead of trusting stale state.
  const lookupWorker = useCallback(async (ebNo: string = values.eb_no): Promise<number> => {
    if (!values.branch_id) {
      setError("Select a branch first");
      return 0;
    }
    if (!ebNo) {
      // Empty code (e.g. blurred after clearing): reset to a neutral state.
      setWorkerName("");
      setWorkerInvalid(false);
      setValues((prev) => ({ ...prev, eb_id: 0 }));
      clearLedger();
      return 0;
    }
    const request = ++lookupRef.current;
    lookingUpRef.current = ebNo;
    const isStale = () => request !== lookupRef.current;
    try {
      const { data, error: err } = await fetchWorkerByEbNo(
        values.branch_id,
        ebNo,
      );
      if (isStale()) return 0;
      if (err || !data?.data) {
        markWorkerInvalid();
        return 0;
      }
      const w = data.data as WorkerLookupResult;
      if (w.emp_status !== ACTIVE_EMP_STATUS) {
        markWorkerInvalid();
        return 0;
      }
      setWorkerName(w.worker_name);
      setWorkerInvalid(false);
      setEmpStatus(w.emp_status);
      setValues((prev) => ({ ...prev, eb_id: w.eb_id }));
      setError(null);

      const loaded = await loadLedger(values.branch_id, ebNo, undefined, isStale);
      if (isStale()) return 0;
      if (!loaded) {
        // Without the balance and holidays the dates would be wrong: look up again on save.
        setValues((prev) => ({ ...prev, eb_id: 0 }));
        return 0;
      }
      return w.eb_id;
    } catch {
      if (isStale()) return 0;
      markWorkerInvalid();
      return 0;
    } finally {
      if (!isStale()) lookingUpRef.current = "";
    }
  }, [values.branch_id, values.eb_no, markWorkerInvalid, loadLedger, clearLedger]);

  // Leaving the field looks a typed code up, unless that is done or under way.
  const lookupOnBlur = useCallback(() => {
    if (!values.eb_id && !lookingUpRef.current) void lookupWorker();
  }, [values.eb_id, lookupWorker]);

  const selectEmployee = useCallback((ebNo: string) => {
    const code = ebNo.trim().toUpperCase();
    updateEbNo(code);
    void lookupWorker(code);
  }, [updateEbNo, lookupWorker]);

  // Another branch means another employee: the code has to be looked up again.
  const updateBranch = useCallback((branchId: number) => {
    lookupRef.current += 1;
    lookingUpRef.current = "";
    setValues((prev) => ({ ...prev, branch_id: branchId, eb_no: "", eb_id: 0, pay_period_id: 0 }));
    setWorkerName("");
    setWorkerInvalid(false);
    clearLedger();
  }, [clearLedger]);

  const reset = useCallback(() => {
    setValues({ ...blankValues, branch_id: defaultBranchId });
    setStatusId(21);
    setWorkerName("");
    setWorkerInvalid(false);
    setEmpStatus(null);
    clearLedger();
    setSavedYears([]);
    setSavedPeriod(null);
    setApproveButton(false);
    setRejectButton(false);
    setError(null);
  }, [defaultBranchId, clearLedger]);

  // Blank form for the next leave, of the same branch, leave type and period.
  const startNext = useCallback(() => {
    lookupRef.current += 1;
    lookingUpRef.current = "";
    setValues((prev) => ({
      ...blankValues,
      branch_id: prev.branch_id,
      leave_type_id: prev.leave_type_id,
      pay_period_id: prev.pay_period_id,
    }));
    setWorkerName("");
    setWorkerInvalid(false);
    setEmpStatus(null);
    clearLedger();
    setError(null);
  }, [clearLedger]);

  // Apply the sidebar's default branch once it becomes available (create mode).
  useEffect(() => {
    if (mode !== "create" || !defaultBranchId) return;
    setValues((prev) =>
      prev.branch_id ? prev : { ...prev, branch_id: defaultBranchId },
    );
  }, [defaultBranchId, mode]);

  return {
    values,
    setValues,
    updateField,
    updateEbNo,
    selectEmployee,
    updateBranch,
    statusId,
    workerName,
    workerInvalid,
    empStatus,
    leaveTypeOptions,
    ledger,
    entitlements,
    employeeInfo,
    savedYears,
    periods,
    employees,
    savedPeriod,
    approveButton,
    rejectButton,
    loadingDetail,
    error,
    setError,
    lookupWorker,
    lookupOnBlur,
    startNext,
    reset,
  };
}
