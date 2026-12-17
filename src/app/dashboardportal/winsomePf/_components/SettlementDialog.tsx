"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Alert, Autocomplete, Box, Button, CircularProgress, Dialog, DialogContent, DialogTitle, IconButton, Snackbar, Table,
  TableBody, TableCell, TableFooter, TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import { RefreshCw, Save as SaveIcon, X } from "lucide-react";
import { todayIso } from "@/components/reports/reportDates";
import { entryGridCellColorsSx, fullScreenBesideSidebar } from "@/components/ui/entryGrid";
import { apiRoutesPortalMasters } from "@/utils/api";
import { fetchWithCookie } from "@/utils/apiClient2";
import { AMOUNT_KEYS, NO_AMOUNTS, dmy, money, totals } from "./settlement";
import type { AmountKey, Amounts, Calc, Mode, Option, SettlementDoc, SettleSetup } from "./settlement";

const API = apiRoutesPortalMasters.WINSOME_PF_SETTLE;
const cellSx = { border: "1px solid", borderColor: "divider", py: 0.75, px: 1 } as const;
const headSx = { ...cellSx, fontWeight: 600, backgroundColor: "action.hover" } as const;
const twoCols = { display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" } } as const;
const NO_PAYMENT = { cheque_no: "", cheque_date: "", ifsc: "", auth_code: "" };

interface Props {
  mode: Mode;
  open: boolean;
  branchId: number | undefined;
  /** Settlement being opened; undefined = new one. */
  docEntry?: number;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/**
 * One PF settlement. Settle: pick the employee and date, the server fills the PF lines and the loan, interest and other
 * amounts are typed. Pay: the same figures read only, plus cheque, bank and authoriser. Paid ones are view only.
 */
export default function SettlementDialog({ mode, open, branchId, docEntry, onClose, onSaved }: Props) {
  const [setup, setSetup] = useState<SettleSetup | null>(null);
  const [doc, setDoc] = useState<SettlementDoc | null>(null);
  const [calc, setCalc] = useState<Calc | null>(null);
  const [recalculated, setRecalculated] = useState(false);
  const [employee, setEmployee] = useState<Option | null>(null);
  const [options, setOptions] = useState<Option[]>([]);
  const [query, setQuery] = useState("");
  const [settDate, setSettDate] = useState("");
  const [amounts, setAmounts] = useState<Amounts>(NO_AMOUNTS);
  const [remarks, setRemarks] = useState("");
  const [remarks2, setRemarks2] = useState("");
  const [payment, setPayment] = useState(NO_PAYMENT);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const fail = useCallback((e: unknown) => setMessage(e instanceof Error ? e.message : String(e)), []);

  const get = useCallback(
    async <T,>(name: string, params: Record<string, string> = {}): Promise<T> => {
      const { data, error } = await fetchWithCookie<{ data: T }>(
        `${API}_${name}?${new URLSearchParams({ branch_id: String(branchId), ...params })}`, "GET",
      );
      if (error || !data) throw new Error(error || "Request failed");
      return data.data;
    },
    [branchId],
  );

  const readOnly = doc != null && !doc.editable;
  const settling = mode === "settle" && !readOnly;
  const paying = mode === "pay" && !readOnly;
  const stale = settling && calc != null && doc != null && settDate !== doc.sett_date && !recalculated;

  useEffect(() => {
    if (!open || branchId == null) return;
    let cancelled = false;
    setMessage(null);
    setDoc(null);
    setCalc(null);
    setRecalculated(false);
    setEmployee(null);
    setQuery("");
    setSettDate(todayIso());
    setAmounts(NO_AMOUNTS);
    setRemarks("");
    setRemarks2("");
    setPayment({ ...NO_PAYMENT, cheque_date: todayIso() });
    setLoading(true);
    (async () => {
      const s = await get<SettleSetup>("setup");
      const d = docEntry ? await get<SettlementDoc>("doc", { doc_entry: String(docEntry) }) : null;
      if (cancelled) return;
      setSetup(s);
      if (!d) return;
      setDoc(d);
      setCalc(d);
      setSettDate(d.sett_date);
      setAmounts(Object.fromEntries(AMOUNT_KEYS.map((k) => [k, d[k] ? String(d[k]) : ""])) as Amounts);
      setRemarks(d.remarks);
      setRemarks2(d.remarks2);
      if (!d.editable) {
        setPayment({ cheque_no: d.cheque_no, cheque_date: d.cheque_date, ifsc: d.ifsc, auth_code: d.auth_code });
      }
    })()
      .catch((e) => !cancelled && fail(e))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [open, branchId, docEntry, get, fail]);

  // employee search, only for a new settlement
  useEffect(() => {
    if (!open || branchId == null || docEntry || employee) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      get<Option[]>("employees", { search: query.trim() })
        .then((o) => !cancelled && setOptions(o))
        .catch((e) => !cancelled && fail(e));
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, branchId, docEntry, employee, query, get, fail]);

  const calculate = useCallback(
    async (ecode: string, date: string) => {
      if (!date) return fail("Select the Settlement Date");
      setBusy(true);
      try {
        const c = await get<Calc>("calc", { ecode, sett_date: date, doc_entry: String(docEntry ?? 0) });
        setCalc(c);
        setRemarks(c.remarks);
        setRecalculated(true);
      } catch (e) {
        if (!docEntry) setCalc(null);
        fail(e);
      } finally {
        setBusy(false);
      }
    },
    [get, fail, docEntry],
  );

  const send = async (name: "save" | "pay", body: Record<string, unknown>) => {
    setBusy(true);
    try {
      const { data, error } = await fetchWithCookie<{ message: string }>(`${API}_${name}`, "POST", {
        branch_id: branchId, doc_entry: docEntry ?? 0, remarks, remarks2, ...body,
      });
      if (error || !data) throw new Error(error || "Save failed");
      onSaved(data.message);
      onClose();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const unreal = doc?.unreal_loan ?? 0;
  const t = totals(calc?.lines ?? [], calc?.loan ?? 0, unreal, amounts);
  // old settlements carry totals the formula doesn't reproduce: show those as saved
  const shown = readOnly || paying ? { gross: doc?.gross ?? 0, ded: doc?.ded ?? 0, net: doc?.net_pay ?? 0 } : t;

  const save = () => {
    if (!calc) return fail("Select the employee first");
    if (stale) return fail("The Settlement Date was changed. Press Recalculate first.");
    if (AMOUNT_KEYS.some((k) => !(Number(amounts[k] || 0) >= 0))) return fail("Amounts can't be negative");
    if (t.net <= 0) return fail("Net Payable can't be less or equal to 0 [ ZERO ].");
    return send("save", {
      ecode: calc.ecode, sett_date: settDate, recalc: recalculated, net_pay: t.net,
      ...Object.fromEntries(AMOUNT_KEYS.map((k) => [k, Number(amounts[k] || 0)])),
    });
  };
  const pay = () => {
    const problem =
      (!payment.cheque_no.trim() && "Cheque No. can't be blank") ||
      (!payment.cheque_date && "Cheque Date can't be blank") ||
      (!payment.ifsc && "Bank Details can't be blank") ||
      (!payment.auth_code && "Authorised By can't be blank");
    if (problem) return fail(problem);
    if (!window.confirm(`Save the payment of Rs. ${money(shown.net)} to ${doc?.ename}? It can't be changed afterwards.`)) return;
    return send("pay", payment);
  };

  const amount = (key: AmountKey, label: string) => (
    <TextField
      key={key} type={settling ? "number" : "text"} size="small" label={label} disabled={!settling}
      value={amounts[key]} inputProps={{ min: 0, step: 0.01, style: { textAlign: "right" } }}
      InputLabelProps={{ shrink: true }} onChange={(e) => setAmounts((a) => ({ ...a, [key]: e.target.value }))}
    />
  );
  const figure = (label: string, value: number, strong = false) => (
    <Box sx={{ display: "flex", justifyContent: "space-between", px: 0.5 }}>
      <Typography variant="body2" fontWeight={strong ? 700 : 400}>{label}</Typography>
      <Typography variant="body2" fontWeight={strong ? 700 : 400}>{money(value)}</Typography>
    </Box>
  );
  const pick = (label: string, list: Option[], key: "ifsc" | "auth_code", savedName?: string) => (
    <Autocomplete
      autoHighlight size="small" options={list} disabled={!paying}
      value={list.find((o) => o.value === payment[key]) ??
        (payment[key] ? { value: payment[key], label: `${savedName || ""} - ${payment[key]}` } : null)}
      isOptionEqualToValue={(o, v) => o.value === v.value}
      onChange={(_, v) => setPayment((p) => ({ ...p, [key]: v?.value ?? "" }))}
      renderInput={(params) => <TextField {...params} label={label} required />}
    />
  );

  const title = readOnly ? "View" : paying ? "Pay" : docEntry ? "Edit" : "Create";
  return (
    <>
      <Dialog open={open} onClose={onClose} {...fullScreenBesideSidebar}>
        <DialogTitle sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", pb: 1 }}>
          <Typography variant="h6" component="span">
            {`${title} PF Settlement${doc ? ` ${doc.sett_no}` : ""}`}
          </Typography>
          <IconButton onClick={onClose} size="small" aria-label="Close dialog"><X size={20} /></IconButton>
        </DialogTitle>
        <DialogContent dividers>
          {loading ? (
            <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: 200 }}>
              <CircularProgress />
            </Box>
          ) : (
            <Box sx={{ pt: 1, display: "flex", flexDirection: "column", gap: 2, ...entryGridCellColorsSx }}>
              {readOnly && <Alert severity="info">View only: this settlement is paid.</Alert>}
              {settling && setup && (
                <Alert severity="info">
                  {`Contributions are complete up to the processed pay: wages ${dmy(setup.wages_upto)}, staff salary ${dmy(setup.salary_upto)}. ` +
                    "Process later pay first if the employee worked after that."}
                </Alert>
              )}
              <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "2fr 1fr auto" } }}>
                {docEntry ? (
                  <TextField
                    size="small" label="Employee" disabled InputLabelProps={{ shrink: true }}
                    value={doc ? `${doc.ecode} - ${doc.ename} (PF No ${doc.pf_no})` : ""}
                  />
                ) : (
                  <Autocomplete
                    autoHighlight size="small" options={options} filterOptions={(o) => o} value={employee}
                    isOptionEqualToValue={(o, v) => o.value === v.value} noOptionsText="No unsettled employee found"
                    onInputChange={(_, v, reason) => {
                      if (reason !== "reset") setQuery(v);
                    }}
                    onChange={(_, v) => {
                      setEmployee(v);
                      setCalc(null);
                      if (v) calculate(v.value, settDate);
                    }}
                    renderInput={(params) => (
                      <TextField {...params} label="Employee" placeholder="Code, name or PF No" required />
                    )}
                  />
                )}
                <TextField
                  type="date" size="small" required label="Settlement Date" value={settDate} disabled={!settling}
                  InputLabelProps={{ shrink: true }} inputProps={{ max: todayIso() }}
                  onChange={(e) => {
                    setSettDate(e.target.value);
                    setRecalculated(false);
                    if (!docEntry) setCalc(null);
                  }}
                />
                {settling && (
                  <Button
                    variant="outlined" startIcon={<RefreshCw size={16} />} disabled={busy || !(doc || employee)}
                    onClick={() => calculate(doc?.ecode ?? employee!.value, settDate)}
                  >
                    Recalculate
                  </Button>
                )}
              </Box>

              <Table size="small" sx={{ border: "1px solid", borderCollapse: "collapse" }}>
                <TableHead>
                  <TableRow>
                    {["Particulars", "Employee PF", "Company PF", "VPF", "Total"].map((h, i) => (
                      <TableCell key={h} align={i ? "right" : "left"} sx={headSx}>{h}</TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {(calc?.lines ?? []).map((l, i) => (
                    <TableRow key={i}>
                      <TableCell sx={cellSx}>{l.particulars}</TableCell>
                      {[l.emp, l.comp, l.vpf, l.emp + l.comp + l.vpf].map((n, j) => (
                        <TableCell key={j} align="right" sx={cellSx}>{money(n)}</TableCell>
                      ))}
                    </TableRow>
                  ))}
                  {!calc && (
                    <TableRow>
                      <TableCell colSpan={5} align="center" sx={{ ...cellSx, color: "text.secondary" }}>
                        {busy ? "Calculating..." : employee ? "Press Recalculate to work out the PF balance." : "Select an employee to see the PF balance."}
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
                <TableFooter>
                  <TableRow>
                    <TableCell sx={headSx}>PF Balance</TableCell>
                    {[t.emp, t.comp, t.vpf, t.balance].map((n, j) => (
                      <TableCell key={j} align="right" sx={headSx}>{money(n)}</TableCell>
                    ))}
                  </TableRow>
                </TableFooter>
              </Table>

              <Box sx={twoCols}>
                <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
                  {amount("emp_int", "Employee PF Interest")}
                  {amount("comp_int", "Company PF Interest")}
                  {amount("vpf_int", "VPF Interest")}
                  {amount("other_earn", "Other Earning")}
                  {figure("Total Gross", shown.gross, true)}
                </Box>
                <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
                  {figure("PF Loan Balance", calc?.loan ?? 0)}
                  {unreal !== 0 && figure("Unrealised Loan", unreal)}
                  {amount("loan_int", "PF Loan Interest Balance")}
                  {amount("other_ded", "Other Deduction")}
                  {figure("Total Deduction", shown.ded, true)}
                  {settling && figure("Round Off", t.roff)}
                  {figure("NET PAY", shown.net, true)}
                </Box>
              </Box>

              {(paying || (readOnly && payment.cheque_no)) && (
                <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr 1.5fr 1.5fr" } }}>
                  <TextField
                    size="small" required label="Cheque No." value={payment.cheque_no} disabled={!paying}
                    inputProps={{ maxLength: 20 }} onChange={(e) => setPayment((p) => ({ ...p, cheque_no: e.target.value }))}
                  />
                  <TextField
                    type="date" size="small" required label="Cheque Date" value={payment.cheque_date} disabled={!paying}
                    InputLabelProps={{ shrink: true }} onChange={(e) => setPayment((p) => ({ ...p, cheque_date: e.target.value }))}
                  />
                  {pick("Bank Details", setup?.banks ?? [], "ifsc", doc?.bank)}
                  {pick("Authorised By", setup?.authorisers ?? [], "auth_code", doc?.auth_name)}
                </Box>
              )}

              <Box sx={twoCols}>
                <TextField
                  size="small" multiline minRows={4} label="Remarks" value={remarks} disabled={readOnly}
                  InputLabelProps={{ shrink: true }} inputProps={{ maxLength: 1000 }} onChange={(e) => setRemarks(e.target.value)}
                />
                <TextField
                  size="small" multiline minRows={4} label="Remarks 2 (reason of settlement)" value={remarks2}
                  disabled={readOnly} InputLabelProps={{ shrink: true }} inputProps={{ maxLength: 1000 }}
                  onChange={(e) => setRemarks2(e.target.value)}
                />
              </Box>

              <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
                <Button onClick={onClose}>Close</Button>
                {!readOnly && (
                  <Button
                    variant="contained" startIcon={<SaveIcon size={18} />} onClick={paying ? pay : save}
                    disabled={busy || (paying ? !doc : !calc)}
                  >
                    {paying ? "Save Payment" : "Save"}
                  </Button>
                )}
              </Box>
            </Box>
          )}
        </DialogContent>
      </Dialog>
      <Snackbar
        open={message != null} autoHideDuration={6000} onClose={() => setMessage(null)}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
      >
        <Alert severity="error" onClose={() => setMessage(null)} sx={{ width: "100%" }}>{message}</Alert>
      </Snackbar>
    </>
  );
}
