"use client";

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Alert,
  Box,
  Checkbox,
  FormControlLabel,
  Paper,
  Snackbar,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { Button } from "@/components/ui/button";
import { useSelectedCompanyCoId } from "@/hooks/use-selected-company-coid";
import { useSidebarContext } from "@/components/dashboard/sidebarContext";
import {
  approveLeaveRequest,
  createLeaveRequest,
  rejectLeaveRequest,
  updateLeaveRequest,
} from "@/utils/hrmsService";
import LeaveBalancePanel from "./_components/LeaveBalancePanel";
import LeaveYearGrid from "./_components/LeaveYearGrid";
import {
  type FormMode,
  useLeaveRequestForm,
} from "./hooks/useLeaveRequestForm";
import { focusNextEmptyField, focusNextField } from "./utils/focusNext";
import { allocateLeaveYears } from "./utils/leaveYears";
import {
  addDays,
  computeLeaveSpan,
  splitNonWorkingDays,
  DAYS_OF_WEEK,
  type DayOff,
  MAX_LEAVE_DAYS,
} from "./utils/leaveSpan";
import { leaveRequestFormSchema } from "./utils/schema";
import { STATUS_COLOR, STATUS_LABELS } from "../types/leaveRequestTypes";
import EmployeeCodeSelect from "../_components/EmployeeCodeSelect";
import LeaveTypeSelect from "../_components/LeaveTypeSelect";
import PeriodSelect from "../_components/PeriodSelect";
import SearchSelect from "../_components/SearchSelect";
import { formatIsoDate } from "../utils/leaveProcess";

const LIST_PATH = "/dashboardportal/hrms/LeaveRequest";

const DAYS_MESSAGE = `No of Days Leave must be a whole number from 1 to ${MAX_LEAVE_DAYS}`;

const countLeaveDays = (fromDate: string, toDate: string, nonWorkingDays: number): number => {
  const from = new Date(fromDate);
  const to = new Date(toDate);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return 0;
  const spanDays = Math.round((to.getTime() - from.getTime()) / 86_400_000) + 1;
  return Math.max(spanDays - (nonWorkingDays || 0), 0);
};

const DAY_OFF_OPTIONS: readonly DayOff[] = Object.freeze(["" as const, ...DAYS_OF_WEEK]);

function CreateLeaveRequestContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { coId } = useSelectedCompanyCoId();
  const { selectedCompany, selectedBranches } = useSidebarContext();

  const mode = (searchParams.get("mode") ?? "create") as FormMode;
  const id = searchParams.get("id");

  // Branch dropdown options = branches active in the left sidebar; the first
  // sidebar-selected branch is the default for a new leave request.
  const branchOptions = useMemo(
    () =>
      (selectedCompany?.branches ?? []).filter((b) =>
        selectedBranches.includes(b.branch_id),
      ),
    [selectedCompany, selectedBranches],
  );
  const defaultBranchId = selectedBranches[0] ?? 0;

  const {
    values: entered,
    updateField,
    updateEbNo,
    selectEmployee,
    updateBranch,
    statusId,
    workerName,
    workerInvalid,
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
  } = useLeaveRequestForm({ coId: coId ?? "", defaultBranchId, mode, id });

  // After a choice in a dropdown the entry goes on in the next field.
  const formRef = useRef<HTMLDivElement>(null);
  const goToNextField = () => focusNextField(formRef.current);
  const goToNextEmptyField = () => focusNextEmptyField(formRef.current);
  // After a save, once the form is shown blank: on to Employee Code, the first field cleared.
  const [savedCount, setSavedCount] = useState(0);
  useEffect(() => {
    if (savedCount) focusNextEmptyField(formRef.current);
  }, [savedCount]);

  const [saving, setSaving] = useState(false);
  const [snackbar, setSnackbar] = useState<{
    open: boolean;
    message: string;
    severity: "success" | "error";
  }>({ open: false, message: "", severity: "success" });

  const isView = mode === "view";
  const canEdit =
    mode !== "view" && ![3, 4, 6].includes(statusId) && !loadingDetail;
  const canApprove = mode !== "create" && approveButton && !isView;
  const canReject = mode !== "create" && rejectButton && !isView;

  const showSnack = useCallback(
    (message: string, severity: "success" | "error") =>
      setSnackbar({ open: true, message, severity }),
    [],
  );

  const entitlement = entitlements.find(
    (e) => e.leave_type_id === entered.leave_type_id,
  );

  // A leave is entered as From Date, days and day off; the holidays and other dates
  // are calculated. An existing leave keeps its saved dates until one of these
  // inputs is changed. `daysText` is null until then: the days of the dates.
  const byDays = canEdit;
  const [daysText, setDaysText] = useState<string | null>(null);
  const dayOff = entered.day_off;
  const [spanChanged, setSpanChanged] = useState(false);
  const calculated = byDays && (mode === "create" || spanChanged);

  const span = useMemo(() => {
    if (!calculated) return null;
    const days =
      daysText === null
        ? countLeaveDays(entered.leave_from_date, entered.leave_to_date, entered.non_working_days)
        : /^\d+$/.test(daysText)
          ? Number(daysText)
          : 0;
    return computeLeaveSpan(entered.leave_from_date, days, dayOff, employeeInfo.holidays);
  }, [
    calculated,
    daysText,
    entered.leave_from_date,
    entered.leave_to_date,
    entered.non_working_days,
    dayOff,
    employeeInfo.holidays,
  ]);

  const values = useMemo(
    () =>
      calculated
        ? {
            ...entered,
            leave_to_date: span?.toDate ?? "",
            non_working_days: span ? span.restDays + span.holidays : 0,
          }
        : entered,
    [calculated, entered, span],
  );

  // Actual leave days = inclusive date span minus non-working days.
  const leaveDays = countLeaveDays(
    values.leave_from_date,
    values.leave_to_date,
    values.non_working_days,
  );
  const daysShown = daysText ?? (leaveDays ? String(leaveDays) : "");

  // Until an input is changed, an existing leave shows its saved days off.
  const daysOff =
    span ??
    (calculated
      ? { restDays: 0, holidays: 0 }
      : splitNonWorkingDays(
          entered.leave_from_date,
          entered.leave_to_date,
          entered.non_working_days,
          employeeInfo.holidays,
        ));
  // Older leaves have rest days but no day off saved; it is needed to change them.
  const [savedRestDays, setSavedRestDays] = useState(0);
  const restDaysToKeep = mode !== "edit" ? 0 : spanChanged ? savedRestDays : daysOff.restDays;

  // Changes an input of the calculation; the days shown so far become the input.
  const changeSpan = (change: () => void) => {
    if (!calculated) setSavedRestDays(daysOff.restDays);
    setDaysText(daysShown);
    setSpanChanged(true);
    change();
  };

  // Paid leave: days per leave year, oldest first, limited by the balance. View
  // shows the split as saved. Null for a leave type that has no balance.
  const leaveYears = useMemo(() => {
    if (isView) {
      return savedYears.length
        ? { years: savedYears, available: 0, exceeded: false }
        : null;
    }
    return entitlement ? allocateLeaveYears(entitlement.years, leaveDays) : null;
  }, [isView, savedYears, entitlement, leaveDays]);

  // Until a leave type is chosen the employee's paid leave balance is shown as is.
  const balanceYears =
    leaveYears?.years ??
    (values.leave_type_id ? undefined : entitlements[0]?.years);

  // The fortnight a paid leave is entered in; the leave has to end by its end.
  const periodOptions = useMemo(
    () =>
      savedPeriod &&
      !periods.some((p) => p.pay_period_id === savedPeriod.pay_period_id)
        ? [savedPeriod, ...periods]
        : periods,
    [periods, savedPeriod],
  );
  const periodEnd =
    periodOptions.find((p) => p.pay_period_id === values.pay_period_id)
      ?.to_date ?? "";
  // Only a paid leave keeps a period; until the employee and leave type are both
  // known it can be chosen in advance.
  const periodUsed =
    Boolean(leaveYears) || (!isView && (!values.leave_type_id || !values.eb_id));
  const afterPeriod = Boolean(
    leaveYears &&
      periodEnd &&
      values.leave_to_date > periodEnd &&
      !values.continue_leave,
  );

  // Saving is possible once every required field is filled; To Date follows from the days.
  const requiredFilled = Boolean(
    values.branch_id &&
      values.leave_type_id &&
      values.eb_id &&
      (!leaveYears || values.pay_period_id) &&
      values.leave_from_date &&
      values.leave_to_date &&
      leaveDays > 0 &&
      values.leave_purpose.trim(),
  );

  const validateAndGetPayload = useCallback((ebId: number) => {
    const parsed = leaveRequestFormSchema.safeParse({ ...values, eb_id: ebId });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const firstError =
        calculated && issue?.path[0] === "leave_to_date"
          ? DAYS_MESSAGE
          : (issue?.message ?? "Validation failed");
      showSnack(firstError, "error");
      return null;
    }
    if (leaveYears && !parsed.data.pay_period_id) {
      showSnack("Period is required for a paid leave", "error");
      return null;
    }
    if (afterPeriod) {
      showSnack("To Date cannot be after the end of the period", "error");
      return null;
    }
    if (leaveYears?.exceeded) {
      showSnack(
        `Leave days (${leaveDays}) exceed the paid leave balance (${leaveYears.available})`,
        "error",
      );
      return null;
    }
    return {
      branch_id: parsed.data.branch_id,
      eb_id: parsed.data.eb_id,
      leave_type_id: parsed.data.leave_type_id,
      pay_period_id: leaveYears ? parsed.data.pay_period_id : undefined,
      leave_from_date: parsed.data.leave_from_date,
      leave_to_date: parsed.data.leave_to_date,
      non_working_days: parsed.data.non_working_days,
      day_off: parsed.data.day_off,
      continue_leave: leaveYears ? parsed.data.continue_leave : undefined,
      leave_purpose: parsed.data.leave_purpose,
    };
  }, [values, showSnack, leaveYears, leaveDays, afterPeriod, calculated]);

  const handleSave = useCallback(async () => {
    // Resolve the emp code via API if it hasn't been (e.g. save clicked before
    // the blur lookup ran), then validate against that fresh eb_id.
    let ebId = values.eb_id;
    if (values.eb_no && !ebId) {
      ebId = await lookupWorker();
      // The balance and holidays just loaded can change the calculated dates.
      if (ebId) {
        showSnack("Employee details loaded. Check the leave and save again.", "error");
        return;
      }
    }
    const payload = validateAndGetPayload(ebId);
    if (!payload) return;
    setSaving(true);
    try {
      if (mode === "create") {
        const res = await createLeaveRequest(payload);
        if (res?.error) throw new Error(res.error);
        // The page stays open for the next entry, until Back.
        showSnack(`Leave of ${workerName || values.eb_no} saved as Approved`, "success");
        startNext();
        setDaysText(null);
        setSpanChanged(false);
        setSavedCount((count) => count + 1);
      } else if (mode === "edit" && id) {
        const res = await updateLeaveRequest(id, payload);
        if (res?.error) throw new Error(res.error);
        showSnack("Leave request updated", "success");
        router.push(LIST_PATH);
      }
    } catch (err: unknown) {
      showSnack(err instanceof Error ? err.message : "Save failed", "error");
    } finally {
      setSaving(false);
    }
  }, [
    values.eb_id,
    values.eb_no,
    lookupWorker,
    validateAndGetPayload,
    mode,
    id,
    router,
    showSnack,
    workerName,
    startNext,
  ]);

  const handleApprove = useCallback(async () => {
    if (!id) return;
    setSaving(true);
    try {
      const res = await approveLeaveRequest(id, { branch_id: values.branch_id });
      if (res?.error) throw new Error(res.error);
      showSnack("Leave request approved", "success");
      router.push(LIST_PATH);
    } catch (err: unknown) {
      showSnack(err instanceof Error ? err.message : "Approval failed", "error");
    } finally {
      setSaving(false);
    }
  }, [id, values.branch_id, router, showSnack]);

  const handleReject = useCallback(async () => {
    if (!id) return;
    setSaving(true);
    try {
      const res = await rejectLeaveRequest(id, { branch_id: values.branch_id });
      if (res?.error) throw new Error(res.error);
      showSnack("Leave request rejected", "success");
      router.push(LIST_PATH);
    } catch (err: unknown) {
      showSnack(err instanceof Error ? err.message : "Rejection failed", "error");
    } finally {
      setSaving(false);
    }
  }, [id, values.branch_id, router, showSnack]);

  const titleText = useMemo(() => {
    if (mode === "view") return "View Leave Request";
    if (mode === "edit") return "Edit Leave Request";
    return "Apply Leave";
  }, [mode]);

  const leaveDaysInvalid =
    (calculated
      ? Boolean(values.leave_from_date && daysText)
      : Boolean(values.leave_from_date && values.leave_to_date)) && leaveDays <= 0;

  const daysField = (
    <TextField
      label="No of Days Leave"
      size="small"
      value={byDays ? daysShown : leaveDays}
      onChange={(e) => changeSpan(() => setDaysText(e.target.value.trim()))}
      error={leaveDaysInvalid || Boolean(leaveYears?.exceeded)}
      helperText={
        leaveDaysInvalid
          ? byDays
            ? `Whole number from 1 to ${MAX_LEAVE_DAYS}`
            : "Must be greater than 0"
          : leaveYears?.exceeded
            ? `Balance is ${leaveYears.available}`
            : undefined
      }
      InputProps={{ readOnly: !byDays }}
      inputProps={{ inputMode: "numeric" }}
      required={byDays}
    />
  );

  return (
    <Box className="flex flex-col gap-2 px-4 py-2">
      <Box className="flex items-center justify-between">
        <Stack direction="row" spacing={2} alignItems="center">
          <Typography variant="h5">{titleText}</Typography>
          {mode !== "create" ? (
            <Box
              component="span"
              sx={{
                px: 1.5,
                py: 0.25,
                borderRadius: 1,
                fontSize: 12,
                fontWeight: 500,
                bgcolor: `${STATUS_COLOR[statusId] ?? "default"}.light`,
                color: `${STATUS_COLOR[statusId] ?? "default"}.contrastText`,
                border: "1px solid",
                borderColor: `${STATUS_COLOR[statusId] ?? "default"}.main`,
              }}
            >
              {STATUS_LABELS[statusId] ?? "Unknown"}
            </Box>
          ) : null}
        </Stack>
        <Box className="flex gap-2">
          <Button variant="outline" onClick={() => router.push(LIST_PATH)}>
            Back
          </Button>
          {canApprove ? (
            <Button onClick={handleApprove} disabled={saving}>
              Approve
            </Button>
          ) : null}
          {canReject ? (
            <Button
              variant="destructive"
              onClick={handleReject}
              disabled={saving}
            >
              Reject
            </Button>
          ) : null}
        </Box>
      </Box>

      {error ? <Alert severity="error">{error}</Alert> : null}

      <Paper className="px-4 py-2" ref={formRef}>
        <Typography variant="subtitle1" className="font-semibold" sx={{ mb: 1 }}>
          Leave Details
        </Typography>
        <Box className="flex flex-col gap-4">
          {/* Row 1: leave type and employee */}
          <Box
            className="grid gap-4"
            sx={{ gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", md: "0.75fr 1fr 1fr 1.25fr" } }}
          >
            <SearchSelect
              label="Branch"
              options={branchOptions}
              value={branchOptions.find((b) => b.branch_id === values.branch_id) ?? null}
              onChange={(branch) => updateBranch(branch?.branch_id ?? 0)}
              onPicked={goToNextField}
              getKey={(b) => b.branch_id}
              getLabel={(b) => b.branch_name}
              noOptionsText="No branch found"
              disabled={isView || mode === "edit"}
              required
            />
            <LeaveTypeSelect
              options={leaveTypeOptions}
              value={values.leave_type_id ? String(values.leave_type_id) : ""}
              onChange={(leaveTypeId) => updateField("leave_type_id", Number(leaveTypeId))}
              onPicked={mode === "create" ? goToNextEmptyField : goToNextField}
              disabled={isView || !canEdit}
              required
            />
            <EmployeeCodeSelect
              employees={employees}
              value={values.eb_no}
              onType={updateEbNo}
              onSelect={(ebNo) => {
                selectEmployee(ebNo);
                goToNextEmptyField();
              }}
              onBlur={lookupOnBlur}
              autoFocus={mode === "create"}
              disabled={isView || mode === "edit"}
            />
            <TextField
              label="Worker Name"
              size="small"
              value={workerName}
              placeholder={workerInvalid ? "Invalid Emp code/Name" : undefined}
              error={workerInvalid}
              InputProps={{ readOnly: true }}
              sx={
                workerInvalid
                  ? {
                      "& .MuiInputBase-input::placeholder": {
                        color: "error.main",
                        opacity: 1,
                      },
                    }
                  : undefined
              }
            />
          </Box>

          {/* Row 2: period, dates and day counts */}
          <Box
            className="grid gap-4"
            sx={{ gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", md: "repeat(5, 1fr)" } }}
          >
            <PeriodSelect
              periods={periodOptions}
              value={periodUsed ? values.pay_period_id : 0}
              onChange={(payPeriodId) => updateField("pay_period_id", payPeriodId)}
              onPicked={goToNextField}
              disabled={isView || !canEdit || !periodUsed}
              helperText={
                !periodUsed
                  ? "Only for paid leave"
                  : periodEnd
                    ? `F/N ends ${formatIsoDate(periodEnd)}`
                    : undefined
              }
              required={Boolean(leaveYears)}
            />
            <TextField
              label="From Date"
              type="date"
              size="small"
              value={values.leave_from_date}
              onChange={(e) => {
                const from = e.target.value;
                if (byDays) changeSpan(() => updateField("leave_from_date", from));
                else updateField("leave_from_date", from);
              }}
              disabled={isView || !canEdit}
              InputLabelProps={{ shrink: true }}
              required
            />
            {daysField}
            {byDays ? (
              <>
                <SearchSelect<DayOff>
                  label="D/Off"
                  options={DAY_OFF_OPTIONS}
                  value={dayOff}
                  onChange={(day) => changeSpan(() => updateField("day_off", day ?? ""))}
                  onPicked={goToNextField}
                  getKey={(day) => day}
                  getLabel={(day) => day || "None"}
                  noOptionsText="No day found"
                  helperText={
                    restDaysToKeep && !dayOff
                      ? `Saved with ${restDaysToKeep} rest day(s). Select the day off before changing the leave`
                      : undefined
                  }
                />
                <TextField
                  label="Rest Day"
                  size="small"
                  value={daysOff.restDays}
                  InputProps={{ readOnly: true }}
                />
                <TextField
                  label="Holiday"
                  size="small"
                  value={daysOff.holidays}
                  InputProps={{ readOnly: true }}
                />
              </>
            ) : (
              <>
              <TextField
                label="D/Off"
                size="small"
                value={dayOff || "None"}
                disabled
                InputProps={{ readOnly: true }}
              />
              <TextField
                label="Non Working Days"
                size="small"
                value={values.non_working_days}
                disabled
                InputProps={{ readOnly: true }}
              />
              </>
            )}
            <TextField
              label="To Date"
              type="date"
              size="small"
              value={values.leave_to_date}
              onChange={(e) => updateField("leave_to_date", e.target.value)}
              disabled={isView || !canEdit}
              error={afterPeriod}
              helperText={afterPeriod ? "After the end of the period" : undefined}
              InputLabelProps={{ shrink: true }}
              InputProps={{ readOnly: byDays }}
              required
            />
            {byDays ? (
              <>
                <TextField
                  label="Join Date"
                  type="date"
                  size="small"
                  value={addDays(values.leave_to_date, 1)}
                  InputLabelProps={{ shrink: true }}
                  InputProps={{ readOnly: true }}
                />
                {leaveYears ? (
                  <FormControlLabel
                    label="Allow Continue Leave"
                    control={
                      <Checkbox
                        size="small"
                        checked={values.continue_leave}
                        onChange={(e) => updateField("continue_leave", e.target.checked)}
                      />
                    }
                  />
                ) : null}
              </>
            ) : null}
          </Box>

          <TextField
            label="Reason"
            size="small"
            multiline
            minRows={2}
            value={values.leave_purpose}
            onChange={(e) => updateField("leave_purpose", e.target.value)}
            disabled={isView || !canEdit}
            fullWidth
            required
          />

          {/* The chosen employee, for information, and the save button at the right */}
          {employeeInfo.department || employeeInfo.lastWorkingDate || canEdit ? (
            <Box
              className="grid gap-4"
              sx={{ gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", md: "repeat(4, 1fr)" } }}
            >
              {employeeInfo.department ? (
                <TextField
                  label="Department"
                  size="small"
                  value={employeeInfo.department}
                  InputProps={{ readOnly: true }}
                  inputProps={{ tabIndex: -1 }}
                />
              ) : null}
              {employeeInfo.lastWorkingDate ? (
                <TextField
                  label="Last Working"
                  size="small"
                  value={formatIsoDate(employeeInfo.lastWorkingDate)}
                  InputProps={{ readOnly: true }}
                  inputProps={{ tabIndex: -1 }}
                />
              ) : null}
              {canEdit ? (
                <Box sx={{ gridColumn: { sm: 2, md: 4 }, justifySelf: "end" }}>
                  <Button onClick={handleSave} disabled={saving || !requiredFilled}>
                    {saving ? "Saving..." : mode === "create" ? "Create" : "Update"}
                  </Button>
                </Box>
              ) : null}
            </Box>
          ) : null}
        </Box>
      </Paper>

      <Box
        className="grid items-start gap-2"
        sx={{ gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" } }}
      >
        {balanceYears ? <LeaveYearGrid years={balanceYears} /> : null}
        <LeaveBalancePanel
          ledger={ledger}
          selectedLeaveTypeId={values.leave_type_id}
        />
      </Box>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => {
          setSnackbar((s) => ({ ...s, open: false }));
          setError(null);
        }}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert severity={snackbar.severity} variant="filled">
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}

export default function CreateLeaveRequestPage() {
  return (
    <Suspense
      fallback={
        <Box className="p-4">
          <Typography>Loading...</Typography>
        </Box>
      }
    >
      <CreateLeaveRequestContent />
    </Suspense>
  );
}
