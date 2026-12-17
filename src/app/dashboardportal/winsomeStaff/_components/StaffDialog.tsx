"use client";

import React, { memo, useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert, Autocomplete, Box, Button, Checkbox, CircularProgress, Dialog, DialogContent, DialogTitle, IconButton,
  Snackbar, Table, TableBody, TableCell, TableContainer, TableFooter, TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import { Save as SaveIcon, Trash2 as DeleteIcon, X } from "lucide-react";
import { todayIso } from "@/components/reports/reportDates";
import { entryGridCellColorsSx, fullScreenBesideSidebar, handleGridEnterKey } from "@/components/ui/entryGrid";
import { apiRoutesPortalMasters } from "@/utils/api";
import { fetchWithCookie } from "@/utils/apiClient2";
import { calc, checkRows, monthEnd, toRow } from "./staffForms";
import type { GridRow, Option, StaffDoc, StaffDocRow, StaffForm, StaffSetup } from "./staffForms";

const cellSx = { border: "1px solid", borderColor: "divider", py: 0.5, px: 1, whiteSpace: "nowrap" } as const;
const headCellSx = { ...cellSx, fontWeight: 600, backgroundColor: "action.hover" } as const;

interface LineProps {
  form: StaffForm;
  row: GridRow;
  no: number;
  days: number;
  readOnly: boolean;
  onChange: (ecode: string, key: string, value: string) => void;
  onRemove: (ecode: string) => void;
}

const Line = memo(function Line({ form, row, no, days, readOnly, onChange, onRemove }: LineProps) {
  return (
    <TableRow>
      <TableCell sx={cellSx}>{no}</TableCell>
      <TableCell sx={cellSx}>{row.ecode}</TableCell>
      <TableCell sx={cellSx}>{row.ename}</TableCell>
      {form.columns.map((c) => {
        const label = `Line ${no} ${c.label}`;
        if (c.kind === "flag") {
          return (
            <TableCell key={c.key} align="center" sx={{ ...cellSx, p: 0 }}>
              <Checkbox
                size="small" checked={row.v[c.key] === "Y"} disabled={readOnly} inputProps={{ "aria-label": label }}
                onChange={(e) => onChange(row.ecode, c.key, e.target.checked ? "Y" : "N")}
              />
            </TableCell>
          );
        }
        if (c.kind === "calc") {
          return <TableCell key={c.key} align="right" sx={headCellSx}>{calc(c.key, row.v, days)}</TableCell>;
        }
        return (
          <TableCell key={c.key} align="right" sx={cellSx}>
            {readOnly ? (
              row.v[c.key]
            ) : (
              <TextField
                type="number" size="small" variant="standard" fullWidth value={row.v[c.key]}
                onChange={(e) => onChange(row.ecode, c.key, e.target.value)}
                InputProps={{ disableUnderline: true }}
                inputProps={{ step: c.step, "aria-label": label, style: { textAlign: "right" } }}
              />
            )}
          </TableCell>
        );
      })}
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
  form: StaffForm;
  open: boolean;
  branchId: number | undefined;
  /** Entry being opened; undefined = new entry. */
  doc?: StaffDocRow;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/**
 * Create / edit / view one entry of the Winsome STAFF menu: date (or salary month) and staff group on top, one line
 * per employee below, saved as a whole. Fill lists the whole group; Add Employee takes them one by one.
 */
export default function StaffDialog({ form, open, branchId, doc, onClose, onSaved }: Props) {
  const isAttn = form.kind === "attn";
  const [setup, setSetup] = useState<StaffSetup>({ groups: [], periods: [] });
  const [edate, setEdate] = useState("");
  const [group, setGroup] = useState("");
  const [loadedDoc, setLoadedDoc] = useState<StaffDoc | null>(null); // answer for the key on top
  const [editing, setEditing] = useState(false); // a saved entry is open: its key is fixed
  const [rows, setRows] = useState<GridRow[]>([]);
  const [fillWith, setFillWith] = useState({ cal: "", present: "", rest: "" });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; severity: "error" | "info" } | null>(null);
  const fail = useCallback(
    (e: unknown) => setMessage({ text: e instanceof Error ? e.message : String(e), severity: "error" }),
    [],
  );

  const days = loadedDoc?.days ?? 0;
  const readOnly = loadedDoc != null && !loadedDoc.editable;

  const call = useCallback(
    async <T,>(url: string, params: Record<string, string> = {}, method = "GET"): Promise<T> => {
      const { data, error } = await fetchWithCookie<T>(
        `${url}?${new URLSearchParams({ branch_id: String(branchId), ...params })}`, method,
      );
      if (error || !data) throw new Error(error || "Request failed");
      return data;
    },
    [branchId],
  );
  const keyOf = (date: string, grp: string) => {
    const [egroup = "", sub_group = ""] = grp.split("|");
    return { edate: date, egroup, sub_group };
  };

  useEffect(() => {
    if (!open || branchId == null) return;
    let cancelled = false;
    setMessage(null);
    setEditing(false);
    setLoadedDoc(null);
    setRows([]);
    setGroup(doc ? `${doc.egroup}|${doc.sub_group}` : "");
    setEdate(doc ? doc.edate : isAttn ? "" : monthEnd(todayIso()));
    setLoading(true);
    call<{ data: StaffSetup }>(apiRoutesPortalMasters.WINSOME_STAFF_SETUP)
      .then((s) => {
        if (cancelled) return;
        setSetup(s.data);
        if (!doc && isAttn) {
          // the last finished month; the list is oldest first
          const done = s.data.periods.filter((p) => p.value < todayIso());
          setEdate((done[done.length - 1] ?? s.data.periods[0])?.value ?? "");
        }
      })
      .catch((e) => !cancelled && fail(e))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [open, branchId, doc, isAttn, call, fail]);

  // Once date and group are known, load what is saved under them; an existing entry is opened, never doubled.
  useEffect(() => {
    if (!open || branchId == null || !edate || !group) return;
    let cancelled = false;
    call<{ data: StaffDoc }>(`${form.url}_doc`, keyOf(edate, group))
      .then(({ data }) => {
        if (cancelled) return;
        setLoadedDoc(data);
        const month = String(data.days ?? "");
        setFillWith({ cal: String(data.lines[0]?.CalculativeDay ?? month), present: month, rest: "" });
        if (data.lines.length === 0) return;
        setEditing(true);
        setRows(data.lines.map((l) => toRow(form, l)));
        if (!doc && data.editable) {
          setMessage({ text: "This entry already exists, so it was opened for editing.", severity: "info" });
        }
      })
      .catch((e) => !cancelled && fail(e));
    return () => {
      cancelled = true;
    };
  }, [open, branchId, edate, group, doc, form, call, fail]);

  // the lines belong to the key they were entered for
  const resetLines = () => {
    setRows([]);
    setLoadedDoc(null);
  };
  const changeRow = useCallback((ecode: string, key: string, value: string) => {
    setRows((prev) => prev.map((r) => (r.ecode === ecode ? { ...r, v: { ...r.v, [key]: value } } : r)));
  }, []);
  const removeRow = useCallback((ecode: string) => setRows((prev) => prev.filter((r) => r.ecode !== ecode)), []);

  const newRow = (line: StaffDoc["staff"][number]) =>
    toRow(form, line, isAttn ? { PresentDay: fillWith.present, RestDay: fillWith.rest } : {});
  const fill = () => {
    if (!loadedDoc) return fail("Select the date and the group first");
    if (loadedDoc.staff.length === 0) return fail(form.noStaff);
    if (rows.length > 0 && !window.confirm("Replace the lines already in the grid?")) return;
    setRows(loadedDoc.staff.map(newRow));
  };
  const addable = useMemo(() => {
    const used = new Set(rows.map((r) => r.ecode));
    return (loadedDoc?.staff ?? []).filter((s) => !used.has(s.ecode))
      .map((s) => ({ value: s.ecode, label: `${s.ecode} - ${s.ename}` }));
  }, [loadedDoc, rows]);

  const save = async () => {
    const cal = Number(fillWith.cal);
    const problem =
      (!edate && `Select the ${form.dateLabel}`) ||
      (!group && "Sub Group can't be blank") ||
      (isAttn && !(cal > 0 && cal <= 31) && "Please enter Calculative Days (1 to 31)") ||
      checkRows(form, rows, days);
    if (problem) return fail(problem);
    setSaving(true);
    try {
      const { data, error } = await fetchWithCookie<{ message: string }>(`${form.url}_save`, "POST", {
        branch_id: branchId, ...keyOf(edate, group), edit: editing, ...(isAttn ? { cal_days: cal } : {}),
        lines: rows.map((r) => ({
          ecode: r.ecode,
          ...Object.fromEntries(form.columns.filter((c) => c.kind !== "calc").map((c) => [
            c.key, c.kind === "flag" ? r.v[c.key] : Number(r.v[c.key] || 0),
          ])),
        })),
      });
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
    if (!window.confirm("Delete this whole entry?")) return;
    setSaving(true);
    try {
      const data = await call<{ message: string }>(`${form.url}_delete`, keyOf(edate, group), "DELETE");
      onSaved(data.message);
      onClose();
    } catch (e) {
      fail(e);
    } finally {
      setSaving(false);
    }
  };

  const pick = (label: string, options: Option[], value: string, set: (v: string) => void) => (
    <Autocomplete
      autoHighlight disabled={editing} options={options} size="small"
      // a locked month, or a group without active employees, is not in the list any more
      value={options.find((o) => o.value === value) ?? (value ? { value, label: value.replace("|", " / ") } : null)}
      onChange={(_, v) => {
        resetLines();
        set(v?.value ?? "");
      }}
      isOptionEqualToValue={(o, v) => o.value === v.value}
      renderInput={(params) => <TextField {...params} label={label} required />}
    />
  );
  const header = (key: keyof typeof fillWith, label: string) => (
    <TextField
      type="number" size="small" label={label} value={fillWith[key]} inputProps={{ step: 0.5, min: 0, max: 31 }}
      InputLabelProps={{ shrink: true }} onChange={(e) => setFillWith((f) => ({ ...f, [key]: e.target.value }))}
    />
  );
  const total = (key: string, kind: string) =>
    rows.reduce((t, r) => t + (kind === "calc" ? calc(key, r.v, days) : Number(r.v[key]) || 0), 0);

  return (
    <>
      <Dialog open={open} onClose={onClose} {...fullScreenBesideSidebar}>
        <DialogTitle sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", pb: 1 }}>
          <Typography variant="h6" component="span">
            {`${readOnly ? "View" : editing ? "Edit" : "Create"} ${form.title}`}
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
              {readOnly && <Alert severity="info">{form.lockedNote}</Alert>}
              <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", lg: "1fr 1.4fr" } }}>
                {isAttn ? (
                  pick(form.dateLabel, setup.periods, edate, setEdate)
                ) : (
                  <TextField
                    type="date" size="small" required label={form.dateLabel} value={edate} disabled={editing}
                    InputLabelProps={{ shrink: true }}
                    onChange={(e) => {
                      resetLines();
                      setEdate(e.target.value);
                    }}
                  />
                )}
                {pick("E-Group / Sub Group", setup.groups, group, setGroup)}
              </Box>
              {!readOnly && (
                <Box
                  sx={{
                    display: "grid", gap: 2, alignItems: "center",
                    gridTemplateColumns: { xs: "1fr", lg: isAttn ? "1fr 1fr 1fr auto 2fr" : "auto 1fr" },
                  }}
                >
                  {isAttn && header("cal", "Cal. Days")}
                  {isAttn && header("present", "Present Day")}
                  {isAttn && header("rest", "Rest Day")}
                  <Button variant="outlined" onClick={fill} disabled={saving || !loadedDoc}>Fill</Button>
                  <Autocomplete
                    autoHighlight options={addable} value={null} blurOnSelect clearOnBlur size="small"
                    disabled={!loadedDoc}
                    onChange={(_, v) => {
                      const line = loadedDoc?.staff.find((s) => s.ecode === v?.value);
                      if (line) setRows((prev) => [...prev, newRow(line)]);
                    }}
                    renderInput={(params) => <TextField {...params} label="Add Employee" />}
                  />
                </Box>
              )}

              <TableContainer sx={{ overflowX: "auto" }}>
                <Table
                  size="small"
                  sx={{
                    minWidth: isAttn ? 1500 : 1100, border: "1px solid", borderColor: "divider",
                    borderCollapse: "collapse", "& .MuiInputBase-input": { fontSize: "0.875rem" },
                  }}
                >
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ ...headCellSx, width: 48 }}>SlNo</TableCell>
                      <TableCell sx={headCellSx}>E. Code</TableCell>
                      <TableCell sx={{ ...headCellSx, minWidth: 180 }}>E. Name</TableCell>
                      {form.columns.map((c) => (
                        <TableCell key={c.key} align={c.kind === "flag" ? "center" : "right"} sx={headCellSx}>
                          {c.label}
                        </TableCell>
                      ))}
                      {!readOnly && <TableCell sx={{ ...headCellSx, width: 50 }} />}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.map((r, i) => (
                      <Line
                        key={r.ecode} form={form} row={r} no={i + 1} days={days} readOnly={readOnly}
                        onChange={changeRow} onRemove={removeRow}
                      />
                    ))}
                    {rows.length === 0 && (
                      <TableRow>
                        <TableCell
                          colSpan={form.columns.length + 4} align="center" sx={{ ...cellSx, color: "text.secondary" }}
                        >
                          Select the group, then press Fill for everyone or use Add Employee.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                  <TableFooter>
                    <TableRow>
                      <TableCell colSpan={3} sx={headCellSx}>Total ({rows.length} employees)</TableCell>
                      {form.columns.map((c) => (
                        <TableCell key={c.key} align="right" sx={headCellSx}>
                          {c.kind === "flag" ? "" : total(c.key, c.kind).toFixed(2)}
                        </TableCell>
                      ))}
                      {!readOnly && <TableCell sx={headCellSx} />}
                    </TableRow>
                  </TableFooter>
                </Table>
              </TableContainer>

              <Typography variant="caption" color="text.secondary">{form.note}</Typography>

              <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
                {editing && !readOnly && (
                  <Button color="error" onClick={remove} disabled={saving} sx={{ mr: "auto" }}>Delete Entry</Button>
                )}
                <Button onClick={onClose}>Close</Button>
                {!readOnly && (
                  <Button
                    variant="contained" startIcon={<SaveIcon size={18} />} onClick={save}
                    disabled={saving || (!!edate && !!group && !loadedDoc)}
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
