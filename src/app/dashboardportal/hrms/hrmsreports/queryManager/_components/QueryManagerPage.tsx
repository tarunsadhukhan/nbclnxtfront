"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert, Autocomplete, Box, Button, CircularProgress, Divider, MenuItem, Paper, Stack, TextField, Typography,
} from "@mui/material";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import { useSidebarContext } from "@/components/dashboard/sidebarContext";
import { apiRoutesPortalMasters } from "@/utils/api";
import { fetchWithCookie } from "@/utils/apiClient2";
import { exportToXlsx } from "@/utils/exportToXlsx";

/**
 * HRMS Reports > NBJCL Query Manager > <category> > <query>: one saved query of the NBJCL legacy Smart-Eye
 * Query Manager, run-only (the menu replaces the legacy FrmQueryManager tree, one leaf per query).
 * Legacy flow: fill the parameters (FrmParam, red = mandatory) -> Execute -> grid with Total Rows, column Sum
 * (Ctrl+T), hide columns, Filter, Excel, Copy (FrmQueryPreview). The SQL lives in the backend (src/hrms/nbjclqm).
 */

type Option = { value: string; label: string };
type Param = {
  name: string; label: string; type: "date" | "string"; default: string; required: boolean; multi: boolean;
  has_options: boolean; options?: Option[];
};
type QueryMeta = { id: number; name: string; note: string; category_label: string; params: Param[] };
type Result = { columns: string[]; rows: unknown[][]; total: number; truncated: boolean };
type Value = string | string[];
type Row = Record<string, unknown> & { __id: number };

const BASE = apiRoutesPortalMasters.NBJCL_QUERY_MANAGER;
const memoKey = (id: number) => `nbjclQueryManager.params.${id}`;

/** Legacy kept each parameter's last value (OUQP.PValue); here the browser remembers it per query. */
function initialValues(q: QueryMeta): Record<string, Value> {
  let saved: Record<string, Value> = {};
  try {
    saved = JSON.parse(localStorage.getItem(memoKey(q.id)) || "{}");
  } catch {
    saved = {};
  }
  return Object.fromEntries(q.params.map((p) => [p.name, saved[p.name] ?? (p.multi ? [] : p.default ?? "")]));
}

const isNum = (v: unknown) => typeof v === "number";

export default function QueryManagerPage({ queryId }: { queryId: number }) {
  const { selectedBranches } = useSidebarContext();
  const branchId = selectedBranches.length > 0 ? selectedBranches[0] : undefined;

  const [selected, setSelected] = useState<QueryMeta | null>(null);
  const [values, setValues] = useState<Record<string, Value>>({});
  const [loadingParams, setLoadingParams] = useState(false);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sumCol, setSumCol] = useState("");
  const [copied, setCopied] = useState(false);

  // the query and its parameters, pick lists filled (the backend needs the NBJCL branch for those)
  useEffect(() => {
    setSelected(null);
    setResult(null);
    setError(null);
    setSumCol("");
    if (branchId == null || !Number.isFinite(queryId)) return;
    let cancelled = false;
    (async () => {
      setLoadingParams(true);
      const { data, error: err } = await fetchWithCookie<{ data: QueryMeta }>(
        `${BASE}/query/${queryId}?branch_id=${branchId}`, "GET");
      if (cancelled) return;
      setLoadingParams(false);
      if (err || !data) {
        setError(err || "Failed to load the query");
        return;
      }
      setSelected(data.data);
      setValues(initialValues(data.data));
    })();
    return () => {
      cancelled = true;
    };
  }, [queryId, branchId]);

  const execute = useCallback(async () => {
    if (!selected || branchId == null) return;
    const missing = selected.params.find((p) => {
      const v = values[p.name];
      return p.required && (Array.isArray(v) ? v.length === 0 : !String(v ?? "").trim());
    });
    if (missing) {
      setError(`Please enter ${missing.label}`);
      return;
    }
    try {
      localStorage.setItem(memoKey(selected.id), JSON.stringify(values));
    } catch {
      /* storage full or blocked: remembering the values is optional */
    }
    setRunning(true);
    setError(null);
    setResult(null);
    setSumCol("");
    const { data, error: err } = await fetchWithCookie<{ data: Result }>(`${BASE}/run`, "POST", {
      branch_id: branchId, query_id: selected.id, params: values,
    });
    setRunning(false);
    if (err || !data) {
      setError(err || "The query failed");
      return;
    }
    setResult(data.data);
  }, [selected, values, branchId]);

  const rows: Row[] = useMemo(
    () => (result?.rows ?? []).map((r, i) => {
      const o: Row = { __id: i };
      result!.columns.forEach((c, j) => {
        o[c] = r[j];
      });
      return o;
    }),
    [result],
  );

  const numericCols = useMemo(() => {
    if (!result) return [] as string[];
    return result.columns.filter((c, j) => {
      const vals = result.rows.map((r) => r[j]).filter((v) => v !== null && v !== "");
      return vals.length > 0 && vals.every(isNum);
    });
  }, [result]);

  const columns: GridColDef<Row>[] = useMemo(
    () => (result?.columns ?? []).map((c) => {
      const numeric = numericCols.includes(c);
      return {
        field: c, headerName: c, minWidth: 90, flex: 1, type: numeric ? "number" : "string",
        ...(numeric ? {} : { valueFormatter: (v: unknown) => (v === null || v === undefined ? "" : String(v)) }),
      } as GridColDef<Row>;
    }),
    [result, numericCols],
  );

  const sum = useMemo(() => {
    if (!sumCol) return null;
    return rows.reduce((s, r) => s + (isNum(r[sumCol]) ? (r[sumCol] as number) : 0), 0);
  }, [rows, sumCol]);

  const plainRows = useCallback(
    () => rows.map((r) => Object.fromEntries(result!.columns.map((c) => [c, r[c] ?? ""]))),
    [rows, result],
  );

  const toExcel = useCallback(() => {
    if (!result || !selected) return;
    const name = selected.name.replace(/[^A-Za-z0-9 _-]+/g, "").trim() || "query";
    exportToXlsx(plainRows(), { fileName: `${name}.xlsx`, sheetName: name.slice(0, 31) });
  }, [result, selected, plainRows]);

  const copy = useCallback(async () => {
    if (!result) return;
    const lines = [result.columns.join("\t"), ...result.rows.map((r) => r.map((v) => (v ?? "")).join("\t"))];
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("The browser blocked the clipboard; use Excel instead");
    }
  }, [result]);

  const setValue = (name: string, v: Value) => setValues((cur) => ({ ...cur, [name]: v }));

  const paramInput = (p: Param) => {
    const v = values[p.name];
    const label = p.label + (p.required ? " *" : "");
    const sx = p.required ? { "& .MuiInputLabel-root": { color: "error.main" } } : undefined;
    if (p.type === "date") {
      return (
        <TextField key={p.name} type="date" size="small" label={label} sx={sx} value={(v as string) || ""}
          onChange={(e) => setValue(p.name, e.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
      );
    }
    const options = p.options ?? [];
    if (p.multi) {
      const picked = options.filter((o) => (v as string[] | undefined)?.includes(o.value));
      return (
        <Autocomplete key={p.name} multiple size="small" options={options} value={picked} disableCloseOnSelect
          getOptionLabel={(o) => (o.label && o.label !== o.value ? `${o.value} - ${o.label}` : o.value)}
          isOptionEqualToValue={(a, b) => a.value === b.value}
          onChange={(_e, sel) => setValue(p.name, sel.map((o) => o.value))}
          renderInput={(params) => (
            <TextField {...params} label={label} sx={sx} placeholder={picked.length ? "" : "All"} />
          )} />
      );
    }
    if (p.has_options) {
      return (
        <Autocomplete key={p.name} freeSolo size="small" options={options} value={(v as string) || ""}
          getOptionLabel={(o) => (typeof o === "string" ? o
            : o.label && o.label !== o.value ? `${o.value} - ${o.label}` : o.value)}
          onChange={(_e, sel) => setValue(p.name, sel == null ? "" : typeof sel === "string" ? sel : sel.value)}
          onInputChange={(_e, text, reason) => reason === "input" && setValue(p.name, text)}
          renderInput={(params) => <TextField {...params} label={label} sx={sx} />} />
      );
    }
    return (
      <TextField key={p.name} size="small" label={label} sx={sx} value={(v as string) ?? ""}
        onChange={(e) => setValue(p.name, e.target.value)} />
    );
  };

  return (
    <Box sx={{ p: 2 }}>
      <Box>
        {branchId == null && <Alert severity="info" sx={{ mb: 2 }}>Select the NBJCL MILL branch in the sidebar.</Alert>}
        {loadingParams && !selected && <Box sx={{ display: "flex", justifyContent: "center", p: 4 }}><CircularProgress /></Box>}
        {selected && (
          <Paper variant="outlined" sx={{ p: 2, mb: 2 }}>
            <Typography variant="caption" color="text.secondary">NBJCL Query Manager › {selected.category_label}</Typography>
            <Typography variant="h6" sx={{ mb: 1 }}>{selected.name}</Typography>
            {selected.note && <Alert severity="info" sx={{ mb: 2 }}>{selected.note}</Alert>}
            <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))", gap: 2 }}>
              {selected.params.map(paramInput)}
            </Box>
            {selected.params.length > 0 && (
              <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
                Red fields are mandatory. A multi-select left empty means all.
              </Typography>
            )}
            <Button variant="contained" sx={{ mt: 2 }} onClick={execute}
              disabled={running || loadingParams || branchId == null}>
              {running ? "Executing…" : "Execute"}
            </Button>
          </Paper>
        )}
        {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
        {running && <Box sx={{ display: "flex", justifyContent: "center", p: 4 }}><CircularProgress /></Box>}
        {result && (
          <Paper variant="outlined" sx={{ p: 2 }}>
            <Stack direction="row" spacing={2} sx={{ mb: 1, alignItems: "center", flexWrap: "wrap" }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>Total Rows = {result.total}</Typography>
              <TextField select size="small" label="Sum" value={sumCol} sx={{ minWidth: 180 }}
                onChange={(e) => setSumCol(e.target.value)} disabled={numericCols.length === 0}>
                <MenuItem value="">—</MenuItem>
                {numericCols.map((c) => <MenuItem key={c} value={c}>{c}</MenuItem>)}
              </TextField>
              {sum !== null && (
                <Typography variant="body2">
                  {sumCol} = {sum.toLocaleString("en-IN", { maximumFractionDigits: 3 })}
                </Typography>
              )}
              <Box sx={{ flex: 1 }} />
              <Button size="small" variant="outlined" onClick={copy} disabled={!result.rows.length}>
                {copied ? "Copied" : "Copy"}
              </Button>
              <Button size="small" variant="outlined" onClick={toExcel} disabled={!result.rows.length}>Excel</Button>
            </Stack>
            {result.truncated && (
              <Alert severity="warning" sx={{ mb: 1 }}>
                Only the first {result.total.toLocaleString("en-IN")} rows are shown; narrow the dates or filters.
              </Alert>
            )}
            <Divider sx={{ mb: 1 }} />
            <Box sx={{ height: "65vh" }}>
              <DataGrid rows={rows} columns={columns} getRowId={(r) => r.__id} density="compact" showToolbar
                initialState={{ pagination: { paginationModel: { pageSize: 100 } } }} pageSizeOptions={[25, 50, 100]}
                disableRowSelectionOnClick />
            </Box>
          </Paper>
        )}
      </Box>
    </Box>
  );
}
