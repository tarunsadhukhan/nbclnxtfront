"use client";

import React, { memo, useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert, Autocomplete, Box, Button, CircularProgress, Dialog, DialogContent, DialogTitle, IconButton, Snackbar,
  Table, TableBody, TableCell, TableContainer, TableFooter, TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import { Save as SaveIcon, Trash2 as DeleteIcon, X } from "lucide-react";
import { todayIso } from "@/components/reports/reportDates";
import { entryGridCellColorsSx, fullScreenBesideSidebar, handleGridEnterKey } from "@/components/ui/entryGrid";
import { apiRoutesPortalMasters } from "@/utils/api";
import { fetchWithCookie } from "@/utils/apiClient2";
import { blankRow, checkRows, daysOf, dmy, isBlank, payOf, toGridRow } from "./gridRows";
import type { GridRow, LeaveKind, Option, Period, PlClDoc, PlClDocRow, Worker } from "./types";

const LEAVES: LeaveKind[] = ["PL", "CL"];
const cellSx = { border: "1px solid", borderColor: "divider", py: 0.5, px: 1 } as const;
const headCellSx = { ...cellSx, fontWeight: 600, backgroundColor: "action.hover" } as const;

interface LineProps {
  row: GridRow;
  no: number;
  worker: Worker | undefined;
  employees: Option[];
  period: Period | undefined;
  readOnly: boolean;
  onChange: (key: number, patch: Partial<GridRow>) => void;
  onRemove: (key: number) => void;
}

/** One employee line. Memoised: an entry can hold a few hundred of them. */
const Line = memo(function Line({ row, no, worker, employees, period, readOnly, onChange, onRemove }: LineProps) {
  // a worker who has left since is not in the list any more, but stays on the saved line
  const value = row.ecode ? { value: row.ecode, label: `${row.ecode} - ${row.ename}` } : null;
  const pay = payOf(row, worker);
  const dateCell = (field: "from_date" | "to_date", label: string) => (
    <TableCell sx={cellSx}>
      {readOnly ? (
        dmy(row[field])
      ) : (
        <TextField
          type="date"
          size="small"
          variant="standard"
          value={row[field]}
          onChange={(e) => onChange(row.key, { [field]: e.target.value })}
          InputProps={{ disableUnderline: true }}
          inputProps={{ min: period?.from, max: period?.value, "aria-label": `Line ${no} ${label}` }}
        />
      )}
    </TableCell>
  );
  return (
    <TableRow>
      <TableCell sx={cellSx}>{no}</TableCell>
      <TableCell sx={cellSx}>
        {readOnly ? (
          value?.label
        ) : (
          <Autocomplete
            autoHighlight
            options={employees}
            value={value}
            onChange={(_, v) => onChange(row.key, { ecode: v?.value ?? "" })}
            isOptionEqualToValue={(o, v) => o.value === v.value}
            size="small"
            renderInput={(params) => (
              <TextField
                {...params}
                variant="standard"
                placeholder="E. Code / name"
                InputProps={{ ...params.InputProps, disableUnderline: true }}
              />
            )}
          />
        )}
      </TableCell>
      <TableCell sx={cellSx}>{worker?.dept_name ?? row.saved?.dept_name}</TableCell>
      <TableCell align="right" sx={cellSx}>{worker?.pl ?? row.saved?.op_pl}</TableCell>
      <TableCell align="right" sx={cellSx}>{worker?.cl ?? row.saved?.op_cl}</TableCell>
      {dateCell("from_date", "From Date")}
      {dateCell("to_date", "To Date")}
      <TableCell sx={cellSx}>
        {readOnly ? (
          row.leave
        ) : (
          <Autocomplete
            autoHighlight
            options={LEAVES}
            value={row.leave || null}
            onChange={(_, v) => onChange(row.key, { leave: v ?? "" })}
            size="small"
            renderInput={(params) => (
              <TextField
                {...params}
                variant="standard"
                InputProps={{ ...params.InputProps, disableUnderline: true }}
                inputProps={{ ...params.inputProps, "aria-label": `Line ${no} PL / CL` }}
              />
            )}
          />
        )}
      </TableCell>
      <TableCell align="right" sx={cellSx}>{daysOf(row) || ""}</TableCell>
      <TableCell align="right" sx={cellSx}>
        {readOnly ? (
          Number(row.rate).toFixed(2)
        ) : (
          <TextField
            type="number"
            size="small"
            variant="standard"
            value={row.rate}
            onChange={(e) => onChange(row.key, { rate: e.target.value })}
            InputProps={{ disableUnderline: true }}
            inputProps={{ step: 0.01, min: 0, "aria-label": `Line ${no} Basic Rate`, style: { textAlign: "right" } }}
          />
        )}
      </TableCell>
      <TableCell align="right" sx={cellSx}>{pay?.earn.toFixed(2)}</TableCell>
      <TableCell align="right" sx={cellSx}>{pay?.ded.toFixed(2)}</TableCell>
      <TableCell align="right" sx={cellSx}>{pay?.net.toFixed(2)}</TableCell>
      {!readOnly && (
        <TableCell align="center" sx={cellSx}>
          <IconButton size="small" color="error" onClick={() => onRemove(row.key)} aria-label={`Remove line ${no}`}>
            <DeleteIcon size={16} />
          </IconButton>
        </TableCell>
      )}
    </TableRow>
  );
});

interface Props {
  open: boolean;
  branchId: number | undefined;
  /** Entry being opened; undefined = new entry. */
  doc?: PlClDocRow;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/**
 * Create / edit / view one PL / CL entry (legacy FrmLeaveCLPL_WIL): fortnight and entry date on top, one line per
 * workman below, saved as a whole. Locked fortnights, and those before the latest one entered, are view-only.
 */
export default function PlClDialog({ open, branchId, doc, onClose, onSaved }: Props) {
  const [periods, setPeriods] = useState<Period[]>([]);
  const [fne, setFne] = useState("");
  const [docDate, setDocDate] = useState("");
  const [readOnly, setReadOnly] = useState(false);
  const [workerList, setWorkerList] = useState<Worker[]>([]);
  const [rows, setRows] = useState<GridRow[]>(() => [blankRow()]);
  const [loading, setLoading] = useState(false);
  const [loadingWorkers, setLoadingWorkers] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fail = useCallback((e: unknown) => setError(e instanceof Error ? e.message : String(e)), []);

  const call = useCallback(
    async <T,>(url: string, query: Record<string, string> = {}, method = "GET"): Promise<T> => {
      const params = new URLSearchParams({ branch_id: String(branchId), ...query });
      const res = await fetchWithCookie<T>(`${url}?${params}`, method);
      if (res.error || !res.data) throw new Error(res.error || "Request failed");
      return res.data;
    },
    [branchId],
  );

  useEffect(() => {
    if (!open || branchId == null) return;
    let cancelled = false;
    setError(null);
    setReadOnly(false);
    setFne("");
    setDocDate(todayIso());
    setWorkerList([]);
    setRows([blankRow()]);
    setLoading(true);
    (async () => {
      try {
        const [s, d] = await Promise.all([
          call<{ data: { periods: Period[] } }>(apiRoutesPortalMasters.WINSOME_PLCL_SETUP),
          doc
            ? call<{ data: PlClDoc }>(apiRoutesPortalMasters.WINSOME_PLCL_DOC, { doc_entry: String(doc.doc_entry) })
            : null,
        ]);
        if (cancelled) return;
        const openPeriods = s.data.periods;
        setPeriods(openPeriods);
        if (d) {
          setFne(d.data.fne_date);
          setDocDate(d.data.doc_date);
          setReadOnly(!d.data.editable);
          setRows([...d.data.lines.map(toGridRow), ...(d.data.editable ? [blankRow()] : [])]);
        } else {
          const today = todayIso(); // the running fortnight
          setFne((openPeriods.find((p) => p.value >= today) ?? openPeriods[openPeriods.length - 1])?.value ?? "");
        }
      } catch (e) {
        if (!cancelled) fail(e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, branchId, doc, call, fail]);

  // balances depend on the fortnight
  const docEntry = doc?.doc_entry;
  useEffect(() => {
    if (!open || loading || readOnly || !fne || branchId == null) return;
    let cancelled = false;
    setLoadingWorkers(true);
    call<{ data: Worker[] }>(apiRoutesPortalMasters.WINSOME_PLCL_WORKERS, {
      fne_date: fne, doc_entry: String(docEntry ?? 0),
    })
      .then((res) => !cancelled && setWorkerList(res.data))
      .catch((e) => !cancelled && fail(e))
      .finally(() => !cancelled && setLoadingWorkers(false));
    return () => {
      cancelled = true;
      setLoadingWorkers(false);
    };
  }, [open, loading, readOnly, fne, branchId, docEntry, call, fail]);

  const workers = useMemo(() => new Map(workerList.map((w) => [w.ecode, w])), [workerList]);
  const employees = useMemo(
    () => workerList.map((w) => ({ value: w.ecode, label: `${w.ecode} - ${w.ename}` })),
    [workerList],
  );
  const period = useMemo(() => periods.find((p) => p.value === fne), [periods, fne]);
  // saving for a later fortnight closes the open ones before it
  const closes = doc ? [] : periods.filter((p) => p.value < fne);

  const changeRow = useCallback(
    (key: number, patch: Partial<GridRow>) => {
      const w = patch.ecode != null ? workers.get(patch.ecode) : undefined;
      const full = patch.ecode != null
        ? { ...patch, ename: w?.ename ?? "", rate: w ? String(w.basic) : "" }
        : patch;
      setRows((prev) => {
        const next = prev.map((r) => (r.key === key ? { ...r, ...full } : r));
        return isBlank(next[next.length - 1]) ? next : [...next, blankRow()];
      });
    },
    [workers],
  );
  const removeRow = useCallback((key: number) => {
    setRows((prev) => {
      const next = prev.filter((r) => r.key !== key);
      return next.length > 0 && isBlank(next[next.length - 1]) ? next : [...next, blankRow()];
    });
  }, []);

  const save = async () => {
    const problem =
      (!period && "Select the fortnight end date") ||
      (!docDate && "Entry date can't be blank") ||
      (period && checkRows(rows, period, workers));
    if (problem) return fail(problem);
    setSaving(true);
    try {
      const res = await fetchWithCookie<{ message: string }>(apiRoutesPortalMasters.WINSOME_PLCL_SAVE, "POST", {
        branch_id: branchId, doc_entry: docEntry ?? null, fne_date: fne, doc_date: docDate,
        lines: rows.filter((r) => !isBlank(r)).map((r) => ({
          ecode: r.ecode, from_date: r.from_date, to_date: r.to_date, leave: r.leave, rate: Number(r.rate),
        })),
      });
      if (res.error || !res.data) throw new Error(res.error || "Save failed");
      onSaved(res.data.message);
      onClose();
    } catch (e) {
      fail(e);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!docEntry || !window.confirm(`Delete the whole PL / CL entry ${docEntry}?`)) return;
    setSaving(true);
    try {
      const res = await call<{ message: string }>(
        apiRoutesPortalMasters.WINSOME_PLCL_DELETE, { doc_entry: String(docEntry) }, "DELETE",
      );
      onSaved(res.message);
      onClose();
    } catch (e) {
      fail(e);
    } finally {
      setSaving(false);
    }
  };

  const total = useMemo(() => {
    const t = { count: 0, PL: 0, CL: 0, earn: 0, ded: 0, net: 0 };
    for (const r of rows) {
      if (r.ecode) t.count++;
      if (r.leave) t[r.leave] += daysOf(r);
      const pay = payOf(r, workers.get(r.ecode));
      if (pay) {
        t.earn += pay.earn;
        t.ded += pay.ded;
        t.net += pay.net;
      }
    }
    return t;
  }, [rows, workers]);

  return (
    <>
      <Dialog open={open} onClose={onClose} {...fullScreenBesideSidebar}>
        <DialogTitle sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", pb: 1 }}>
          <Typography variant="h6" component="span">
            {`${readOnly ? "View" : doc ? "Edit" : "Create"} PL / CL${doc ? ` - Entry ${doc.doc_entry}` : ""}`}
          </Typography>
          <IconButton onClick={onClose} size="small" aria-label="Close dialog">
            <X size={20} />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers>
          {loading ? (
            <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: 200 }}>
              <CircularProgress />
            </Box>
          ) : (
            <Box
              sx={{ pt: 1, display: "flex", flexDirection: "column", gap: 2, ...entryGridCellColorsSx }}
              onKeyDown={handleGridEnterKey}
            >
              {readOnly && (
                <Alert severity="info">
                  View only: this fortnight is locked, or leave was already entered for a later one.
                </Alert>
              )}
              {closes.length > 0 && (
                <Alert severity="warning">
                  Saving this entry closes leave entry for the fortnight(s) ending{" "}
                  {closes.map((p) => dmy(p.value)).join(", ")}. Finish those first.
                </Alert>
              )}
              <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "2fr 1fr 2fr" }, gap: 2 }}>
                <Autocomplete
                  autoHighlight
                  disabled={doc != null}
                  options={periods as Option[]}
                  // a closed fortnight is not in the list of open ones
                  value={periods.find((o) => o.value === fne) ?? (fne ? { value: fne, label: dmy(fne) } : null)}
                  onChange={(_, v) => setFne(v?.value ?? "")}
                  isOptionEqualToValue={(o, v) => o.value === v.value}
                  size="small"
                  renderInput={(params) => <TextField {...params} label="F/N E. Date" required />}
                />
                <TextField
                  type="date" label="Entry Date" size="small" required value={docDate} disabled={readOnly}
                  onChange={(e) => setDocDate(e.target.value)} InputLabelProps={{ shrink: true }}
                />
              </Box>

              <TableContainer sx={{ overflowX: "auto" }}>
                <Table
                  size="small"
                  sx={{
                    minWidth: 1280, border: "1px solid", borderColor: "divider", borderCollapse: "collapse",
                    "& .MuiInputBase-input": { fontSize: "0.875rem" },
                  }}
                >
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ ...headCellSx, width: 48 }}>SlNo</TableCell>
                      <TableCell sx={{ ...headCellSx, minWidth: 240 }}>Employee</TableCell>
                      <TableCell sx={{ ...headCellSx, minWidth: 120 }}>Department</TableCell>
                      <TableCell align="right" sx={{ ...headCellSx, width: 70 }}>Bal PL</TableCell>
                      <TableCell align="right" sx={{ ...headCellSx, width: 70 }}>Bal CL</TableCell>
                      <TableCell sx={{ ...headCellSx, width: 130 }}>From Date</TableCell>
                      <TableCell sx={{ ...headCellSx, width: 130 }}>To Date</TableCell>
                      <TableCell sx={{ ...headCellSx, width: 100 }}>PL / CL</TableCell>
                      <TableCell align="right" sx={{ ...headCellSx, width: 60 }}>Days</TableCell>
                      <TableCell align="right" sx={{ ...headCellSx, width: 100 }}>Basic Rate</TableCell>
                      <TableCell align="right" sx={{ ...headCellSx, width: 100 }}>Earning</TableCell>
                      <TableCell align="right" sx={{ ...headCellSx, width: 100 }}>Deduction</TableCell>
                      <TableCell align="right" sx={{ ...headCellSx, width: 100 }}>Net Payable</TableCell>
                      {!readOnly && <TableCell sx={{ ...headCellSx, width: 50 }} />}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.map((r, i) => (
                      <Line
                        key={r.key} row={r} no={i + 1} worker={workers.get(r.ecode)} employees={employees}
                        period={period} readOnly={readOnly} onChange={changeRow} onRemove={removeRow}
                      />
                    ))}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={7} sx={headCellSx}>Total ({total.count} employees)</TableCell>
                      <TableCell colSpan={2} align="right" sx={headCellSx}>
                        PL {total.PL} / CL {total.CL}
                      </TableCell>
                      <TableCell sx={headCellSx} />
                      <TableCell align="right" sx={headCellSx}>{total.earn.toFixed(2)}</TableCell>
                      <TableCell align="right" sx={headCellSx}>{total.ded.toFixed(2)}</TableCell>
                      <TableCell align="right" sx={headCellSx}>{total.net.toFixed(2)}</TableCell>
                      {!readOnly && <TableCell sx={headCellSx} />}
                    </TableRow>
                  </TableFooter>
                </Table>
              </TableContainer>

              <Typography variant="caption" color="text.secondary">
                Each day is paid at 8 hours of basic, increment and DA. Balances leave out the days of this entry.
                After a change, run Winsome Wages again for this fortnight.
              </Typography>

              <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
                {doc && !readOnly && (
                  <Button color="error" onClick={remove} disabled={saving} sx={{ mr: "auto" }}>Delete Entry</Button>
                )}
                <Button onClick={onClose}>Close</Button>
                {!readOnly && (
                  <Button
                    variant="contained" startIcon={<SaveIcon size={18} />} onClick={save}
                    disabled={saving || loadingWorkers}
                  >
                    {saving ? "Saving..." : "Save"}
                  </Button>
                )}
              </Box>
            </Box>
          )}
        </DialogContent>
      </Dialog>
      <Snackbar
        open={error != null}
        autoHideDuration={6000}
        onClose={() => setError(null)}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
      >
        <Alert severity="error" onClose={() => setError(null)} sx={{ width: "100%" }}>{error}</Alert>
      </Snackbar>
    </>
  );
}
