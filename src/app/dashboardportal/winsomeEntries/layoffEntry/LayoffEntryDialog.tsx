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
import { checkRows, fillRows, toGridRow } from "./gridRows";
import type { DocKey, GridRow, LayoffDocRow, LayoffLine, LayoffSetup, Option, Worker } from "./types";

const EMPTY_SETUP: LayoffSetup = { shifts: [], depts: [], ocps: [] };
const cellSx = { border: "1px solid", borderColor: "divider", py: 0.5, px: 1 } as const;
const headCellSx = { ...cellSx, fontWeight: 600, backgroundColor: "action.hover" } as const;

type DocResponse = { data: LayoffLine[]; editable: boolean };

const missingKey = (k: DocKey) =>
  (!k.wdate && "Select the date") ||
  (!k.wshift && "Shift can't be blank") ||
  (!k.dept_code && "Department can't be blank") ||
  (!k.ocp_code && "Occupation can't be blank") ||
  null;

interface LineProps {
  row: GridRow;
  no: number;
  readOnly: boolean;
  onChange: (ecode: string, hr: string) => void;
  onRemove: (ecode: string) => void;
}

const Line = memo(function Line({ row, no, readOnly, onChange, onRemove }: LineProps) {
  return (
    <TableRow>
      <TableCell sx={cellSx}>{no}</TableCell>
      <TableCell sx={cellSx}>{row.entry_id}</TableCell>
      <TableCell sx={cellSx}>{row.ecode}</TableCell>
      <TableCell sx={cellSx}>{row.ename}</TableCell>
      <TableCell sx={cellSx}>{row.grade}</TableCell>
      <TableCell sx={cellSx}>{row.work_type}</TableCell>
      <TableCell align="right" sx={cellSx}>{row.work_hr.toFixed(2)}</TableCell>
      <TableCell align="right" sx={cellSx}>
        {readOnly ? (
          Number(row.hr).toFixed(2)
        ) : (
          <TextField
            type="number"
            size="small"
            variant="standard"
            value={row.hr}
            onChange={(e) => onChange(row.ecode, e.target.value)}
            InputProps={{ disableUnderline: true }}
            inputProps={{ step: 0.5, min: 0, "aria-label": `Line ${no} LOF Hr`, style: { textAlign: "right" } }}
          />
        )}
      </TableCell>
      {!readOnly && (
        <TableCell align="center" sx={cellSx}>
          <IconButton size="small" color="error" onClick={() => onRemove(row.ecode)} aria-label={`Remove line ${no}`}>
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
  /** Document being opened; undefined = new entry. */
  doc?: LayoffDocRow;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/**
 * Create / edit / view one layoff entry (legacy FrmLayOff): date, shift, department and occupation on top; Fill
 * lists the workers of the processed attendance with the LOF Hr, which is then adjusted per worker.
 */
export default function LayoffEntryDialog({ open, branchId, doc, onClose, onSaved }: Props) {
  const [setup, setSetup] = useState<LayoffSetup>(EMPTY_SETUP);
  const [head, setHead] = useState<DocKey>({ wdate: "", wshift: "", dept_code: "", ocp_code: "" });
  const [lofHr, setLofHr] = useState("");
  const [editing, setEditing] = useState(false); // a saved entry is open: its key is fixed
  const [locked, setLocked] = useState(false); // the date is in a locked wages period
  const [rows, setRows] = useState<GridRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false); // looking for an entry already saved under this key
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; severity: "error" | "info" } | null>(null);
  const fail = useCallback(
    (e: unknown) => setMessage({ text: e instanceof Error ? e.message : String(e), severity: "error" }),
    [],
  );

  const call = useCallback(
    async <T,>(url: string, key?: DocKey, method = "GET"): Promise<T> => {
      const params = new URLSearchParams({ branch_id: String(branchId), ...key });
      const { data, error } = await fetchWithCookie<T>(`${url}?${params}`, method);
      if (error || !data) throw new Error(error || "Request failed");
      return data;
    },
    [branchId],
  );

  const applyDoc = useCallback((key: DocKey, res: DocResponse) => {
    setHead(key);
    setEditing(true);
    setLocked(!res.editable);
    setRows(res.data.map(toGridRow));
  }, []);

  useEffect(() => {
    if (!open || branchId == null) return;
    let cancelled = false;
    setMessage(null);
    setEditing(false);
    setLocked(false);
    setLofHr("");
    setHead({ wdate: todayIso(), wshift: "", dept_code: "", ocp_code: "" });
    setRows([]);
    setLoading(true);
    (async () => {
      try {
        const key = doc && { wdate: doc.wdate, wshift: doc.wshift, dept_code: doc.dept_code, ocp_code: doc.ocp_code };
        const [s, d] = await Promise.all([
          call<{ data: LayoffSetup }>(apiRoutesPortalMasters.WINSOME_LAYOFF_SETUP),
          key ? call<DocResponse>(apiRoutesPortalMasters.WINSOME_LAYOFF_DOC, key) : null,
        ]);
        if (cancelled) return;
        setSetup(s.data);
        if (key && d) applyDoc(key, d);
      } catch (e) {
        if (!cancelled) fail(e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, branchId, doc, call, applyDoc, fail]);

  // New entry: once the whole key is picked, an entry already saved under it is opened instead of a second one.
  useEffect(() => {
    if (!open || loading || editing || branchId == null || missingKey(head)) return;
    let cancelled = false;
    setChecking(true);
    call<DocResponse>(apiRoutesPortalMasters.WINSOME_LAYOFF_DOC, head)
      .then((res) => {
        if (cancelled) return;
        setLocked(!res.editable);
        if (res.data.length === 0) return;
        applyDoc(head, res);
        if (res.editable) {
          setMessage({ text: "This entry already exists, so it was opened for editing.", severity: "info" });
        }
      })
      .catch((e) => !cancelled && fail(e))
      .finally(() => !cancelled && setChecking(false));
    return () => {
      cancelled = true;
      setChecking(false);
    };
  }, [open, loading, editing, branchId, head, call, applyDoc, fail]);

  // the lines belong to the key they were filled for
  const changeHead = (patch: Partial<DocKey>) => {
    setHead((h) => ({ ...h, ...patch }));
    setRows([]);
    setLocked(false);
  };
  const changeRow = useCallback(
    (ecode: string, hr: string) => setRows((prev) => prev.map((r) => (r.ecode === ecode ? { ...r, hr } : r))),
    [],
  );
  const removeRow = useCallback((ecode: string) => setRows((prev) => prev.filter((r) => r.ecode !== ecode)), []);

  const fill = async () => {
    const hours = Number(lofHr);
    const problem = missingKey(head) || (!(hours > 0) && "Enter the LOF Hr");
    if (problem) return fail(problem);
    setBusy(true);
    try {
      const { data } = await call<{ data: Worker[] }>(apiRoutesPortalMasters.WINSOME_LAYOFF_FILL, head);
      if (data.length === 0) {
        throw new Error(
          "No processed attendance for this date, shift, department and occupation. Run the Attendance Process first.",
        );
      }
      setRows(fillRows(data, hours));
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    const problem = missingKey(head) || checkRows(rows);
    if (problem) return fail(problem);
    setBusy(true);
    try {
      const { data, error } = await fetchWithCookie<{ message: string }>(
        apiRoutesPortalMasters.WINSOME_LAYOFF_SAVE, "POST",
        {
          branch_id: branchId, ...head, edit: editing,
          lines: rows.map((r) => ({ ecode: r.ecode, layoff_hr: Number(r.hr || 0) })),
        },
      );
      if (error || !data) throw new Error(error || "Save failed");
      onSaved(data.message);
      onClose();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm("Delete this whole layoff entry?")) return;
    setBusy(true);
    try {
      const data = await call<{ message: string }>(apiRoutesPortalMasters.WINSOME_LAYOFF_DELETE, head, "DELETE");
      onSaved(data.message);
      onClose();
    } catch (e) {
      fail(e);
    } finally {
      setBusy(false);
    }
  };

  const total = useMemo(() => rows.reduce((t, r) => t + (Number(r.hr) || 0), 0), [rows]);
  const ocps = useMemo(() => setup.ocps.filter((o) => o.dept_code === head.dept_code), [setup.ocps, head.dept_code]);

  const picker = (field: "wshift" | "dept_code" | "ocp_code", label: string, options: Option[], helperText?: string) => {
    const value = head[field];
    return (
      <Autocomplete
        autoHighlight
        disabled={editing || busy || helperText != null}
        options={options}
        // a code dropped from the masters still shows on its saved entry
        value={options.find((o) => o.value === value) ?? (value ? { value, label: value } : null)}
        onChange={(_, v) =>
          changeHead({ [field]: v?.value ?? "", ...(field === "dept_code" ? { ocp_code: "" } : {}) })
        }
        isOptionEqualToValue={(o, v) => o.value === v.value}
        size="small"
        renderInput={(params) => <TextField {...params} label={label} required helperText={helperText} />}
      />
    );
  };

  return (
    <>
      <Dialog open={open} onClose={onClose} {...fullScreenBesideSidebar}>
        <DialogTitle sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", pb: 1 }}>
          <Typography variant="h6" component="span">
            {`${!editing ? "Create" : locked ? "View" : "Edit"} Layoff Entry`}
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
              {locked && (
                <Alert severity="info">The wages period of this date is locked, so layoff can&apos;t be changed.</Alert>
              )}
              <Box
                sx={{
                  display: "grid", gap: 2, alignItems: "start",
                  gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", lg: "1fr 1fr 2fr 2fr 0.8fr auto" },
                }}
              >
                <TextField
                  type="date" label="W. Date" size="small" required value={head.wdate} disabled={editing || busy}
                  onChange={(e) => changeHead({ wdate: e.target.value })}
                  InputLabelProps={{ shrink: true }}
                />
                {picker("wshift", "W. Shift", setup.shifts)}
                {picker("dept_code", "Department", setup.depts)}
                {picker("ocp_code", "Occupation", ocps, head.dept_code ? undefined : "Select the department first")}
                {!locked && (
                  <>
                    <TextField
                      type="number" label="LOF Hr" size="small" value={lofHr}
                      onChange={(e) => setLofHr(e.target.value)} inputProps={{ step: 0.5, min: 0 }}
                    />
                    <Button variant="outlined" onClick={fill} disabled={busy || checking}>Fill</Button>
                  </>
                )}
              </Box>

              <TableContainer sx={{ overflowX: "auto" }}>
                <Table
                  size="small"
                  sx={{
                    minWidth: 820, border: "1px solid", borderColor: "divider", borderCollapse: "collapse",
                    "& .MuiInputBase-input": { fontSize: "0.875rem" },
                  }}
                >
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ ...headCellSx, width: 48 }}>SlNo</TableCell>
                      <TableCell sx={headCellSx}>EntID</TableCell>
                      <TableCell sx={headCellSx}>E.Code</TableCell>
                      <TableCell sx={{ ...headCellSx, minWidth: 200 }}>E.Name</TableCell>
                      <TableCell sx={headCellSx}>Grade</TableCell>
                      <TableCell sx={headCellSx}>WType</TableCell>
                      <TableCell align="right" sx={{ ...headCellSx, width: 100 }}>Work HR</TableCell>
                      <TableCell align="right" sx={{ ...headCellSx, width: 100 }}>LOF Hr</TableCell>
                      {!locked && <TableCell sx={{ ...headCellSx, width: 50 }} />}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.map((r, i) => (
                      <Line
                        key={r.ecode} row={r} no={i + 1} readOnly={locked} onChange={changeRow} onRemove={removeRow}
                      />
                    ))}
                    {rows.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={locked ? 8 : 9} align="center" sx={{ ...cellSx, color: "text.secondary" }}>
                          Enter the LOF Hr and press Fill to list the workers.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={7} sx={headCellSx}>Total ({rows.length} employees)</TableCell>
                      <TableCell align="right" sx={headCellSx}>{total.toFixed(2)}</TableCell>
                      {!locked && <TableCell sx={headCellSx} />}
                    </TableRow>
                  </TableFooter>
                </Table>
              </TableContainer>

              <Typography variant="caption" color="text.secondary">
                Layoff hours are paid at half rate instead of full. After a change, run Winsome Wages again for this
                fortnight.
              </Typography>

              <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
                {editing && !locked && (
                  <Button color="error" onClick={remove} disabled={busy} sx={{ mr: "auto" }}>Delete Entry</Button>
                )}
                <Button onClick={onClose}>Close</Button>
                {!locked && (
                  <Button
                    variant="contained" startIcon={<SaveIcon size={18} />} onClick={save} disabled={busy || checking}
                  >
                    Save
                  </Button>
                )}
              </Box>
            </Box>
          )}
        </DialogContent>
      </Dialog>
      <Snackbar
        open={message != null}
        autoHideDuration={6000}
        onClose={() => setMessage(null)}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
      >
        <Alert severity={message?.severity ?? "info"} onClose={() => setMessage(null)} sx={{ width: "100%" }}>
          {message?.text}
        </Alert>
      </Snackbar>
    </>
  );
}
