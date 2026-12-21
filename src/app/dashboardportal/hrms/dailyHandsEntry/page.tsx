"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  MenuItem,
  Paper,
  Snackbar,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { fetchWithCookie } from "@/utils/apiClient2";
import { apiRoutesPortalMasters } from "@/utils/api";
import { useSidebarContext } from "@/components/dashboard/sidebarContext";
import { yesterdayIso } from "@/components/reports/reportDates";

interface EntryRow {
  row_id: number;
  row_name: string;
  /** Total label of the row's section ("" = no total row). */
  section: string;
}
interface EntryValue {
  row_id: number;
  shift: string;
  abbr: string;
  hands: number;
}
interface EntrySetup {
  rows: EntryRow[];
  columns: string[];
  shifts: string[];
  values: EntryValue[];
}

const keyOf = (rowId: number, shift: string, abbr: string) => `${rowId}|${shift}|${abbr}`;
const num = (v: string | undefined) => {
  const n = Number(v);
  return v && Number.isFinite(n) ? n : 0;
};
const fmt = (n: number) => (n ? String(Math.round(n * 100) / 100) : "");

const headCell = { fontWeight: 600, backgroundColor: "#1f2a4d", color: "#fff", whiteSpace: "nowrap" } as const;
const totalCell = { fontWeight: 600, backgroundColor: "#eef4e0" } as const;

/**
 * HRMS > Daily Hands Entry — the hands of the staff rows of NBJCL Reports > Attendance Register >
 * Daily Shift Wise Hands (201 CLERK ... 303 Cont.Labour), typed per date, main shift and column as on the
 * legacy DLY HAND workbook. The report adds them to the hands it counts from attendance.
 */
export default function DailyHandsEntryPage() {
  const { selectedCompany, selectedBranches } = useSidebarContext();
  const branches = useMemo(() => selectedCompany?.branches ?? [], [selectedCompany?.branches]);
  const [branchId, setBranchId] = useState<number | "">("");
  const [date, setDate] = useState(yesterdayIso());
  const [setup, setSetup] = useState<EntrySetup | null>(null);
  const [cells, setCells] = useState<Record<string, string>>({});
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [snackbar, setSnackbar] = useState<{ open: boolean; message: string; severity: "success" | "error" }>({
    open: false,
    message: "",
    severity: "success",
  });
  // the branch comes from browser storage: pick it after mount, else server and client HTML differ
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (branchId === "" && selectedBranches.length > 0) setBranchId(selectedBranches[0]);
  }, [branchId, selectedBranches]);

  const load = useCallback(async () => {
    if (branchId === "" || !date) return;
    setLoading(true);
    setError(null);
    const qs = new URLSearchParams({ branch_id: String(branchId), date });
    const { data, error: err } = await fetchWithCookie<{ data: EntrySetup }>(
      `${apiRoutesPortalMasters.NBJCL_HANDS_ENTRY}?${qs.toString()}`,
    );
    setLoading(false);
    if (err || !data) {
      setSetup(null);
      setError(err ?? "Failed to load the hands");
      return;
    }
    const next: Record<string, string> = {};
    for (const v of data.data.values) next[keyOf(v.row_id, v.shift, v.abbr)] = String(v.hands);
    setSetup(data.data);
    setCells(next);
    setDirty(false);
  }, [branchId, date]);

  useEffect(() => {
    load();
  }, [load]);

  const save = async () => {
    if (!setup || branchId === "") return;
    const values: EntryValue[] = [];
    for (const r of setup.rows)
      for (const s of setup.shifts)
        for (const a of setup.columns) {
          const h = num(cells[keyOf(r.row_id, s, a)]);
          if (h) values.push({ row_id: r.row_id, shift: s, abbr: a, hands: h });
        }
    setSaving(true);
    const { data, error: err } = await fetchWithCookie<{ message: string }>(
      apiRoutesPortalMasters.NBJCL_HANDS_ENTRY,
      "POST",
      { branch_id: branchId, date, values },
    );
    setSaving(false);
    if (err || !data) {
      setSnackbar({ open: true, message: err ?? "Save failed", severity: "error" });
      return;
    }
    setDirty(false);
    setSnackbar({ open: true, message: data.message, severity: "success" });
  };

  /** Moving to another branch / date drops unsaved hands: ask first. */
  const keepEdits = () => !dirty || window.confirm("Discard the hands not saved yet?");

  const setCell = (k: string, v: string) => {
    if (v !== "" && !/^\d{0,5}(\.\d{0,2})?$/.test(v)) return; // up to 2 decimals, no sign
    setCells((c) => ({ ...c, [k]: v }));
    setDirty(true);
  };

  const shiftTotal = (rowIds: number[], s: string, a?: string) =>
    rowIds.reduce(
      (t, id) => t + (a ? num(cells[keyOf(id, s, a)]) : (setup?.columns ?? []).reduce((u, c) => u + num(cells[keyOf(id, s, c)]), 0)),
      0,
    );

  // rows grouped by their section (consecutive rows sharing a total label), each closed by its total row
  const sections = useMemo(() => {
    const out: { label: string; rows: EntryRow[] }[] = [];
    for (const r of setup?.rows ?? []) {
      const last = out[out.length - 1];
      if (last && last.label === r.section) last.rows.push(r);
      else out.push({ label: r.section, rows: [r] });
    }
    return out;
  }, [setup?.rows]);

  const totalCells = (rowIds: number[]) => (
    <>
      {setup!.shifts.map((s) => (
        <React.Fragment key={s}>
          {setup!.columns.map((a) => (
            <TableCell key={a} align="center" sx={totalCell}>
              {fmt(shiftTotal(rowIds, s, a))}
            </TableCell>
          ))}
          <TableCell align="center" sx={totalCell}>
            {fmt(shiftTotal(rowIds, s))}
          </TableCell>
        </React.Fragment>
      ))}
      <TableCell align="center" sx={totalCell}>
        {fmt(setup!.shifts.reduce((t, s) => t + shiftTotal(rowIds, s), 0))}
      </TableCell>
    </>
  );

  return (
    <Box className="p-4 flex flex-col gap-4">
      <Typography variant="h5">Daily Hands Entry</Typography>
      <Typography variant="body2" color="text.secondary">
        Hands of the staff rows, added to the attendance hands on NBJCL Reports → Daily Shift Wise Hands.
      </Typography>
      {mounted && branches.length === 0 && <Alert severity="info">Select a company in the sidebar.</Alert>}

      <Box className="flex flex-wrap items-center gap-3">
        <TextField
          select
          size="small"
          label="Branch"
          value={branchId}
          onChange={(e) => keepEdits() && setBranchId(Number(e.target.value))}
          sx={{ minWidth: 220 }}
        >
          {branches.map((b) => (
            <MenuItem key={b.branch_id} value={b.branch_id}>
              {b.branch_name}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          type="date"
          size="small"
          label="Date"
          value={date}
          onChange={(e) => keepEdits() && setDate(e.target.value)}
          InputLabelProps={{ shrink: true }}
        />
        <Button variant="contained" onClick={save} disabled={!setup || saving || loading || !dirty}>
          {saving ? "Saving…" : "Save"}
        </Button>
        {dirty && <Typography variant="body2" color="warning.main">Unsaved changes</Typography>}
      </Box>

      {error && <Alert severity="error">{error}</Alert>}

      {loading ? (
        <Box className="flex justify-center p-8">
          <CircularProgress />
        </Box>
      ) : (
        setup && (
          <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: "70vh" }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell rowSpan={2} sx={{ ...headCell, minWidth: 210, left: 0, zIndex: 4 }}>
                    DEPT
                  </TableCell>
                  {setup.shifts.map((s) => (
                    <TableCell key={s} align="center" colSpan={setup.columns.length + 1} sx={headCell}>
                      {s} SHIFT
                    </TableCell>
                  ))}
                  <TableCell rowSpan={2} align="center" sx={headCell}>
                    GRAND TOTAL
                  </TableCell>
                </TableRow>
                <TableRow>
                  {setup.shifts.map((s) => (
                    <React.Fragment key={s}>
                      {setup.columns.map((a) => (
                        <TableCell key={a} align="center" sx={{ ...headCell, top: 37 }}>
                          {a}
                        </TableCell>
                      ))}
                      <TableCell align="center" sx={{ ...headCell, top: 37 }}>
                        TOTAL
                      </TableCell>
                    </React.Fragment>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {sections.map((sec, i) => (
                  <React.Fragment key={`${sec.label}-${i}`}>
                    {sec.rows.map((r) => (
                      <TableRow key={r.row_id} hover>
                        <TableCell sx={{ whiteSpace: "nowrap" }}>{r.row_name}</TableCell>
                        {setup.shifts.map((s) => (
                          <React.Fragment key={s}>
                            {setup.columns.map((a) => {
                              const k = keyOf(r.row_id, s, a);
                              return (
                                <TableCell key={a} sx={{ p: 0.5 }}>
                                  <TextField
                                    size="small"
                                    value={cells[k] ?? ""}
                                    onChange={(e) => setCell(k, e.target.value)}
                                    inputProps={{ inputMode: "decimal", style: { textAlign: "center", padding: "4px 2px" } }}
                                    sx={{ width: 64 }}
                                  />
                                </TableCell>
                              );
                            })}
                            <TableCell align="center" sx={{ fontWeight: 600 }}>
                              {fmt(shiftTotal([r.row_id], s))}
                            </TableCell>
                          </React.Fragment>
                        ))}
                        <TableCell align="center" sx={{ fontWeight: 600 }}>
                          {fmt(setup.shifts.reduce((t, s) => t + shiftTotal([r.row_id], s), 0))}
                        </TableCell>
                      </TableRow>
                    ))}
                    {sec.label && (
                      <TableRow>
                        <TableCell sx={totalCell}>{sec.label}</TableCell>
                        {totalCells(sec.rows.map((r) => r.row_id))}
                      </TableRow>
                    )}
                  </React.Fragment>
                ))}
                <TableRow>
                  <TableCell sx={totalCell}>Total entered :</TableCell>
                  {totalCells(setup.rows.map((r) => r.row_id))}
                </TableRow>
              </TableBody>
            </Table>
          </TableContainer>
        )
      )}

      <Snackbar
        open={snackbar.open}
        autoHideDuration={3000}
        onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <Alert severity={snackbar.severity} onClose={() => setSnackbar((s) => ({ ...s, open: false }))}>
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
