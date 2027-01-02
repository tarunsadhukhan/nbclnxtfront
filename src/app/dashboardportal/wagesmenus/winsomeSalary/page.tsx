"use client";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  MenuItem,
  Paper,
  Snackbar,
  TextField,
  Typography,
} from "@mui/material";
import { DataGrid, GridColDef } from "@mui/x-data-grid";
import { z } from "zod";
import { fetchWithCookie } from "@/utils/apiClient2";
import { apiRoutesPortalMasters } from "@/utils/api";
import { useSidebarContext } from "@/components/dashboard/sidebarContext";

interface SalaryPeriod {
  code: string;
  name: string;
  from_date: string;
  to_date: string;
  locked: boolean;
  /** Employees with payable days in Staff Attendance, per sub group. */
  attendance: Record<string, number>;
  /** Employees already processed, per sub group. */
  processed: Record<string, number>;
}

interface SalarySetup {
  periods: SalaryPeriod[];
  sub_groups: string[];
}

interface SalaryRow {
  ecode: string;
  ename: string;
  gross: number;
  total_deduction: number;
  net_pay: number;
  [column: string]: string | number;
}

interface RunSummary {
  period_name: string;
  sub_group: string;
  employees: number;
  gross: number;
  total_deduction: number;
  net_pay: number;
  /** Employees without a Salary Rate Setup entry: their salary is zero. */
  no_rate: number;
}

const EMPTY_SETUP: Readonly<SalarySetup> = Object.freeze({ periods: [], sub_groups: [] });

const runSchema = z.object({
  pcode: z.string().min(1, "Period Cannot Be left Blank."),
  sub_group: z.string().min(1, "Please Select SubGroup."),
});

const money = (n: number | null | undefined) =>
  (n ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const dmy = (iso: string) => iso.split("-").reverse().join("/");

const periodLabel = (p: SalaryPeriod) => `${p.name} (${p.code})${p.locked ? " - Locked" : ""}`;

const amount = (field: string, headerName: string, width = 100): GridColDef<SalaryRow> => ({
  field, headerName, width, type: "number", valueFormatter: (v: number) => money(v),
});

const columns: GridColDef<SalaryRow>[] = [
  { field: "ecode", headerName: "EB NO", width: 90 },
  { field: "ename", headerName: "NAME", flex: 1, minWidth: 190 },
  { field: "dept_code", headerName: "DEPT", width: 70 },
  { field: "payable_days", headerName: "PAY DAYS", width: 90, type: "number" },
  { field: "ot_hrs", headerName: "OT HR", width: 75, type: "number" },
  amount("basic_rate", "BASIC RATE", 110),
  amount("basic", "BASIC", 110),
  amount("pf_adj", "PF ADJ"),
  amount("hra", "HRA"),
  amount("npf_adj", "NPF ADJ"),
  amount("ot_amt", "OT AMT"),
  amount("gross", "GROSS", 110),
  amount("pf", "PF"),
  amount("pf12", "VPF"),
  amount("esi", "ESI"),
  amount("tds", "TDS"),
  amount("advance", "ADVANCE"),
  amount("hrd", "HRD"),
  amount("frent", "F.RENT"),
  amount("chanda", "CHANDA"),
  amount("total_deduction", "DEDUCTION", 110),
  amount("sh_pay", "SH PAY"),
  amount("excess", "EXCESS"),
  amount("roff", "R.OFF", 80),
  amount("net_pay", "NET PAY", 110),
  amount("cumm_pf", "CUMM PF", 120),
  amount("loan_balance", "LOAN BAL", 110),
];

/**
 * Winsome Salary (legacy Smart-Eye Winsome "Process - F/N Wages", SType "Staff Salary") — runs the ported
 * SP_SalaryProcessing for one salary month and sub group, and lists the PaySalary rows.
 * Backend: pyhback src/hrms/winsomeSalaryProcess.py.
 */
export default function WinsomeSalaryPage() {
  const { selectedBranches } = useSidebarContext();
  const branchId = selectedBranches.length > 0 ? selectedBranches[0] : undefined;

  const [setup, setSetup] = useState<Readonly<SalarySetup>>(EMPTY_SETUP);
  const [pcode, setPcode] = useState("");
  const [subGroup, setSubGroup] = useState("");
  const [rows, setRows] = useState<SalaryRow[]>([]);
  const [loadingRows, setLoadingRows] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [snack, setSnack] = useState<string | null>(null);
  const [summary, setSummary] = useState<RunSummary | null>(null);
  /** Bumped after a run so the grid reloads even though the period and sub group are the same. */
  const [version, setVersion] = useState(0);

  const period = useMemo(() => setup.periods.find((p) => p.code === pcode), [setup, pcode]);
  const totals = useMemo(
    () => rows.reduce(
      (t, r) => ({ gross: t.gross + r.gross, ded: t.ded + r.total_deduction, net: t.net + r.net_pay }),
      { gross: 0, ded: 0, net: 0 },
    ),
    [rows],
  );

  const loadSetup = useCallback(async () => {
    if (branchId == null) return setSetup(EMPTY_SETUP);
    const { data, error: err } = await fetchWithCookie<{ data: SalarySetup }>(
      `${apiRoutesPortalMasters.WINSOME_SALARY_SETUP}?branch_id=${branchId}`,
      "GET",
    );
    if (err || !data) {
      setSetup(EMPTY_SETUP);
      return setError(err || "Failed to load salary periods");
    }
    setSetup(data.data);
  }, [branchId]);

  useEffect(() => {
    setPcode("");
    setSubGroup("");
    setSummary(null);
    setError(null);
    void loadSetup();
  }, [loadSetup]);

  useEffect(() => {
    setRows([]);
    if (branchId == null || !pcode || !subGroup) return;
    let current = true; // a slower answer for an earlier choice must not replace the newer one
    setLoadingRows(true);
    const params = new URLSearchParams({ branch_id: String(branchId), pcode, sub_group: subGroup });
    void fetchWithCookie<{ data: SalaryRow[] }>(
      `${apiRoutesPortalMasters.WINSOME_SALARY_RESULT}?${params}`,
      "GET",
    ).then(({ data, error: err }) => {
      if (!current) return;
      setLoadingRows(false);
      if (err || !data) return setError(err || "Failed to load the processed salary");
      setRows(data.data);
    });
    return () => {
      current = false;
      setLoadingRows(false);
    };
  }, [branchId, pcode, subGroup, version]);

  const choose = (change: () => void) => {
    change();
    setSummary(null);
    setError(null);
  };

  const askProcess = () => {
    const parsed = runSchema.safeParse({ pcode, sub_group: subGroup });
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    setError(null);
    setConfirmOpen(true);
  };

  const handleProcess = async () => {
    setConfirmOpen(false);
    setSummary(null);
    setRunning(true);
    const { data, error: err } = await fetchWithCookie<{ message: string; data: RunSummary }>(
      apiRoutesPortalMasters.WINSOME_SALARY_RUN,
      "POST",
      { branch_id: branchId, pcode, sub_group: subGroup },
    );
    setRunning(false);
    if (err || !data) return setError(err || "Salary processing failed");
    setSummary(data.data);
    setSnack(data.message);
    setVersion((v) => v + 1);
    void loadSetup();
  };

  const attendance = period?.attendance[subGroup] ?? 0;
  const processed = period?.processed[subGroup] ?? 0;
  const chosen = period != null && subGroup !== "";

  return (
    <Box sx={{ p: 2, display: "flex", flexDirection: "column", gap: 2 }}>
      <Typography variant="h6">Process - Staff Salary (Winsome)</Typography>

      <Paper variant="outlined" sx={{ p: 2, display: "flex", flexDirection: "column", gap: 2 }}>
        {branchId == null && <Alert severity="info">Select a company and branch in the sidebar.</Alert>}
        {error && <Alert severity="error" onClose={() => setError(null)}>{error}</Alert>}
        {period?.locked && (
          <Alert severity="warning">Salary month {period.name} is locked. It can be viewed but not processed.</Alert>
        )}
        {chosen && !period.locked && attendance === 0 && (
          <Alert severity="warning">
            No Staff Attendance with payable days for {subGroup} in {period.name}. Enter it under STAFF &gt; Staff
            Attendance first.
          </Alert>
        )}
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "repeat(4, 1fr)" }, gap: 2 }}>
          <TextField select size="small" label="SubGroup" required value={subGroup} disabled={running}
            onChange={(e) => choose(() => setSubGroup(e.target.value))}>
            {setup.sub_groups.map((g) => <MenuItem key={g} value={g}>{g}</MenuItem>)}
          </TextField>
          <Autocomplete
            size="small"
            options={setup.periods}
            value={period ?? null}
            disabled={running}
            getOptionLabel={periodLabel}
            isOptionEqualToValue={(o, v) => o.code === v.code}
            onChange={(_, v) => choose(() => setPcode(v ? v.code : ""))}
            renderInput={(params) => <TextField {...params} label="Period" required />}
          />
          <TextField size="small" label="From Date" value={period ? dmy(period.from_date) : ""} disabled />
          <TextField size="small" label="To Date" value={period ? dmy(period.to_date) : ""} disabled />
        </Box>
        {chosen && (
          <Typography variant="body2" color="text.secondary">
            Employees with payable days: {attendance} | Already processed: {processed}
          </Typography>
        )}
        <Box sx={{ display: "flex", gap: 1 }}>
          <Button variant="contained" onClick={askProcess}
            disabled={running || branchId == null || period?.locked || (chosen && attendance === 0)}>
            {running ? "Processing..." : "Process"}
          </Button>
          <Button disabled={running} onClick={() => choose(() => { setPcode(""); setSubGroup(""); })}>Reset</Button>
        </Box>
        {summary && (
          <Alert severity="success">
            {summary.period_name} {summary.sub_group}: {summary.employees} employees - Gross {money(summary.gross)} -
            Deduction {money(summary.total_deduction)} - Net Pay {money(summary.net_pay)}
          </Alert>
        )}
        {summary != null && summary.no_rate > 0 && (
          <Alert severity="warning">
            {summary.no_rate} employee(s) have no basic in Salary Rate Setup, so their basic is zero.
          </Alert>
        )}
      </Paper>

      {chosen && (
        <Paper variant="outlined" sx={{ p: 2, display: "flex", flexDirection: "column", gap: 1 }}>
          <Typography variant="body2" sx={{ textAlign: "right" }}>
            Gross {money(totals.gross)} | Deduction {money(totals.ded)} | Net {money(totals.net)}
          </Typography>
          <DataGrid
            autoHeight
            rows={rows}
            getRowId={(r) => r.ecode}
            columns={columns}
            loading={loadingRows}
            initialState={{ pagination: { paginationModel: { pageSize: 50 } } }}
            pageSizeOptions={[25, 50, 100]}
            localeText={{ noRowsLabel: "Not processed yet" }}
            disableRowSelectionOnClick
            density="compact"
          />
        </Paper>
      )}

      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)}>
        <DialogTitle>Process Staff Salary</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Do you want to process the {subGroup} salary for {period?.name}?
            {processed > 0 && ` The ${processed} rows already processed are replaced.`} All earlier salary months get
            locked: their Staff Attendance and salary can no longer be changed.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmOpen(false)}>No</Button>
          <Button variant="contained" onClick={() => void handleProcess()}>Yes</Button>
        </DialogActions>
      </Dialog>
      <Snackbar open={snack != null} autoHideDuration={4000} onClose={() => setSnack(null)}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}>
        <Alert severity="success" onClose={() => setSnack(null)} sx={{ width: "100%" }}>{snack}</Alert>
      </Snackbar>
    </Box>
  );
}
