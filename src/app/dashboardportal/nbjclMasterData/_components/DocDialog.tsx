"use client";

import React, { memo, useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert, Autocomplete, Box, Button, Checkbox, CircularProgress, Dialog, DialogContent, DialogTitle, IconButton,
  Snackbar, Table, TableBody, TableCell, TableContainer, TableFooter, TableHead, TableRow, TextField, Typography,
  createFilterOptions,
} from "@mui/material";
import { Plus, Save as SaveIcon, Trash2 as DeleteIcon, X } from "lucide-react";
import { todayIso } from "@/components/reports/reportDates";
import { entryGridCellColorsSx, fullScreenBesideSidebar, handleGridEnterKey } from "@/components/ui/entryGrid";
import { apiRoutesPortalMasters } from "@/utils/api";
import { fetchWithCookie } from "@/utils/apiClient2";
import { blankRow, cellValue, checkRows, toApi, toRow } from "./docForms";
import type { ApiLine, Column, DocData, DocForm, DocRow, GridRow, KeyField, Option, Options } from "./docForms";

const cellSx = { border: "1px solid", borderColor: "divider", py: 0.5, px: 1, whiteSpace: "nowrap" } as const;
const headCellSx = { ...cellSx, fontWeight: 600, backgroundColor: "action.hover" } as const;
// long option lists (employees): show the first matches only
const filterOptions = createFilterOptions<Option>({ limit: 100 });

interface CellProps {
  column: Column;
  row: GridRow;
  no: number;
  options: Option[];
  readOnly: boolean;
  onChange: (k: number, key: string, value: string) => void;
}

function SelectCell({ column, row, no, options, readOnly, onChange }: CellProps) {
  const value = row.v[column.key] ?? "";
  const current = options.find((o) => o.value === value) ?? (value ? { value, label: value } : null);
  if (readOnly) return <>{current?.label ?? ""}</>;
  return (
    <Autocomplete
      autoHighlight size="small" options={options} value={current} filterOptions={filterOptions}
      onChange={(_, v) => onChange(row.k, column.key, v?.value ?? "")}
      isOptionEqualToValue={(o, v) => o.value === v.value}
      renderInput={(params) => (
        <TextField {...params} variant="standard" inputProps={{ ...params.inputProps, "aria-label": `Line ${no} ${column.label}` }} />
      )}
    />
  );
}

interface LineProps {
  form: DocForm;
  row: GridRow;
  no: number;
  options: Options;
  keyValues: Record<string, string>;
  readOnly: boolean;
  onChange: (k: number, key: string, value: string) => void;
  onRemove: (k: number) => void;
}

const Line = memo(function Line({ form, row, no, options, keyValues, readOnly: docReadOnly, onChange, onRemove }: LineProps) {
  const readOnly = docReadOnly || (form.lockSaved === true && row.saved === true);
  const removable = !docReadOnly && !readOnly && !form.oneLine;
  return (
    <TableRow>
      <TableCell sx={cellSx}>{no}</TableCell>
      {form.lines === "pick" && <TableCell sx={cellSx}>{row.ecode}</TableCell>}
      {form.lines === "pick" && <TableCell sx={cellSx}>{row.ename}</TableCell>}
      {form.columns.map((c) => {
        const label = `Line ${no} ${c.label}`;
        if (c.kind === "flag") {
          return (
            <TableCell key={c.key} align="center" sx={{ ...cellSx, p: 0 }}>
              <Checkbox
                size="small" checked={row.v[c.key] === "Y"} disabled={readOnly} inputProps={{ "aria-label": label }}
                onChange={(e) => onChange(row.k, c.key, e.target.checked ? "Y" : "N")}
              />
            </TableCell>
          );
        }
        if (c.kind === "ro" || c.kind === "calc") {
          return <TableCell key={c.key} align="right" sx={headCellSx}>{cellValue(c, row.v)}</TableCell>;
        }
        if (c.kind === "select") {
          const by = c.filterBy ? row.v[c.filterBy] ?? keyValues[c.filterBy] ?? "" : null;
          const opts = (options[c.key] ?? []).filter((o) => by == null || o.group === by || o.group === "*");
          return (
            <TableCell key={c.key} sx={{ ...cellSx, minWidth: c.width ?? 160 }}>
              <SelectCell column={c} row={row} no={no} options={opts} readOnly={readOnly} onChange={onChange} />
            </TableCell>
          );
        }
        return (
          <TableCell key={c.key} align={c.kind === "num" ? "right" : "left"} sx={{ ...cellSx, minWidth: c.width }}>
            {readOnly ? (
              row.v[c.key]
            ) : (
              <TextField
                type={c.kind === "num" ? "number" : "text"} size="small" variant="standard" fullWidth
                value={row.v[c.key] ?? ""} onChange={(e) => onChange(row.k, c.key, e.target.value)}
                InputProps={{ disableUnderline: true }}
                inputProps={{
                  step: c.step, "aria-label": label, style: { textAlign: c.kind === "num" ? "right" : "left" },
                }}
              />
            )}
          </TableCell>
        );
      })}
      {!docReadOnly && (
        <TableCell align="center" sx={cellSx}>
          {removable && (
            <IconButton size="small" color="error" onClick={() => onRemove(row.k)} aria-label={`Remove line ${no}`}>
              <DeleteIcon size={16} />
            </IconButton>
          )}
        </TableCell>
      )}
    </TableRow>
  );
});

interface Props {
  form: DocForm;
  open: boolean;
  branchId: number | undefined;
  /** Entry being opened; undefined = new entry. */
  doc?: DocRow;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/**
 * Create / edit / view one entry of an NBJCL Master Data screen: key fields on top, lines below, saved as a whole.
 * An entry is found by its key: picking the key of a saved entry opens it, never doubles it.
 */
export default function DocDialog({ form, open, branchId, doc, onClose, onSaved }: Props) {
  const base = `${apiRoutesPortalMasters.NBJCL_MASTER_DATA}/${form.screen}`;
  const [options, setOptions] = useState<Options>({});
  const [keyValues, setKeyValues] = useState<Record<string, string>>({});
  const [loaded, setLoaded] = useState<DocData | null>(null); // answer for the key on top
  const [editing, setEditing] = useState(false); // a saved entry is open: its key is fixed
  const [rows, setRows] = useState<GridRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; severity: "error" | "info" } | null>(null);
  const [toolInput, setToolInput] = useState<Record<string, string>>({});
  const fail = useCallback(
    (e: unknown) => setMessage({ text: e instanceof Error ? e.message : String(e), severity: "error" }),
    [],
  );

  const readOnly = loaded != null && !loaded.editable;
  // A blank optional key (old-program entries saved without one) only when opened from the list: a new entry
  // waits for every key, so it doesn't open (and lock) such an entry before the user picks one.
  const keysReady = form.keys.every((k) => keyValues[k.key] || (k.optional && doc));

  const call = useCallback(
    async <T,>(part: string, params: Record<string, string> = {}, method = "GET", body?: unknown): Promise<T> => {
      const query = method === "POST" ? "" : `?${new URLSearchParams({ branch_id: String(branchId), ...params })}`;
      const { data, error } = await fetchWithCookie<T>(`${base}/${part}${query}`, method, body);
      if (error || !data) throw new Error(error || "Request failed");
      return data;
    },
    [base, branchId],
  );

  useEffect(() => {
    if (!open || branchId == null) return;
    let cancelled = false;
    setMessage(null);
    setEditing(false);
    setLoaded(null);
    setRows([]);
    const start: Record<string, string> = {};
    for (const k of form.keys) start[k.key] = (doc ? String(doc[k.key] ?? "") : k.default ?? "") || (k.kind === "date" ? todayIso() : "");
    setKeyValues(start);
    setToolInput({});
    setLoading(true);
    call<{ data: Options }>("setup")
      .then((s) => !cancelled && setOptions(s.data))
      .catch((e) => !cancelled && fail(e))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [open, branchId, doc, form, call, fail]);

  // Once the key is known, load what is saved under it.
  useEffect(() => {
    if (!open || branchId == null || !keysReady) return;
    let cancelled = false;
    call<{ data: DocData }>("doc", keyValues)
      .then(({ data }) => {
        if (cancelled) return;
        setLoaded(data);
        if (data.lines.length === 0) {
          if (form.oneLine) setRows([blankRow(form, data.newRow)]);
          return;
        }
        setEditing(form.keys.length > 0);
        setRows(data.lines.map((l) => ({ ...toRow(form, l), saved: true })));
        if (!doc && data.editable && form.keys.length > 0) {
          setMessage({ text: "This entry already exists, so it was opened for editing.", severity: "info" });
        }
      })
      .catch((e) => !cancelled && fail(e));
    return () => {
      cancelled = true;
    };
  }, [open, branchId, keyValues, keysReady, doc, form, call, fail]);

  const setKey = (key: string, value: string) => {
    // the lines belong to the key they were entered for
    setRows([]);
    setLoaded(null);
    setKeyValues((kv) => {
      const next = { ...kv, [key]: value };
      for (const k of form.keys) if (k.filterBy === key) next[k.key] = "";
      return next;
    });
  };
  const keyOptions = (k: KeyField) =>
    (options[k.key] ?? []).filter(
      (o) => !k.filterBy || !o.group || o.group === "*" || o.group.split(",").includes(keyValues[k.filterBy]),
    );
  const changeRow = useCallback((k: number, key: string, value: string) => {
    setRows((prev) => prev.map((r) => {
      if (r.k !== k) return r;
      const v = { ...r.v, [key]: value };
      for (const c of form.columns) if (c.filterBy === key) v[c.key] = ""; // occupation of another department
      return { ...r, v };
    }));
  }, [form]);
  const removeRow = useCallback((k: number) => setRows((prev) => prev.filter((r) => r.k !== k)), []);

  const fill = () => {
    if (!loaded?.fill) return fail("Select the key fields first");
    if (loaded.fill.length === 0) return fail("Nothing to fill for this selection");
    if (rows.length > 0 && !window.confirm("Replace the lines already in the grid?")) return;
    setRows(loaded.fill.map((l) => toRow(form, l)));
  };
  const addable = useMemo(() => {
    const used = new Set(rows.map((r) => r.id));
    return (loaded?.candidates ?? []).filter((c) => !used.has(c.value));
  }, [loaded, rows]);
  const addEmployee = async (id: string) => {
    try {
      const { data } = await call<{ data: ApiLine[] }>("lines", {}, "POST", {
        branch_id: branchId, ...keyValues, ids: [id],
      });
      setRows((prev) => [...prev, ...data.map((l) => toRow(form, l))]);
    } catch (e) {
      fail(e);
    }
  };

  const save = async () => {
    const missing = form.keys.find((k) => !k.optional && !keyValues[k.key]);
    const problem =
      (missing && `Please select the ${missing.label}`) ||
      (rows.length === 0 && "Kindly enter at least one line") ||
      checkRows(form, rows);
    if (problem) return fail(problem);
    setSaving(true);
    try {
      const { data, error } = await fetchWithCookie<{ message: string }>(`${base}/save`, "POST", {
        branch_id: branchId, ...keyValues, lines: rows.map((r) => toApi(form, r)),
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
      const data = await call<{ message: string }>("delete", keyValues, "DELETE");
      onSaved(data.message);
      onClose();
    } catch (e) {
      fail(e);
    } finally {
      setSaving(false);
    }
  };

  const total = (c: Column) => rows.reduce((t, r) => t + (Number(cellValue(c, r.v)) || 0), 0);
  const fixedCols = form.lines === "pick" ? 3 : 1;
  const wide = form.columns.length > 10;

  return (
    <>
      <Dialog open={open} onClose={onClose} {...fullScreenBesideSidebar}>
        <DialogTitle sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", pb: 1 }}>
          <Typography variant="h6" component="span">
            {`${readOnly ? "View" : editing || form.single ? "Edit" : "Create"} ${form.title}`}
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
              {readOnly && <Alert severity="info">{loaded?.note || "View only."}</Alert>}
              {form.keys.length > 0 && (
                <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr", lg: "1fr 1.4fr" } }}>
                  {form.keys.map((k) =>
                    k.kind === "date" ? (
                      <TextField
                        key={k.key} type="date" size="small" required label={k.label} value={keyValues[k.key] ?? ""}
                        disabled={editing} InputLabelProps={{ shrink: true }} onChange={(e) => setKey(k.key, e.target.value)}
                      />
                    ) : (
                      <Autocomplete
                        key={k.key} autoHighlight disabled={editing} size="small" options={keyOptions(k)}
                        filterOptions={filterOptions}
                        value={(options[k.key] ?? []).find((o) => o.value === keyValues[k.key])
                          ?? (keyValues[k.key] ? { value: keyValues[k.key], label: keyValues[k.key] } : null)}
                        onChange={(_, v) => setKey(k.key, v?.value ?? "")}
                        isOptionEqualToValue={(o, v) => o.value === v.value}
                        renderInput={(params) => <TextField {...params} label={k.label} required={!k.optional} />}
                      />
                    ),
                  )}
                </Box>
              )}
              {loaded?.info && loaded.info.length > 0 && (
                <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
                  {loaded.info.map((f) => (
                    <TextField
                      key={f.label} size="small" label={f.label} value={f.value ?? ""} disabled
                      InputLabelProps={{ shrink: true }}
                    />
                  ))}
                </Box>
              )}
              {!readOnly && form.tools?.map((t) => (
                <Box key={t.label} sx={{ display: "flex", gap: 2, alignItems: "center", flexWrap: "wrap" }}>
                  {t.inputs.map((inp) => (
                    <TextField
                      key={inp.key} type="number" size="small" label={inp.label} value={toolInput[inp.key] ?? ""}
                      InputLabelProps={{ shrink: true }} sx={{ width: 160 }}
                      onChange={(e) => setToolInput((x) => ({ ...x, [inp.key]: e.target.value }))}
                    />
                  ))}
                  <Button
                    variant="outlined" disabled={rows.length === 0}
                    onClick={() => {
                      const out = t.apply(rows, toolInput);
                      if (typeof out === "string") fail(out);
                      else setRows(out);
                    }}
                  >
                    {t.label}
                  </Button>
                </Box>
              ))}
              {!readOnly && !form.oneLine && (
                <Box sx={{ display: "flex", gap: 2, alignItems: "center", flexWrap: "wrap" }}>
                  {loaded?.fill != null && (
                    <Button variant="outlined" onClick={fill} disabled={saving}>Fill</Button>
                  )}
                  {form.lines === "pick" && (
                    <Autocomplete
                      autoHighlight options={addable} value={null} blurOnSelect clearOnBlur size="small"
                      filterOptions={filterOptions} disabled={!loaded} sx={{ minWidth: 360, flex: 1 }}
                      onChange={(_, v) => v && addEmployee(v.value)}
                      renderInput={(params) => <TextField {...params} label="Add Employee" />}
                    />
                  )}
                  {form.lines === "free" && !form.oneLine && (
                    <Button
                      variant="outlined" startIcon={<Plus size={16} />} disabled={!loaded}
                      onClick={() => setRows((prev) => [...prev, blankRow(form, loaded?.newRow)])}
                    >
                      Add Row
                    </Button>
                  )}
                </Box>
              )}

              <TableContainer sx={{ overflowX: "auto" }}>
                <Table
                  size="small"
                  sx={{
                    minWidth: wide ? 1600 : 700, border: "1px solid", borderColor: "divider",
                    borderCollapse: "collapse", "& .MuiInputBase-input": { fontSize: "0.875rem" },
                  }}
                >
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ ...headCellSx, width: 48 }}>S.No.</TableCell>
                      {form.lines === "pick" && <TableCell sx={headCellSx}>E.Code</TableCell>}
                      {form.lines === "pick" && <TableCell sx={{ ...headCellSx, minWidth: 180 }}>E.Name</TableCell>}
                      {form.columns.map((c) => (
                        <TableCell
                          key={c.key} sx={headCellSx}
                          align={c.kind === "flag" ? "center" : ["num", "ro", "calc"].includes(c.kind) ? "right" : "left"}
                        >
                          {c.label}
                        </TableCell>
                      ))}
                      {!readOnly && <TableCell sx={{ ...headCellSx, width: 50 }} />}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.map((r, i) => (
                      <Line
                        key={r.k} form={form} row={r} no={i + 1} options={options} keyValues={keyValues}
                        readOnly={readOnly} onChange={changeRow} onRemove={removeRow}
                      />
                    ))}
                    {rows.length === 0 && (
                      <TableRow>
                        <TableCell
                          colSpan={form.columns.length + fixedCols + 1} align="center"
                          sx={{ ...cellSx, color: "text.secondary" }}
                        >
                          {!keysReady
                            ? "Fill in the fields above first."
                            : form.lines === "pick"
                              ? "Press Fill, or use Add Employee."
                              : "Press Add Row to enter a line."}
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                  {form.lines === "pick" && (
                    <TableFooter>
                      <TableRow>
                        <TableCell colSpan={fixedCols} sx={headCellSx}>Total ({rows.length} employees)</TableCell>
                        {form.columns.map((c) => (
                          <TableCell key={c.key} align="right" sx={headCellSx}>
                            {["num", "ro", "calc"].includes(c.kind) && !c.label.includes("HR") ? total(c).toFixed(2) : ""}
                          </TableCell>
                        ))}
                        {!readOnly && <TableCell sx={headCellSx} />}
                      </TableRow>
                    </TableFooter>
                  )}
                </Table>
              </TableContainer>

              <Typography variant="caption" color="text.secondary">{form.note}</Typography>

              <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
                {form.canDelete && editing && !readOnly && (
                  <Button color="error" onClick={remove} disabled={saving} sx={{ mr: "auto" }}>Delete Entry</Button>
                )}
                <Button onClick={onClose}>Close</Button>
                {!readOnly && (
                  <Button
                    variant="contained" startIcon={<SaveIcon size={18} />} onClick={save}
                    disabled={saving || !loaded}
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
