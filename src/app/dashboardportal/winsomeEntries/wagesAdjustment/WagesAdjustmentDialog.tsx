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
import { AMOUNTS, blankRow, checkRows, isBlank, toGridRow, totalOf } from "./gridRows";
import type { AdjDocLine, AdjDocRow, AdjSetup, AmountKey, DocKey, GridRow, Option } from "./types";

const EMPTY_SETUP: AdjSetup = { last_fne: null, periods: [], depts: [], shifts: [], employees: [] };
const cellSx = { border: "1px solid", borderColor: "divider", py: 0.5, px: 1 } as const;
const headCellSx = { ...cellSx, fontWeight: 600, backgroundColor: "action.hover" } as const;
const dmy = (iso: string) => iso.split("-").reverse().join("-");

type DocResponse = { data: AdjDocLine[]; editable: boolean };

interface LineProps {
  row: GridRow;
  no: number;
  employees: Option[];
  readOnly: boolean;
  onChange: (key: number, patch: Partial<GridRow>) => void;
  onRemove: (key: number) => void;
}

/** One employee line. Memoised: a department document can hold a few hundred of them. */
const Line = memo(function Line({ row, no, employees, readOnly, onChange, onRemove }: LineProps) {
  // an employee who has left since is not in the list any more, but stays on the saved line
  const value = row.ecode ? { value: row.ecode, label: `${row.ecode} - ${row.ename}` } : null;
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
            onChange={(_, v) =>
              onChange(row.key, { ecode: v?.value ?? "", ename: v ? v.label.slice(v.value.length + 3) : "" })
            }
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
      {AMOUNTS.map((a) => (
        <TableCell key={a.key} align="right" sx={cellSx}>
          {readOnly ? (
            row[a.key]
          ) : (
            <TextField
              type="number"
              size="small"
              variant="standard"
              value={row[a.key]}
              onChange={(e) => onChange(row.key, { [a.key]: e.target.value })}
              InputProps={{ disableUnderline: true }}
              inputProps={{ step: a.step, "aria-label": `Line ${no} ${a.label}`, style: { textAlign: "right" } }}
            />
          )}
        </TableCell>
      ))}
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
  /** Document being opened; undefined = new entry. */
  doc?: AdjDocRow;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/**
 * Create / edit / view one wages adjustment entry (legacy FrmMAdj_ANG): fortnight end date, department and shift
 * on top, employee lines below, saved as a whole. Fortnights earlier than the latest one entered are view-only.
 */
export default function WagesAdjustmentDialog({ open, branchId, doc, onClose, onSaved }: Props) {
  const [setup, setSetup] = useState<AdjSetup>(EMPTY_SETUP);
  const [head, setHead] = useState<DocKey>({ fne_date: "", dept_code: "", wshift: "" });
  // key of the entry as saved: the backend moves the entry when the header changes
  const [orig, setOrig] = useState<DocKey | null>(null);
  const [readOnly, setReadOnly] = useState(false);
  const [rows, setRows] = useState<GridRow[]>(() => [blankRow()]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; severity: "error" | "info" } | null>(null);
  const fail = useCallback(
    (e: unknown) => setMessage({ text: e instanceof Error ? e.message : String(e), severity: "error" }),
    [],
  );

  const fetchDoc = useCallback(
    async (key: DocKey): Promise<DocResponse> => {
      const params = new URLSearchParams({
        branch_id: String(branchId), fne_date: key.fne_date, dept_code: key.dept_code, wshift: key.wshift,
      });
      const { data, error } = await fetchWithCookie<DocResponse>(
        `${apiRoutesPortalMasters.WINSOME_WAGES_ADJ_DOC}?${params}`, "GET",
      );
      if (error || !data) throw new Error(error || "Failed to load the entry");
      return data;
    },
    [branchId],
  );

  const applyDoc = useCallback((key: DocKey, res: DocResponse) => {
    setHead(key);
    setOrig(key);
    setReadOnly(!res.editable);
    setRows([...res.data.map(toGridRow), ...(res.editable ? [blankRow()] : [])]);
  }, []);

  useEffect(() => {
    if (!open || branchId == null) return;
    let cancelled = false;
    setMessage(null);
    setOrig(null);
    setReadOnly(false);
    setHead({ fne_date: "", dept_code: "", wshift: "" });
    setRows([blankRow()]);
    setLoading(true);
    (async () => {
      try {
        const key = doc && { fne_date: doc.fne_date, dept_code: doc.dept_code, wshift: doc.wshift };
        const [s, d] = await Promise.all([
          fetchWithCookie<{ data: AdjSetup }>(
            `${apiRoutesPortalMasters.WINSOME_WAGES_ADJ_SETUP}?branch_id=${branchId}`, "GET",
          ),
          key ? fetchDoc(key) : null,
        ]);
        if (cancelled) return;
        if (s.error || !s.data) throw new Error(s.error || "Failed to load options");
        const loaded = s.data.data;
        setSetup(loaded);
        if (key && d) applyDoc(key, d);
        else {
          // last completed fortnight (the list is newest first)
          const today = todayIso();
          setHead((h) => ({ ...h, fne_date: loaded.periods.find((p) => p.value < today)?.value ?? "" }));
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
  }, [open, branchId, doc, fetchDoc, applyDoc, fail]);

  // New entry: once fortnight, department and shift are picked, an entry that already exists is opened (as legacy
  // does when the grid is still empty). With lines already typed it is left alone — saving then says it exists.
  const untouched = rows.every(isBlank);
  useEffect(() => {
    if (!open || orig || !untouched || branchId == null || !head.fne_date || !head.dept_code || !head.wshift) return;
    let cancelled = false;
    fetchDoc(head)
      .then((res) => {
        if (cancelled || res.data.length === 0) return;
        applyDoc(head, res);
        setMessage({ text: "This entry already exists, so it was opened for editing.", severity: "info" });
      })
      .catch((e) => !cancelled && fail(e));
    return () => {
      cancelled = true;
    };
  }, [open, orig, untouched, branchId, head, fetchDoc, applyDoc, fail]);

  const changeRow = useCallback((key: number, patch: Partial<GridRow>) => {
    setRows((prev) => {
      const next = prev.map((r) => (r.key === key ? { ...r, ...patch } : r));
      return isBlank(next[next.length - 1]) ? next : [...next, blankRow()];
    });
  }, []);
  const removeRow = useCallback((key: number) => {
    setRows((prev) => {
      const next = prev.filter((r) => r.key !== key);
      return next.length > 0 && isBlank(next[next.length - 1]) ? next : [...next, blankRow()];
    });
  }, []);

  const save = async () => {
    const problem =
      (!head.fne_date && "Select the fortnight end date") ||
      (!head.dept_code && "Department can't be blank") ||
      (!head.wshift && "Shift can't be blank") ||
      checkRows(rows);
    if (problem) return fail(problem);
    setSaving(true);
    try {
      const { data, error } = await fetchWithCookie<{ message: string }>(
        apiRoutesPortalMasters.WINSOME_WAGES_ADJ_SAVE, "POST",
        {
          branch_id: branchId, ...head, orig,
          lines: rows.filter((r) => !isBlank(r)).map((r) => ({
            ecode: r.ecode,
            ...Object.fromEntries(AMOUNTS.map((a) => [a.key, Number(r[a.key] || 0)])),
          })),
        },
      );
      if (error || !data) throw new Error(error || "Save failed");
      onSaved(data.message);
      onClose();
    } catch (e) {
      fail(e);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    if (!orig || !window.confirm("Delete this whole adjustment entry?")) return;
    setSaving(true);
    try {
      const params = new URLSearchParams({
        branch_id: String(branchId), fne_date: orig.fne_date, dept_code: orig.dept_code, wshift: orig.wshift,
      });
      const { data, error } = await fetchWithCookie<{ message: string }>(
        `${apiRoutesPortalMasters.WINSOME_WAGES_ADJ_DELETE}?${params}`, "DELETE",
      );
      if (error || !data) throw new Error(error || "Delete failed");
      onSaved(data.message);
      onClose();
    } catch (e) {
      fail(e);
    } finally {
      setSaving(false);
    }
  };

  const totals = useMemo(
    () => Object.fromEntries(AMOUNTS.map((a) => [a.key, totalOf(rows, a.key)])) as Record<AmountKey, number>,
    [rows],
  );

  const picker = (field: keyof DocKey, label: string, options: Option[]) => {
    const value = head[field];
    const current = options.find((o) => o.value === value)
      // a closed fortnight is not in the list of open ones
      ?? (value ? { value, label: field === "fne_date" ? dmy(value) : value } : null);
    return (
      <Autocomplete
        autoHighlight
        disabled={readOnly}
        options={options}
        value={current}
        onChange={(_, v) => setHead((h) => ({ ...h, [field]: v?.value ?? "" }))}
        isOptionEqualToValue={(o, v) => o.value === v.value}
        size="small"
        renderInput={(params) => <TextField {...params} label={label} required />}
      />
    );
  };

  return (
    <>
      <Dialog open={open} onClose={onClose} {...fullScreenBesideSidebar}>
        <DialogTitle sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", pb: 1 }}>
          <Typography variant="h6" component="span">
            {`${readOnly ? "View" : orig ? "Edit" : "Create"} Wages Adjustment`}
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
              {readOnly && setup.last_fne && (
                <Alert severity="info">
                  View only: entries earlier than {dmy(setup.last_fne)}, the latest fortnight entered, are closed.
                </Alert>
              )}
              <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "2fr 2fr 1fr" }, gap: 2 }}>
                {picker("fne_date", "F/N E. Date", setup.periods)}
                {picker("dept_code", "Department", setup.depts)}
                {picker("wshift", "Shift", setup.shifts)}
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
                      <TableCell sx={{ ...headCellSx, minWidth: 260 }}>Employee</TableCell>
                      {AMOUNTS.map((a) => (
                        <TableCell key={a.key} align="right" sx={{ ...headCellSx, width: 120 }}>{a.label}</TableCell>
                      ))}
                      {!readOnly && <TableCell sx={{ ...headCellSx, width: 50 }} />}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.map((r, i) => (
                      <Line
                        key={r.key} row={r} no={i + 1} employees={setup.employees} readOnly={readOnly}
                        onChange={changeRow} onRemove={removeRow}
                      />
                    ))}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={2} sx={headCellSx}>Total</TableCell>
                      {AMOUNTS.map((a) => (
                        <TableCell key={a.key} align="right" sx={headCellSx}>{totals[a.key].toFixed(2)}</TableCell>
                      ))}
                      {!readOnly && <TableCell sx={headCellSx} />}
                    </TableRow>
                  </TableFooter>
                </Table>
              </TableContainer>

              <Typography variant="caption" color="text.secondary">
                Wages use only PF Amt (wages slip) and NPF Amt (OT slip). Adj HR and Adj Amt are saved for record.
                After a change, run Winsome Wages again for this fortnight.
              </Typography>

              <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
                {orig && !readOnly && (
                  <Button color="error" onClick={remove} disabled={saving} sx={{ mr: "auto" }}>Delete Entry</Button>
                )}
                <Button onClick={onClose}>Close</Button>
                {!readOnly && (
                  <Button variant="contained" startIcon={<SaveIcon size={18} />} onClick={save} disabled={saving}>
                    {saving ? "Saving..." : "Save"}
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
