"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Dialog,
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
  Typography,
} from "@mui/material";
import { Save as SaveIcon, Trash2 as DeleteIcon, X } from "lucide-react";
import { z } from "zod";
import {
  entryGridCellColorsSx,
  fullScreenBesideSidebar,
  handleGridEnterKey,
  pickCellBg,
} from "@/components/ui/entryGrid";
import { fetchWithCookie } from "@/utils/apiClient2";
import { apiRoutesPortalMasters } from "@/utils/api";
import { useSidebarContext } from "@/components/dashboard/sidebarContext";
import { todayIso } from "@/components/reports/reportDates";
import { beamingTotals, fixed, lineValue } from "./beamingCalc";
import type {
  BeamingDoc,
  BeamingDocKey,
  BeamingGridRow,
  BeamingProdSetup,
  Option,
  QualityOption,
} from "./types";

const EMPTY_SETUP: BeamingProdSetup = { periods: [], machines: [], shifts: [], qualities: [] };
const DEPARTMENT = "BEAMING";

interface Props {
  onClose: () => void;
  onSaved: (message: string) => void;
  /** Document to open; undefined = new entry. */
  editDoc?: BeamingDocKey;
}

const blankRow = (): BeamingGridRow => ({ quality: null, prod_qty: "" });
const isBlank = (r: BeamingGridRow) => r.quality === null && r.prod_qty.trim() === "";

/** Save payload — mirrors the backend checks. */
const saveSchema = z
  .object({
    branch_id: z.number({ message: "Select a branch in the sidebar" }),
    prod_date: z.string().min(1, "Select a period"),
    shift: z.string().min(1, "Select a shift"),
    machine_id: z.number({ message: "Select a machine" }),
    wk_hrs: z.coerce.number({ message: "Mach. HR must be a number" }).positive("Enter Mach. HR"),
    lost_hrs: z.coerce.number({ message: "Lost HR must be a number" }).min(0, "Lost HR can't be negative"),
    lines: z
      .array(
        z.object({
          quality_id: z.number({ message: "Select a quality" }),
          prod_qty: z.coerce.number({ message: "Production must be a number" }).positive("Enter the production"),
        }),
      )
      .min(1, "Enter at least one quality line"),
    line_ids: z.array(z.number()),
  })
  .refine((v) => v.lost_hrs < v.wk_hrs, { message: "Lost HR must be less than Mach. HR" });

const cellSx = { border: "1px solid", borderColor: "divider", py: 0.5, px: 1 } as const;
const headCellSx = { ...cellSx, fontWeight: 600, backgroundColor: "action.hover" } as const;
const pickFieldSx = { "& .MuiInputBase-root": { backgroundColor: pickCellBg } };

/** Short fields, so the whole entry fits the window without scrolling. */
const compactFieldsSx = {
  "& .MuiOutlinedInput-root": { height: 32, fontSize: "0.8125rem" },
  "& .MuiOutlinedInput-root .MuiOutlinedInput-input": { py: 0, px: 1 },
  "& .MuiInputLabel-outlined": { fontSize: "0.8125rem" },
  "& .MuiInputLabel-outlined:not(.MuiInputLabel-shrink)": { transform: "translate(10px, 7px) scale(1)" },
} as const;

const ddmmyyyy = (iso: string) => iso.split("-").reverse().join("/");

/** Greyed-out field of the legacy screen: shown, never keyed. */
function ReadOnlyField({ label, value, numeric }: { label: string; value: string; numeric?: boolean }) {
  return (
    <TextField
      size="small"
      label={label}
      value={value}
      slotProps={{
        inputLabel: { shrink: true },
        input: { readOnly: true, sx: { backgroundColor: "action.hover" } },
        htmlInput: { tabIndex: -1, style: numeric ? { textAlign: "right" } : undefined },
      }}
    />
  );
}

/**
 * Beaming Production entry, laid out like the legacy "Prod - Beaming" screen.
 *
 * One document per period + shift + machine: the machine's hours and computed
 * rates on the left, the quality lines on the right, saved as a whole. Picking a
 * period + shift + machine that was already entered opens that document.
 * Mounted only while open, so every opening starts from a clean state.
 */
export default function CreateBeamProductionPage({ onClose, onSaved, editDoc }: Props) {
  const { selectedCompany, selectedBranches } = useSidebarContext();
  const coId = selectedCompany?.co_id;
  const branchId = selectedBranches.length > 0 ? selectedBranches[0] : undefined;
  const branchName = selectedCompany?.branches.find((b) => b.branch_id === branchId)?.branch_name ?? "";

  const [setup, setSetup] = useState<BeamingProdSetup>(EMPTY_SETUP);
  const [prodDate, setProdDate] = useState(editDoc?.prod_date ?? "");
  const [shift, setShift] = useState(editDoc?.shift ?? "");
  const [machineId, setMachineId] = useState<number | null>(editDoc?.machine_id ?? null);
  const [machHrs, setMachHrs] = useState("");
  const [lostHrs, setLostHrs] = useState("");
  const [rows, setRows] = useState<BeamingGridRow[]>(() => [blankRow()]);
  /** Ids of the opened document's lines; empty = this is a new document. */
  const [lineIds, setLineIds] = useState<number[]>([]);
  /** Bumped to read the document again (after a save, or on Cancel). */
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const isSaved = lineIds.length > 0;

  useEffect(() => {
    if (coId == null) return;
    let cancelled = false;
    (async () => {
      const params = new URLSearchParams({ co_id: String(coId) });
      if (branchId != null) params.append("branch_id", String(branchId));
      const { data, error } = await fetchWithCookie<{ data: BeamingProdSetup }>(
        `${apiRoutesPortalMasters.BEAMING_PROD_SETUP}?${params}`,
        "GET",
      );
      if (cancelled) return;
      if (error || !data) {
        setError(error || "Failed to load dropdown options");
        return;
      }
      setSetup(data.data);
      // New entry: default to the last completed fortnight (list is newest first).
      const today = todayIso();
      const last = data.data.periods.find((p) => p.value < today);
      if (last) setProdDate((prev) => prev || last.value);
    })();
    return () => {
      cancelled = true;
    };
  }, [coId, branchId]);

  const clearEntry = useCallback(() => {
    setMachHrs("");
    setLostHrs("");
    setRows([blankRow()]);
    setLineIds([]);
  }, []);

  const docParams = useMemo(
    () =>
      branchId != null && prodDate && shift && machineId != null
        ? new URLSearchParams({
            branch_id: String(branchId),
            prod_date: prodDate,
            shift,
            machine_id: String(machineId),
          }).toString()
        : null,
    [branchId, prodDate, shift, machineId],
  );

  // Period + shift + machine picked: open that document, if it was entered before.
  useEffect(() => {
    if (docParams === null) return;
    let cancelled = false;
    setLoading(true);
    (async () => {
      const { data, error } = await fetchWithCookie<{ data: BeamingDoc }>(
        `${apiRoutesPortalMasters.BEAMING_PROD_DOC}?${docParams}`,
        "GET",
      );
      if (cancelled) return;
      setLoading(false);
      if (error || !data) {
        setError(error || "Failed to load the entry");
        return;
      }
      const doc = data.data;
      if (doc.lines.length === 0) return;
      setMachHrs(String(doc.wk_hrs));
      setLostHrs(String(doc.lost_hrs));
      setLineIds(doc.lines.map((l) => l.beaming_prod_id));
      setRows([
        ...doc.lines.map((l) => ({
          quality: {
            value: String(l.quality_id),
            label: `${l.quality_code ?? ""} - ${l.quality_desc ?? ""}`,
            quality_code: l.quality_code,
            quality_desc: l.quality_desc,
            quality_rate: l.rate,
          },
          prod_qty: String(l.prod_qty),
        })),
        blankRow(),
      ]);
    })();
    return () => {
      cancelled = true;
    };
  }, [docParams, reload]);

  /** Leaving an opened document must not carry its figures over to the next one. */
  const leaveDoc = () => {
    if (isSaved) clearEntry();
  };

  const setRow = (index: number, change: Partial<BeamingGridRow>) => {
    setRows((prev) => {
      const next = prev.map((r, i) => (i === index ? { ...r, ...change } : r));
      if (!isBlank(next[next.length - 1])) next.push(blankRow());
      return next;
    });
  };

  const removeRow = (index: number) => {
    setRows((prev) => prev.filter((_, i) => i !== index));
  };

  const totals = useMemo(
    () =>
      beamingTotals(
        Number(machHrs) || 0,
        Number(lostHrs) || 0,
        rows.map((r) => ({ qty: Number(r.prod_qty) || 0, rate: r.quality?.quality_rate ?? 0 })),
      ),
    [machHrs, lostHrs, rows],
  );
  const d = totals.derived;

  const handleSave = async () => {
    const lines = rows.filter((r) => !isBlank(r));
    const parsed = saveSchema.safeParse({
      branch_id: branchId,
      prod_date: prodDate,
      shift,
      machine_id: machineId ?? undefined,
      wk_hrs: machHrs,
      lost_hrs: lostHrs || 0,
      lines: lines.map((r) => ({ quality_id: r.quality ? Number(r.quality.value) : undefined, prod_qty: r.prod_qty })),
      line_ids: lineIds,
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const line = issue.path[0] === "lines" && typeof issue.path[1] === "number" ? `Line ${issue.path[1] + 1}: ` : "";
      setError(line + issue.message);
      return;
    }
    setSaving(true);
    const { data, error } = await fetchWithCookie<{ message: string }>(
      apiRoutesPortalMasters.BEAMING_PROD_DOC_SAVE,
      "POST",
      parsed.data,
    );
    setSaving(false);
    if (error || !data) {
      setError(error || "Save failed");
      return;
    }
    onSaved(data.message);
    if (editDoc) {
      setReload((n) => n + 1);
    } else {
      // Ready for the next machine of the same period and shift.
      clearEntry();
      setMachineId(null);
    }
  };

  const handleDelete = async () => {
    if (docParams === null || !window.confirm("Delete this whole machine entry?")) return;
    setSaving(true);
    const { data, error } = await fetchWithCookie<{ message: string }>(
      `${apiRoutesPortalMasters.BEAMING_PROD_DOC_DELETE}?${docParams}`,
      "DELETE",
    );
    setSaving(false);
    if (error || !data) {
      setError(error || "Delete failed");
      return;
    }
    onSaved(data.message);
    onClose();
  };

  /** Throw away what was keyed: back to the saved figures, or to an empty entry. */
  const handleCancel = () => {
    if (isSaved) {
      setReload((n) => n + 1);
    } else {
      clearEntry();
      setMachineId(null);
    }
  };

  const usedQualities = new Set(rows.map((r) => r.quality?.value));
  const busy = loading || saving;

  return (
    <>
      <Dialog open onClose={onClose} {...fullScreenBesideSidebar}>
        <DialogTitle sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", pb: 1 }}>
          <Typography variant="h6" component="span">
            Prod - Beaming{isSaved ? " (Edit)" : ""}
          </Typography>
          <IconButton onClick={onClose} size="small" aria-label="Close dialog">
            <X size={20} />
          </IconButton>
        </DialogTitle>

        <DialogContent dividers>
          <Box
            sx={{ pt: 1, display: "flex", flexDirection: "column", gap: 1.5, ...entryGridCellColorsSx, ...compactFieldsSx }}
            onKeyDown={handleGridEnterKey}
          >
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "2fr 1fr 1fr 1fr" }, gap: 1.25 }}>
              <ReadOnlyField label="Company" value={selectedCompany?.co_name ?? ""} />
              <Autocomplete
                autoHighlight
                disableClearable
                options={setup.periods}
                value={setup.periods.find((p) => p.value === prodDate) ?? (null as unknown as Option)}
                onChange={(_, v) => {
                  leaveDoc();
                  setProdDate(v.value);
                }}
                getOptionKey={(o) => o.value}
                isOptionEqualToValue={(o, v) => o.value === v.value}
                size="small"
                sx={pickFieldSx}
                renderInput={(params) => <TextField {...params} label="Period" />}
              />
              <ReadOnlyField label="F/N E. Date" value={ddmmyyyy(prodDate)} />
              <TextField
                select
                size="small"
                label="W. Shift"
                value={setup.shifts.some((s) => s.value === shift) ? shift : ""}
                onChange={(e) => {
                  leaveDoc();
                  setShift(e.target.value);
                }}
              >
                {setup.shifts.map((o) => (
                  <MenuItem key={o.value} value={o.value}>
                    {o.label}
                  </MenuItem>
                ))}
              </TextField>
              <ReadOnlyField label="Location" value={branchName} />
              <ReadOnlyField label="Department" value={DEPARTMENT} />
            </Box>

            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "240px minmax(0, 1fr)" },
                gap: 2,
                alignItems: "start",
              }}
            >
              <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1.25 }}>
                <Autocomplete
                  autoHighlight
                  options={setup.machines}
                  value={setup.machines.find((m) => Number(m.value) === machineId) ?? null}
                  onChange={(_, v) => {
                    leaveDoc();
                    setMachineId(v ? Number(v.value) : null);
                  }}
                  isOptionEqualToValue={(o, v) => o.value === v.value}
                  size="small"
                  sx={{ ...pickFieldSx, gridColumn: "1 / -1" }}
                  renderInput={(params) => <TextField {...params} label="Machine" />}
                />
                <TextField
                  type="number"
                  size="small"
                  label="Mach. HR"
                  value={machHrs}
                  onChange={(e) => setMachHrs(e.target.value)}
                  slotProps={{ htmlInput: { step: "any", min: 0, style: { textAlign: "right" } } }}
                />
                <ReadOnlyField numeric label="Div. HR" value={fixed(totals.divHrs, 2)} />
                <TextField
                  type="number"
                  size="small"
                  label="Lost HR"
                  value={lostHrs}
                  onChange={(e) => setLostHrs(e.target.value)}
                  slotProps={{ htmlInput: { step: "any", min: 0, style: { textAlign: "right" } } }}
                />
                <ReadOnlyField numeric label="Prod." value={fixed(totals.prod, 2)} />
                <ReadOnlyField numeric label="Eff. HR" value={fixed(totals.effHrs, 2)} />
                <ReadOnlyField numeric label="Prod. Value" value={fixed(totals.prodValue, 2)} />
                <ReadOnlyField numeric label="L.HR Value" value={d ? fixed(d.lostValue, 2) : ""} />
                <ReadOnlyField numeric label="Total Value" value={d ? fixed(d.totalValue, 2) : ""} />
                <ReadOnlyField numeric label="KAV" value={d ? fixed(d.kav, 6) : ""} />
                <ReadOnlyField numeric label="Rate1" value={d ? fixed(d.rate1, 6) : ""} />
                <Box />
                <ReadOnlyField numeric label="Rate2" value={d ? fixed(d.rate2, 6) : ""} />
                <Box />
                <ReadOnlyField numeric label="Rate3" value={d ? fixed(d.rate3, 6) : ""} />
              </Box>

              <TableContainer sx={{ overflowX: "auto" }}>
                <Table
                  size="small"
                  sx={{
                    minWidth: 520,
                    border: "1px solid",
                    borderColor: "divider",
                    borderCollapse: "collapse",
                    "& .MuiInputBase-input": { fontSize: "0.875rem" },
                  }}
                >
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ ...headCellSx, width: 44 }}>SlNo</TableCell>
                      <TableCell sx={{ ...headCellSx, width: 105 }}>Q. Code</TableCell>
                      <TableCell sx={headCellSx}>Q. Name</TableCell>
                      <TableCell align="right" sx={{ ...headCellSx, width: 105 }}>Prod_KG</TableCell>
                      <TableCell align="right" sx={{ ...headCellSx, width: 80 }}>Rate</TableCell>
                      <TableCell align="right" sx={{ ...headCellSx, width: 75 }}>Amt</TableCell>
                      <TableCell sx={{ ...headCellSx, width: 46 }} />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.map((r, i) => {
                      const rate = r.quality?.quality_rate ?? null;
                      return (
                        <TableRow key={`beam-row-${i}`}>
                          <TableCell sx={cellSx}>{i + 1}</TableCell>
                          <TableCell sx={cellSx}>
                            <Autocomplete<QualityOption>
                              autoHighlight
                              options={setup.qualities}
                              value={r.quality}
                              onChange={(_, v) => setRow(i, { quality: v })}
                              getOptionDisabled={(o) => o.value !== r.quality?.value && usedQualities.has(o.value)}
                              // The cell shows the code alone; the list is searched by code or name.
                              getOptionLabel={(o) => o.quality_code ?? ""}
                              filterOptions={(options, { inputValue }) => {
                                const q = inputValue.trim().toLowerCase();
                                return options.filter((o) => o.label.toLowerCase().includes(q));
                              }}
                              renderOption={(props, o) => (
                                <li {...props} key={o.value}>
                                  {o.label}
                                </li>
                              )}
                              isOptionEqualToValue={(o, v) => o.value === v.value}
                              size="small"
                              // No clear icon (the row has its own delete): its space would cut off the code.
                              sx={{
                                "& .MuiAutocomplete-clearIndicator": { display: "none" },
                                "& .MuiInputBase-root": { paddingRight: "24px !important" },
                              }}
                              slotProps={{ popper: { style: { width: 320 }, placement: "bottom-start" } }}
                              renderInput={(params) => (
                                <TextField
                                  {...params}
                                  variant="standard"
                                  placeholder="Q-Code"
                                  InputProps={{ ...params.InputProps, disableUnderline: true }}
                                />
                              )}
                            />
                          </TableCell>
                          <TableCell sx={{ ...cellSx, backgroundColor: pickCellBg }}>
                            {r.quality?.quality_desc ?? ""}
                          </TableCell>
                          <TableCell align="right" sx={cellSx}>
                            <TextField
                              type="number"
                              size="small"
                              variant="standard"
                              value={r.prod_qty}
                              onChange={(e) => setRow(i, { prod_qty: e.target.value })}
                              InputProps={{ disableUnderline: true }}
                              inputProps={{
                                step: "any",
                                min: 0,
                                "aria-label": `Line ${i + 1} production`,
                                style: { textAlign: "right", fontWeight: 600 },
                              }}
                            />
                          </TableCell>
                          <TableCell align="right" sx={cellSx}>
                            {rate?.toFixed(6) ?? ""}
                          </TableCell>
                          <TableCell align="right" sx={cellSx}>
                            {rate != null && r.prod_qty.trim() !== ""
                              ? fixed(lineValue(Number(r.prod_qty) || 0, rate), 2)
                              : ""}
                          </TableCell>
                          <TableCell align="center" sx={cellSx}>
                            {!isBlank(r) && (
                              <IconButton
                                size="small"
                                color="error"
                                onClick={() => removeRow(i)}
                                aria-label={`Remove line ${i + 1}`}
                              >
                                <DeleteIcon size={16} />
                              </IconButton>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>

            <Box sx={{ display: "flex", gap: 1 }}>
              <Button variant="contained" startIcon={<SaveIcon size={18} />} onClick={handleSave} disabled={busy}>
                {saving ? "Saving..." : "Save"}
              </Button>
              <Button variant="outlined" onClick={handleCancel} disabled={busy}>
                Cancel
              </Button>
              {isSaved && (
                <Button color="error" onClick={handleDelete} disabled={busy}>
                  Delete
                </Button>
              )}
              <Button variant="outlined" onClick={onClose} sx={{ ml: "auto" }}>
                Close
              </Button>
            </Box>
          </Box>
        </DialogContent>
      </Dialog>

      <Snackbar
        open={error !== ""}
        autoHideDuration={5000}
        onClose={() => setError("")}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
      >
        <Alert severity="error" onClose={() => setError("")} sx={{ width: "100%" }}>
          {error}
        </Alert>
      </Snackbar>
    </>
  );
}
