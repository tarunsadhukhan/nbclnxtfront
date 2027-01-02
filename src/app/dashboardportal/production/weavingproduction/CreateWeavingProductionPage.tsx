"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Backdrop,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Snackbar,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { Save as SaveIcon, Upload as UploadIcon, X } from "lucide-react";
import { entryGridCellColorsSx, fullScreenBesideSidebar, handleGridEnterKey } from "@/components/ui/entryGrid";
import { fetchWithCookie } from "@/utils/apiClient2";
import { apiRoutesPortalMasters } from "@/utils/api";
import { useSidebarContext } from "@/components/dashboard/sidebarContext";
import { todayIso } from "@/components/reports/reportDates";
import WeavingProdEntryRow, { cellSx, isRowSavedClean } from "./_components/WeavingProdEntryRow";
import { lpSheetName, readWeavingUpload } from "./weavingUpload";
import type {
  EmployeeOption,
  MachineOption,
  Option,
  QualityOption,
  WeavingProdGridRow,
  WeavingProdRecord,
  WeavingProdSetup,
} from "./types";

const EMPTY_OPTIONS: Option[] = Object.freeze([]) as unknown as Option[];
const EMPTY_EMPLOYEES: EmployeeOption[] = Object.freeze([]) as unknown as EmployeeOption[];
const EMPTY_MACHINES: MachineOption[] = Object.freeze([]) as unknown as MachineOption[];
const EMPTY_QUALITIES: QualityOption[] = Object.freeze([]) as unknown as QualityOption[];

/** Smaller text for the whole entry screen, so more of the grid fits. */
const compactTextSx = {
  "& .MuiInputBase-input, & .MuiTableCell-root, & .MuiButton-root, & .MuiInputLabel-root": {
    fontSize: "0.75rem",
  },
} as const;

/** `detail` of a refused WEAVING_PROD_REPLACE_DATE call. */
interface ReplaceErrorDetail {
  existing?: number;
  errors?: { row: number; error: string }[];
}

interface Props {
  open: boolean;
  onClose: () => void;
  onSaved?: (message: string) => void;
  editId?: number;
}

const blankGridRow = (): WeavingProdGridRow => ({
  eb_id: "",
  machine_id: "",
  machine_id2: "",
  line_no: "",
  quality_id: "",
  wk_hrs: "",
  prod: "",
  shift: "",
  uploaded: false,
  saved_id: null,
  dirty: false,
  remarks: null,
});

/** Carry-forward row: quality repeats from the previous line (type and rate
 * derive from it). */
const carryForwardRow = (from: WeavingProdGridRow): WeavingProdGridRow => ({
  ...blankGridRow(),
  quality_id: from.quality_id,
});

/** A row is "complete" when it can become a saved line: worker, MC-1 and
 * quality chosen, prod > 0. */
function isRowComplete(row: WeavingProdGridRow): boolean {
  const prod = Number(row.prod);
  return (
    row.eb_id !== "" &&
    row.machine_id !== "" &&
    row.quality_id !== "" &&
    row.prod.trim() !== "" &&
    Number.isFinite(prod) &&
    prod > 0
  );
}

/** A trailing auto-added row (quality carried forward, so only the
 * user-keyed fields count) is treated as blank and ignored on save. */
function isRowBlank(row: WeavingProdGridRow): boolean {
  return (
    row.eb_id === "" &&
    row.machine_id === "" &&
    row.prod.trim() === "" &&
    row.wk_hrs.trim() === ""
  );
}

const headCellSx = { ...cellSx, fontWeight: 600, backgroundColor: "action.hover" } as const;

/**
 * Create / edit dialog for Weaving Production entries — one spreadsheet-style
 * grid for both modes. Production Date + Spell are entered once at the top;
 * below is an Excel-like bordered grid of worker/loom/quality rows saved
 * ROW BY ROW (each row POSTs on first save, PUTs thereafter).
 *
 * CREATE: once the last row is complete a fresh row is auto-added with the
 * quality carried forward (worker/looms/prod blank; type and rate display
 * from the selected quality master row). A saved, unedited row shows a green
 * "Saved" chip; any edit (or a header date/spell change) makes it pending
 * again. "Save All" loops the pending rows, skipping blanks and saved-clean
 * rows. "Upload Excel" fills the grid from the LP workbook's sheet for the
 * production date (see weavingUpload.ts); rows carrying their own shift keep it,
 * and saving an upload replaces everything already entered for that date.
 * EDIT: the record loads as a single grid row with its saved id. Rate,
 * value and payable preview from the wages quality master; the server
 * resolves the real rate at save time.
 */
export default function CreateWeavingProductionPage({
  open,
  onClose,
  onSaved,
  editId,
}: Props) {
  const { selectedCompany, selectedBranches } = useSidebarContext();
  const coId = selectedCompany?.co_id;
  const branchId = selectedBranches.length > 0 ? selectedBranches[0] : undefined;
  const isEdit = editId !== undefined;

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  /** Save All progress; null for a single-row save. */
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [employees, setEmployees] = useState<EmployeeOption[]>(EMPTY_EMPLOYEES);
  const [shifts, setShifts] = useState<Option[]>(EMPTY_OPTIONS);
  const [machines, setMachines] = useState<MachineOption[]>(EMPTY_MACHINES);
  const [qualities, setQualities] = useState<QualityOption[]>(EMPTY_QUALITIES);

  const [prodDate, setProdDate] = useState("");
  const [shift, setShift] = useState("");
  const [rows, setRows] = useState<WeavingProdGridRow[]>(() => [blankGridRow()]);

  /** Entries an upload would remove, while asking for confirmation. */
  const [replaceCount, setReplaceCount] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadNote, setUploadNote] = useState<{
    severity: "success" | "warning" | "error";
    text: string;
    issues: string[];
  } | null>(null);

  // Save All sits below a long grid — bring its result message into view.
  const noteRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (uploadNote) noteRef.current?.scrollIntoView?.({ block: "center" });
  }, [uploadNote]);

  const [snackbar, setSnackbar] = useState<{
    open: boolean;
    message: string;
    severity: "success" | "error";
  }>({ open: false, message: "", severity: "success" });

  const notifyError = useCallback(
    (message: string) => setSnackbar({ open: true, message, severity: "error" }),
    [],
  );

  // Dropdown options, refreshed whenever the dialog opens for a new branch.
  useEffect(() => {
    if (!open || coId == null) return;
    let cancelled = false;
    (async () => {
      const params = new URLSearchParams({ co_id: String(coId) });
      if (branchId != null) params.append("branch_id", String(branchId));
      const { data, error } = await fetchWithCookie<{ data: WeavingProdSetup }>(
        `${apiRoutesPortalMasters.WEAVING_PROD_SETUP}?${params}`,
        "GET",
      );
      if (cancelled) return;
      if (error || !data) {
        notifyError(error || "Failed to load dropdown options");
        return;
      }
      setEmployees(data.data?.employees ?? EMPTY_EMPLOYEES);
      setShifts(data.data?.shifts ?? EMPTY_OPTIONS);
      setMachines(data.data?.machines ?? EMPTY_MACHINES);
      setQualities(data.data?.qualities ?? EMPTY_QUALITIES);
    })();
    return () => {
      cancelled = true;
    };
  }, [open, coId, branchId, notifyError]);

  const loadRecord = useCallback(async () => {
    if (editId === undefined) return;
    setLoading(true);
    try {
      const { data, error } = await fetchWithCookie<{ data: WeavingProdRecord }>(
        `${apiRoutesPortalMasters.WEAVING_PROD_BY_ID}/${editId}`,
        "GET",
      );
      if (error || !data) throw new Error(error || "Failed to load weaving entry");
      const rec = data.data;
      setProdDate((rec.prod_date ?? "").slice(0, 10));
      setShift(rec.shift ?? "");
      setRows([
        {
          eb_id: rec.eb_id ?? "",
          machine_id: rec.machine_id ?? "",
          machine_id2: rec.machine_id2 ?? "",
          line_no: rec.line_no ?? "",
          quality_id: rec.quality_id ?? "",
          wk_hrs: rec.wk_hrs != null ? String(rec.wk_hrs) : "",
          prod: rec.prod_qty != null ? String(rec.prod_qty) : "",
          shift: "",
          uploaded: false,
          saved_id: rec.weaving_prod_id,
          dirty: false,
          remarks: rec.remarks ?? null,
        },
      ]);
    } catch (err: unknown) {
      notifyError(err instanceof Error ? err.message : "Error loading weaving entry");
    } finally {
      setLoading(false);
    }
  }, [editId, notifyError]);

  useEffect(() => {
    if (!open) return;
    if (editId !== undefined) {
      void loadRecord();
    } else {
      setProdDate(todayIso());
      setShift("");
      setRows([blankGridRow()]);
      setUploadNote(null);
    }
  }, [open, editId, loadRecord]);

  const employeeById = useMemo(() => {
    const m = new Map<number, EmployeeOption>();
    for (const o of employees) m.set(Number(o.value), o);
    return m;
  }, [employees]);

  const machineById = useMemo(() => {
    const m = new Map<number, MachineOption>();
    for (const o of machines) m.set(Number(o.value), o);
    return m;
  }, [machines]);

  const qualityById = useMemo(() => {
    const m = new Map<number, QualityOption>();
    for (const o of qualities) m.set(Number(o.value), o);
    return m;
  }, [qualities]);

  const setRowField = useCallback(
    <K extends keyof WeavingProdGridRow>(index: number, key: K, value: WeavingProdGridRow[K]) => {
      setRows((prev) => {
        const next = [...prev];
        // Any change makes the row pending again ("Saved" clears until re-saved).
        next[index] = { ...next[index], [key]: value, dirty: true };
        // Auto-add a fresh row (quality carried forward) once the
        // LAST row becomes complete (create only).
        if (!isEdit && index === next.length - 1 && isRowComplete(next[index])) {
          next.push(carryForwardRow(next[index]));
        }
        return next;
      });
    },
    [isEdit],
  );

  // Date/spell apply to every row — changing them makes saved rows pending again.
  const markSavedRowsDirty = useCallback(() => {
    setRows((prev) =>
      prev.some((r) => r.saved_id != null && !r.dirty)
        ? prev.map((r) => (r.saved_id != null ? { ...r, dirty: true } : r))
        : prev,
    );
  }, []);

  /** Uploaded rows belong to the sheet of one date, so a new date drops the unsaved ones. */
  const handleDateChange = (value: string) => {
    setProdDate(value);
    markSavedRowsDirty();
    setUploadNote(null);
    setRows((prev) => {
      const kept = prev.filter((r) => !r.uploaded || r.saved_id != null);
      if (kept.length === prev.length) return prev;
      return kept.length > 0 ? kept : [blankGridRow()];
    });
  };

  const handleUpload = async (file: File) => {
    setUploading(true);
    try {
      const { rows: loaded, issues, summary } = await readWeavingUpload(
        await file.arrayBuffer(),
        prodDate,
        { employees, shifts, machines, qualities },
      );
      // A corrected file replaces the previous upload; keyed and saved rows stay.
      setRows((prev) => [
        ...prev.filter((r) => r.saved_id != null || (!r.uploaded && !isRowBlank(r))),
        ...loaded,
      ]);
      setUploadNote({ severity: issues.length > 0 ? "warning" : "success", text: summary, issues });
    } catch (err: unknown) {
      setUploadNote({
        severity: "error",
        text: err instanceof Error ? err.message : "Could not read the Excel file",
        issues: [],
      });
    } finally {
      setUploading(false);
    }
  };

  const removeRow = useCallback((index: number) => {
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)));
  }, []);

  const nonBlankRows = useMemo(() => rows.filter((r) => !isRowBlank(r)), [rows]);
  const pendingRows = useMemo(() => nonBlankRows.filter((r) => !isRowSavedClean(r)), [nonBlankRows]);

  const showShift = rows.some((r) => r.shift !== "");
  const rowSaveable = (r: WeavingProdGridRow) =>
    prodDate.trim() !== "" && (r.shift || shift).trim() !== "" && isRowComplete(r);

  // Save All only sends pending rows (unsaved or edited); "Saved" rows are skipped.
  const canSaveAll =
    pendingRows.length > 0 && nonBlankRows.every((r) => rowSaveable(r));

  /** Request body of one grid row. */
  const rowBody = useCallback((r: WeavingProdGridRow) => ({
    branch_id: branchId ?? null,
    prod_date: prodDate,
    shift: r.shift || shift,
    eb_id: r.eb_id,
    machine_id: r.machine_id,
    machine_id2: r.machine_id2 === "" ? null : r.machine_id2,
    line_no: r.line_no.trim() || null,
    quality_id: r.quality_id,
    wk_hrs: r.wk_hrs.trim() === "" ? null : Number(r.wk_hrs),
    prod_qty: Number(r.prod),
    remarks: r.remarks,
  }), [branchId, prodDate, shift]);

  /** POST a new row or PUT an already-saved one; returns the row's server id. */
  const saveRowRequest = useCallback(async (
    r: WeavingProdGridRow,
  ): Promise<{ id: number | null; error: string | null }> => {
    const body = rowBody(r);
    if (r.saved_id != null) {
      const { error } = await fetchWithCookie(
        `${apiRoutesPortalMasters.WEAVING_PROD_EDIT}/${r.saved_id}`,
        "PUT",
        body,
      );
      return { id: r.saved_id, error: error ?? null };
    }
    const { data, error } = await fetchWithCookie<{ weaving_prod_id: number }>(
      apiRoutesPortalMasters.WEAVING_PROD_CREATE,
      "POST",
      body,
    );
    return { id: data?.weaving_prod_id ?? null, error: error ?? null };
  }, [rowBody]);

  const markRowSaved = useCallback((index: number, id: number | null) => {
    setRows((prev) =>
      prev.map((row, j) =>
        j === index ? { ...row, saved_id: id ?? row.saved_id, dirty: false } : row,
      ),
    );
  }, []);

  const handleSaveRow = useCallback(async (row: WeavingProdGridRow, index: number) => {
    setSaving(true);
    try {
      const { id, error } = await saveRowRequest(row);
      if (error) throw new Error(`Row ${index + 1}: ${error}`);
      markRowSaved(index, id);
      onSaved?.(`Row ${index + 1} saved`);
    } catch (err: unknown) {
      notifyError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }, [saveRowRequest, markRowSaved, notifyError, onSaved]);

  /**
   * Save an upload: the grid becomes the date's only entries. The server first
   * answers 409 with the number of entries it would remove; the save goes
   * through once that number has been confirmed.
   */
  const handleReplaceDate = async (confirmedExisting: number) => {
    setReplaceCount(null);
    setSaving(true);
    try {
      // Row indexes, so server row numbers and ids map back onto the grid.
      const sent = rows.flatMap((r, i) => (isRowBlank(r) ? [] : [i]));
      const { data, error, status, payload } = await fetchWithCookie<{
        removed: number;
        weaving_prod_ids: number[];
      }>(apiRoutesPortalMasters.WEAVING_PROD_REPLACE_DATE, "POST", {
        branch_id: branchId ?? null,
        prod_date: prodDate,
        confirmed_existing: confirmedExisting,
        rows: sent.map((i) => rowBody(rows[i])),
      });
      if (error || !data) {
        const detail = (payload as { detail?: ReplaceErrorDetail } | undefined)?.detail;
        if (status === 409 && detail?.existing !== undefined) {
          setReplaceCount(detail.existing);
          return;
        }
        const rowErrors = detail?.errors ?? [];
        setUploadNote({
          severity: "error",
          text: `Nothing was saved${rowErrors.length > 0 ? " — correct or remove these rows" : `: ${error ?? "no reply from the server"}`}`,
          issues: rowErrors.map((e) => `Row ${sent[e.row - 1] + 1}: ${e.error}`),
        });
        return;
      }
      const idByIndex = new Map(sent.map((i, n) => [i, data.weaving_prod_ids[n]]));
      setRows((prev) =>
        prev.map((row, i) =>
          idByIndex.has(i) ? { ...row, saved_id: idByIndex.get(i) ?? null, dirty: false } : row,
        ),
      );
      const text = `Saved successfully: ${sent.length} ${sent.length === 1 ? "row" : "rows"}.${
        data.removed > 0 ? ` ${data.removed} earlier entries for this date were removed.` : ""
      }`;
      setUploadNote({ severity: "success", text, issues: [] });
      onSaved?.(text);
    } catch (err: unknown) {
      notifyError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAll = async () => {
    if (rows.some((r) => r.uploaded && r.saved_id == null)) {
      await handleReplaceDate(0);
      return;
    }
    setSaving(true);
    try {
      const savedIds = new Map<number, number | null>();
      const failures: string[] = [];
      let done = 0;
      setProgress({ done, total: pendingRows.length });
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if (isRowBlank(r) || isRowSavedClean(r)) continue;
        const { id, error } = await saveRowRequest(r);
        // One refused row (e.g. already entered) must not hold back the rest.
        if (error) failures.push(`Row ${i + 1}: ${error}`);
        else savedIds.set(i, id);
        done += 1;
        setProgress({ done, total: pendingRows.length });
      }
      // Marked in one go — re-rendering per row crawls on a full upload.
      setRows((prev) =>
        prev.map((row, i) =>
          savedIds.has(i)
            ? { ...row, saved_id: savedIds.get(i) ?? row.saved_id, dirty: false }
            : row,
        ),
      );
      const savedCount = savedIds.size;
      if (savedCount > 0) {
        onSaved?.(savedCount === 1 ? "1 row saved" : `${savedCount} rows saved`);
      }
      if (failures.length > 0) {
        setUploadNote({
          severity: "error",
          text: `Saved: ${savedCount}. Not saved: ${failures.length}.`,
          issues: failures,
        });
      } else {
        setUploadNote({
          severity: "success",
          text: `Saved successfully: ${savedCount} ${savedCount === 1 ? "row" : "rows"}.`,
          issues: [],
        });
      }
    } catch (err: unknown) {
      notifyError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
      setProgress(null);
    }
  };

  const title = isEdit ? "Edit Weaving Production" : "Create Weaving Production";

  return (
    <>
      <Dialog
        open={open}
        onClose={saving ? undefined : onClose}
        {...fullScreenBesideSidebar}
      >
        <DialogTitle
          sx={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            pb: 1,
          }}
        >
          <Typography variant="subtitle1" component="span" sx={{ fontWeight: 600 }}>
            {title}
          </Typography>
          <IconButton onClick={onClose} size="small" aria-label="Close dialog">
            <X size={20} />
          </IconButton>
        </DialogTitle>

        <DialogContent dividers>
          {loading ? (
            <Box
              sx={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                minHeight: 200,
              }}
            >
              <CircularProgress />
            </Box>
          ) : (
            <Box sx={{ pt: 1, display: "flex", flexDirection: "column", gap: 2, ...entryGridCellColorsSx, ...compactTextSx }}>
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "1fr", sm: isEdit ? "repeat(2, 1fr)" : "1fr 1fr auto" },
                  gap: 2,
                }}
              >
                <TextField
                  type="date"
                  size="small"
                  label="Production Date"
                  value={prodDate}
                  onChange={(e) => handleDateChange(e.target.value)}
                  disabled={saving || uploading}
                  slotProps={{ inputLabel: { shrink: true } }}
                  required
                />
                <TextField
                  select
                  size="small"
                  label="Spell / Shift"
                  value={shift}
                  onChange={(e) => {
                    setShift(e.target.value);
                    markSavedRowsDirty();
                  }}
                >
                  {shifts.map((o) => (
                    <MenuItem key={o.value} value={o.value}>
                      {o.label}
                    </MenuItem>
                  ))}
                </TextField>
                {!isEdit && (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".xlsx,.xls"
                      hidden
                      aria-label="Weaving production Excel file"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        // Cleared so the same file can be chosen again after a correction.
                        e.target.value = "";
                        if (file) void handleUpload(file);
                      }}
                    />
                    <Tooltip title={prodDate ? `Reads sheet ${lpSheetName(prodDate)}` : "Enter the production date first"}>
                      <span>
                        <Button
                          variant="outlined"
                          startIcon={<UploadIcon size={18} />}
                          onClick={() => fileInputRef.current?.click()}
                          disabled={!prodDate || employees.length === 0 || uploading || saving}
                          sx={{ height: "100%", whiteSpace: "nowrap" }}
                        >
                          {uploading ? "Reading..." : "Upload Excel"}
                        </Button>
                      </span>
                    </Tooltip>
                  </>
                )}
              </Box>

              {uploadNote && (
                <Alert ref={noteRef} severity={uploadNote.severity} onClose={() => setUploadNote(null)}>
                  {uploadNote.text}
                  {uploadNote.issues.length > 0 && (
                    <Box component="ul" sx={{ m: 0, mt: 0.5, pl: 2.5, maxHeight: 160, overflowY: "auto" }}>
                      {uploadNote.issues.map((issue, n) => (
                        <li key={n}>{issue}</li>
                      ))}
                    </Box>
                  )}
                </Alert>
              )}

              <TableContainer sx={{ overflowX: "auto" }} onKeyDown={handleGridEnterKey}>
                <Table
                  size="small"
                  sx={{
                    minWidth: 1250,
                    border: "1px solid",
                    borderColor: "divider",
                    borderCollapse: "collapse",
                  }}
                >
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ ...headCellSx, width: 36 }}>#</TableCell>
                      {showShift && <TableCell sx={{ ...headCellSx, width: 60 }}>Shift</TableCell>}
                      <TableCell sx={{ ...headCellSx, minWidth: 180 }}>EB No.</TableCell>
                      <TableCell sx={{ ...headCellSx, minWidth: 100 }}>MC-1</TableCell>
                      <TableCell sx={{ ...headCellSx, minWidth: 100 }}>MC-2</TableCell>
                      <TableCell sx={{ ...headCellSx, minWidth: 70 }}>Line</TableCell>
                      <TableCell sx={{ ...headCellSx, minWidth: 220 }}>Q-Code / Quality</TableCell>
                      <TableCell sx={{ ...headCellSx, minWidth: 60 }}>Type</TableCell>
                      <TableCell align="right" sx={{ ...headCellSx, minWidth: 80 }}>
                        Wk Hrs
                      </TableCell>
                      <TableCell align="right" sx={{ ...headCellSx, minWidth: 90 }}>
                        Prod
                      </TableCell>
                      <TableCell align="right" sx={{ ...headCellSx, minWidth: 100 }}>
                        Rate
                      </TableCell>
                      <TableCell align="right" sx={{ ...headCellSx, minWidth: 80 }}>
                        Value
                      </TableCell>
                      <TableCell align="right" sx={{ ...headCellSx, minWidth: 80 }}>
                        Payable
                      </TableCell>
                      <TableCell align="center" sx={{ ...headCellSx, width: 110 }}>
                        Save
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.map((r, i) => (
                      <WeavingProdEntryRow
                        key={`weave-row-${i}`}
                        row={r}
                        index={i}
                        employees={employees}
                        machines={machines}
                        qualities={qualities}
                        employeeById={employeeById}
                        machineById={machineById}
                        qualityById={qualityById}
                        shownShift={showShift ? r.shift || shift : null}
                        canSave={rowSaveable(r) && !saving}
                        canRemove={rows.length > 1 && r.saved_id == null}
                        onField={setRowField}
                        onSave={handleSaveRow}
                        onRemove={removeRow}
                      />
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>

              <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1 }}>
                <Button onClick={onClose}>Close</Button>
                <Button
                  variant="contained"
                  startIcon={<SaveIcon size={18} />}
                  onClick={handleSaveAll}
                  disabled={!canSaveAll || saving}
                >
                  {saving ? "Saving..." : "Save All"}
                </Button>
              </Box>
            </Box>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={replaceCount !== null} onClose={() => setReplaceCount(null)}>
        <DialogTitle>Replace existing entries?</DialogTitle>
        <DialogContent>
          <Typography>
            {prodDate.split("-").reverse().join("/")} already has {replaceCount} weaving production
            entries (all shifts). They will be removed and replaced by the {nonBlankRows.length} rows
            in this grid.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setReplaceCount(null)}>Cancel</Button>
          <Button variant="contained" color="error" onClick={() => void handleReplaceDate(replaceCount ?? 0)}>
            Remove and save
          </Button>
        </DialogActions>
      </Dialog>

      {/* Also blocks edits: Save All marks rows by position, so they must not move meanwhile. */}
      <Backdrop
        open={saving || uploading}
        sx={{ zIndex: (t) => t.zIndex.modal + 1, color: "common.white", flexDirection: "column", gap: 2 }}
      >
        <CircularProgress color="inherit" />
        <Typography role="status">
          {uploading
            ? "Reading Excel..."
            : progress
              ? `Saving ${progress.done} of ${progress.total} rows...`
              : "Saving..."}
        </Typography>
      </Backdrop>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
      >
        <Alert
          severity={snackbar.severity}
          onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
          sx={{ width: "100%" }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </>
  );
}
