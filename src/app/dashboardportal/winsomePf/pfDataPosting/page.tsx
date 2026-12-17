"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Alert, Box, Button, CircularProgress, Paper, Snackbar, Table, TableBody, TableCell, TableContainer, TableHead,
  TableRow, Typography,
} from "@mui/material";
import { useSidebarContext } from "@/components/dashboard/sidebarContext";
import { apiRoutesPortalMasters } from "@/utils/api";
import { fetchWithCookie } from "@/utils/apiClient2";
import { dmy, money } from "../_components/settlement";

interface Posted {
  rows: number;
  pf: number;
  at: string;
}
interface Month {
  value: string;
  label: string;
  wages_dates: string[];
  wages_pf: number;
  salary_pf: number | null;
  wages: Posted | null;
  salary: Posted | null;
  nrloan: Posted | null;
  pfloan: Posted | null;
}
interface Status {
  fyear: string;
  months: Month[];
  settlement: { entered: number; entered_amt: number; rows: number; amt: number; at: string | null };
}
type PostType = "WAGES" | "SALARY" | "NRLOAN" | "PFLOAN" | "SETTLEMENT";

const NAMES: Record<PostType, string> = {
  WAGES: "Wages", SALARY: "Salary", NRLOAN: "NR Loan", PFLOAN: "PF Loan", SETTLEMENT: "Settlement",
};
const same = (a: number, b: number) => Math.abs(a - b) < 0.01;

/** Provident Fund > PF Data Posting (legacy FrmPFTranInsert_WIL): pay, loans and settlements into the PF ledger. */
export default function PfDataPostingPage() {
  const { selectedBranches } = useSidebarContext();
  const branchId = selectedBranches.length > 0 ? selectedBranches[0] : undefined;
  const [status, setStatus] = useState<Status | null>(null);
  const [posting, setPosting] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; severity: "success" | "error" } | null>(null);

  const load = useCallback(async () => {
    if (branchId == null) return;
    const { data, error } = await fetchWithCookie<{ data: Status }>(
      `${apiRoutesPortalMasters.WINSOME_PF_POST_STATUS}?branch_id=${branchId}`, "GET",
    );
    if (error || !data) setToast({ text: error || "Failed to load the posting status", severity: "error" });
    else setStatus(data.data);
  }, [branchId]);
  useEffect(() => {
    setStatus(null);
    load();
  }, [load]);

  const post = async (type: PostType, month?: Month) => {
    const where = month?.label ?? `the whole year ${status?.fyear}`;
    const before = month ? month[type.toLowerCase() as "wages"] : status?.settlement.rows;
    const half = type === "WAGES" && month != null && month.wages_dates.length < 2;
    const question =
      `Post ${NAMES[type]} data of ${where}?` +
      (half ? `\n\nOnly the fortnight ${dmy(month.wages_dates[0])} is processed, the month is not complete.` : "") +
      (before ? "\n\nIt is already posted: those rows will be replaced." : "");
    if (!window.confirm(question)) return;
    setPosting(`${type}${month?.value ?? ""}`);
    const { data, error } = await fetchWithCookie<{ message: string }>(apiRoutesPortalMasters.WINSOME_PF_POST, "POST", {
      branch_id: branchId, type, month: month?.value,
    });
    setToast(error || !data ? { text: error || "Posting failed", severity: "error" } : { text: data.message, severity: "success" });
    await load();
    setPosting(null);
  };

  const button = (type: PostType, posted: boolean, enabled: boolean, month?: Month) => (
    <Button
      size="small" variant={posted ? "outlined" : "contained"} disabled={!enabled || posting != null}
      onClick={() => post(type, month)} aria-label={`Post ${NAMES[type]} ${month?.label ?? "year"}`}
    >
      {posting === `${type}${month?.value ?? ""}` ? "Posting..." : posted ? "Post again" : "Post"}
    </Button>
  );
  const payCell = (type: "WAGES" | "SALARY", m: Month) => {
    const source = type === "WAGES" ? (m.wages_dates.length ? m.wages_pf : null) : m.salary_pf;
    const p = type === "WAGES" ? m.wages : m.salary;
    return (
      <>
        <TableCell align="right">
          {source == null ? "-" : money(source)}
          {type === "WAGES" && m.wages_dates.length === 1 && (
            <Typography variant="caption" display="block" color="warning.main">{`only ${dmy(m.wages_dates[0])}`}</Typography>
          )}
        </TableCell>
        <TableCell align="right" sx={{ color: p && source != null && !same(p.pf, source) ? "error.main" : undefined }}>
          {p ? money(p.pf) : "Not posted"}
          {p && <Typography variant="caption" display="block" color="text.secondary">{`${p.rows} rows, ${dmy(p.at)}`}</Typography>}
        </TableCell>
        <TableCell align="center">{button(type, p != null, source != null, m)}</TableCell>
      </>
    );
  };

  const s = status?.settlement;
  return (
    <Box sx={{ p: 4 }}>
      <Typography variant="h5" fontWeight={700} gutterBottom>PF Data Posting</Typography>
      {branchId == null ? (
        <Alert severity="info">Select the MILL branch in the sidebar.</Alert>
      ) : !status || !s ? (
        <Box sx={{ display: "flex", justifyContent: "center", p: 6 }}><CircularProgress /></Box>
      ) : (
        <>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {`Financial year ${status.fyear}. Posting writes the PF ledger the PF Card, PF Slip and PF reports read, and replaces ` +
              "what was posted before. A posted figure in red differs from the processed pay: post that month again."}
          </Typography>
          <Paper variant="outlined" sx={{ p: 2, mb: 2, display: "flex", gap: 4, alignItems: "center", flexWrap: "wrap" }}>
            <Typography fontWeight={600}>{`Settlements of ${status.fyear}`}</Typography>
            <Typography variant="body2">{`Entered: ${s.entered} (${money(s.entered_amt)})`}</Typography>
            <Typography variant="body2" color={s.rows !== s.entered || !same(s.amt, s.entered_amt) ? "error.main" : undefined}>
              {s.rows ? `Posted: ${s.rows} (${money(s.amt)}) on ${dmy(s.at)}` : "Not posted"}
            </Typography>
            {button("SETTLEMENT", s.rows > 0, s.entered > 0)}
          </Paper>
          <TableContainer component={Paper} variant="outlined">
            <Table size="small">
              <TableHead>
                <TableRow>
                  {["Month", "Wages PF", "Posted", "", "Salary PF", "Posted", "", "NR Loan", "PF Loan"].map((h, i) => (
                    <TableCell key={i} align={i === 0 ? "left" : i > 6 ? "center" : "right"} sx={{ fontWeight: 700 }}>{h}</TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {status.months.filter((m) => m.wages_dates.length || m.salary_pf != null || m.wages || m.salary).map((m) => (
                  <TableRow key={m.value}>
                    <TableCell>{m.label}</TableCell>
                    {payCell("WAGES", m)}
                    {payCell("SALARY", m)}
                    {(["NRLOAN", "PFLOAN"] as const).map((type) => {
                      const p = type === "NRLOAN" ? m.nrloan : m.pfloan;
                      return (
                        <TableCell key={type} align="center">
                          {button(type, p != null, true, m)}
                          {p && <Typography variant="caption" display="block" color="text.secondary">{`${p.rows} rows`}</Typography>}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </>
      )}
      <Snackbar
        open={toast != null} autoHideDuration={6000} onClose={() => setToast(null)}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
      >
        <Alert severity={toast?.severity ?? "success"} onClose={() => setToast(null)} sx={{ width: "100%" }}>{toast?.text}</Alert>
      </Snackbar>
    </Box>
  );
}
