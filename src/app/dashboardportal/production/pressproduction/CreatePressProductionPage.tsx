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
import { fixed } from "../beamproduction/beamingCalc";
import { pressRates } from "./pressCalc";
import type { Option, PressDoc, PressDocKey, PressGridRow, PressProdSetup, QualityOption } from "./types";

const EMPTY_SETUP: PressProdSetup = { periods: [], machines: [], shifts: [], qualities: [] };
const DEPARTMENT = "FINISHING";

interface Props {
  onClose: () => void;
  onSaved: (message: string) => void;
  /** Document to open; undefined = new entry. */
  editDoc?: PressDocKey;
}

const blankRow = (): PressGridRow => ({
  machine: null,
  quality: null,
  wk_hrs: "",
  div_hrs: "",
  lost_hrs: "",
  prod_qty: "",
});
const isBlank = (r: PressGridRow) =>
  !r.machine && !r.quality && [r.wk_hrs, r.div_hrs, r.lost_hrs, r.prod_qty].every((v) => v.trim() === "");
const pairKey = (machine?: string, quality?: string) => `${machine}|${quality}`;

/** Save payload — mirrors the backend checks. */
const saveSchema = z.object({
  branch_id: z.number({ message: "Select a branch in the sidebar" }),
  prod_date: z.string().min(1, "Select a period"),
  shift: z.string().min(1, "Select a shift"),
  lines: z
    .array(
      z
        .object({
          machine_id: z.number({ message: "Select a machine" }),
          quality_id: z.number({ message: "Select a quality" }),
          wk_hrs: z.coerce.number({ message: "Prod_HR must be a number" }).positive("Enter Prod_HR"),
          div_hrs: z.coerce.number({ message: "Div HR must be a number" }).positive("Enter Div HR"),
          lost_hrs: z.coerce.number({ message: "LHR must be a number" }).min(0, "LHR can't be negative"),
          prod_qty: z.coerce.number({ message: "Prod_KG must be a number" }).positive("Enter Prod_KG"),
        })
        .refine((v) => v.lost_hrs < v.div_hrs, { message: "LHR must be less than Div HR" }),
    )
    .min(1, "Enter at least one line"),
  line_ids: z.array(z.number()),
});

const cellSx = { border: "1px solid", borderColor: "divider", py: 0.25, px: 0.5 } as const;
const headCellSx = { ...cellSx, fontWeight: 600, backgroundColor: "action.hover" } as const;
const pickFieldSx = { "& .MuiInputBase-root": { backgroundColor: pickCellBg } };

/** Small fields and text, so every column fits the page without scrolling. */
const compactFieldsSx = {
  "& .MuiOutlinedInput-root": { height: 28, fontSize: "0.75rem" },
  "& .MuiOutlinedInput-root .MuiOutlinedInput-input": { py: 0, px: 1 },
  "& .MuiInputLabel-outlined": { fontSize: "0.75rem" },
  "& .MuiInputLabel-outlined:not(.MuiInputLabel-shrink)": { transform: "translate(10px, 6px) scale(1)" },
} as const;

/** The grid's columns in legacy order; widths share out the page width. */
const COLUMNS: { label: string; width: string; numeric?: boolean }[] = [
  { label: "SlNo", width: "3.5%" },
  { label: "Mch1", width: "8%" },
  { label: "Q. Code", width: "6%" },
  { label: "Q. Name", width: "17%" },
  { label: "Prod_HR", width: "6%", numeric: true },
  { label: "Div HR", width: "6%", numeric: true },
  { label: "LHR", width: "5%", numeric: true },
  { label: "Prod_KG", width: "7%", numeric: true },
  { label: "Rate", width: "6.5%", numeric: true },
  { label: "Amt", width: "6%", numeric: true },
  { label: "Rate1", width: "6.5%", numeric: true },
  { label: "Rate2", width: "6.5%", numeric: true },
  { label: "Rate3", width: "6.5%", numeric: true },
  { label: "Rate4", width: "6.5%", numeric: true },
  { label: "", width: "3%" },
];

const KEYED = [
  ["wk_hrs", "Prod_HR"],
  ["div_hrs", "Div HR"],
  ["lost_hrs", "LHR"],
  ["prod_qty", "Prod_KG"],
] as const;

/** In-cell picker without clear icon (the row has its own delete) to save width. */
const cellPickerSx = {
  "& .MuiAutocomplete-clearIndicator": { display: "none" },
  "& .MuiAutocomplete-inputRoot": { paddingRight: "18px !important" },
  "& .MuiAutocomplete-popupIndicator": { padding: 0 },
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
 * Press Production entry, laid out like the legacy "Prod - Press" screen.
 *
 * One document per period + shift, one line per machine + quality, saved as a
 * whole. Picking a period + shift that was already entered opens that document.
 * Mounted only while open, so every opening starts from a clean state.
 */
export default function CreatePressProductionPage({ onClose, onSaved, editDoc }: Props) {
  const { selectedCompany, selectedBranches } = useSidebarContext();
  const coId = selectedCompany?.co_id;
  const branchId = selectedBranches.length > 0 ? selectedBranches[0] : undefined;
  const branchName = selectedCompany?.branches.find((b) => b.branch_id === branchId)?.branch_name ?? "";

  const [setup, setSetup] = useState<PressProdSetup>(EMPTY_SETUP);
  const [prodDate, setProdDate] = useState(editDoc?.prod_date ?? "");
  const [shift, setShift] = useState(editDoc?.shift ?? "");
  const [rows, setRows] = useState<PressGridRow[]>(() => [blankRow()]);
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
      const { data, error } = await fetchWithCookie<{ data: PressProdSetup }>(
        `${apiRoutesPortalMasters.PRESS_PROD_SETUP}?${params}`,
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
    setRows([blankRow()]);
    setLineIds([]);
  }, []);

  const docParams = useMemo(
    () =>
      branchId != null && prodDate && shift
        ? new URLSearchParams({
            branch_id: String(branchId),
            prod_date: prodDate,
            shift,
          }).toString()
        : null,
    [branchId, prodDate, shift],
  );

  // Period + shift picked: open that document, if it was entered before.
  useEffect(() => {
    if (docParams === null) return;
    let cancelled = false;
    setLoading(true);
    (async () => {
      const { data, error } = await fetchWithCookie<{ data: PressDoc }>(
        `${apiRoutesPortalMasters.PRESS_PROD_DOC}?${docParams}`,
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
      setLineIds(doc.lines.map((l) => l.press_prod_id));
      setRows([
        ...doc.lines.map((l) => ({
          machine: { value: String(l.machine_id), label: l.machine_name ?? "" },
          quality: {
            value: String(l.quality_id),
            label: `${l.quality_code ?? ""} - ${l.quality_desc ?? ""}`,
            quality_code: l.quality_code,
            quality_desc: l.quality_desc,
            quality_rate: l.rate,
          },
          wk_hrs: String(l.wk_hrs ?? ""),
          div_hrs: String(l.div_hrs ?? ""),
          lost_hrs: String(l.lost_hrs ?? ""),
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

  const setRow = (index: number, change: Partial<PressGridRow>) => {
    setRows((prev) => {
      const next = prev.map((r, i) => (i === index ? { ...r, ...change } : r));
      if (!isBlank(next[next.length - 1])) next.push(blankRow());
      return next;
    });
  };

  const removeRow = (index: number) => {
    setRows((prev) => prev.filter((_, i) => i !== index));
  };

  const setKeyed = (index: number, field: (typeof KEYED)[number][0], value: string) => {
    const change: Partial<PressGridRow> = { [field]: value };
    // Four pressmen per machine: Div HR follows Prod_HR until it is keyed over.
    if (field === "wk_hrs") change.div_hrs = value.trim() === "" ? "" : String(Number(value) * 4);
    setRow(index, change);
  };

  const handleSave = async () => {
    const lines = rows.filter((r) => !isBlank(r));
    const parsed = saveSchema.safeParse({
      branch_id: branchId,
      prod_date: prodDate,
      shift,
      lines: lines.map((r) => ({
        machine_id: r.machine ? Number(r.machine.value) : undefined,
        quality_id: r.quality ? Number(r.quality.value) : undefined,
        wk_hrs: r.wk_hrs,
        div_hrs: r.div_hrs,
        lost_hrs: r.lost_hrs || 0,
        prod_qty: r.prod_qty,
      })),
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
      apiRoutesPortalMasters.PRESS_PROD_DOC_SAVE,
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
      // Ready for the next shift of the same period.
      clearEntry();
      setShift("");
    }
  };

  const handleDelete = async () => {
    if (docParams === null || !window.confirm("Delete the whole entry of this shift?")) return;
    setSaving(true);
    const { data, error } = await fetchWithCookie<{ message: string }>(
      `${apiRoutesPortalMasters.PRESS_PROD_DOC_DELETE}?${docParams}`,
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
    }
  };

  const usedPairs = new Set(rows.map((r) => pairKey(r.machine?.value, r.quality?.value)));
  const busy = loading || saving;

  return (
    <>
      <Dialog open onClose={onClose} {...fullScreenBesideSidebar}>
        <DialogTitle sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", pb: 1 }}>
          <Typography variant="h6" component="span">
            Prod - Press{isSaved ? " (Edit)" : ""}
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
            <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 170px 120px 110px" }, gap: 1.25, "& > :nth-child(4n+1)": { maxWidth: 360 } }}>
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

            <TableContainer sx={{ overflowX: "auto" }}>
              <Table
                size="small"
                sx={{
                  minWidth: 900,
                  tableLayout: "fixed",
                  border: "1px solid",
                  borderColor: "divider",
                  borderCollapse: "collapse",
                  "& .MuiTableCell-root, & .MuiInputBase-input": { fontSize: "0.75rem" },
                  // No spinner arrows: they cover the digits in these narrow cells.
                  "& input[type='number']": { MozAppearance: "textfield" },
                  "& input[type='number']::-webkit-inner-spin-button": { WebkitAppearance: "none", m: 0 },
                }}
              >
                <TableHead>
                  <TableRow>
                    {COLUMNS.map((col, c) => (
                      <TableCell
                        key={col.label || `col-${c}`}
                        align={col.numeric ? "right" : "left"}
                        sx={{ ...headCellSx, width: col.width }}
                      >
                        {col.label}
                      </TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {rows.map((r, i) => {
                    const rate = r.quality?.quality_rate ?? null;
                    const calc =
                      rate == null
                        ? null
                        : pressRates(Number(r.wk_hrs), Number(r.div_hrs), Number(r.lost_hrs), Number(r.prod_qty), rate);
                    return (
                      <TableRow key={`press-row-${i}`}>
                        <TableCell sx={cellSx}>{i + 1}</TableCell>
                        <TableCell sx={cellSx}>
                          <Autocomplete<Option>
                            autoHighlight
                            options={setup.machines}
                            value={r.machine}
                            onChange={(_, v) => setRow(i, { machine: v })}
                            isOptionEqualToValue={(o, v) => o.value === v.value}
                            size="small"
                            sx={cellPickerSx}
                            slotProps={{ popper: { style: { width: 140 }, placement: "bottom-start" } }}
                            renderInput={(params) => (
                              <TextField
                                {...params}
                                variant="standard"
                                inputProps={{ ...params.inputProps, "aria-label": `Line ${i + 1} machine` }}
                                InputProps={{ ...params.InputProps, disableUnderline: true }}
                              />
                            )}
                          />
                        </TableCell>
                        <TableCell sx={cellSx}>
                          <Autocomplete<QualityOption>
                            autoHighlight
                            options={setup.qualities}
                            value={r.quality}
                            onChange={(_, v) => setRow(i, { quality: v })}
                            getOptionDisabled={(o) =>
                              r.machine !== null &&
                              o.value !== r.quality?.value &&
                              usedPairs.has(pairKey(r.machine.value, o.value))
                            }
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
                            sx={cellPickerSx}
                            slotProps={{ popper: { style: { width: 300 }, placement: "bottom-start" } }}
                            renderInput={(params) => (
                              <TextField
                                {...params}
                                variant="standard"
                                inputProps={{ ...params.inputProps, "aria-label": `Line ${i + 1} quality` }}
                                InputProps={{ ...params.InputProps, disableUnderline: true }}
                              />
                            )}
                          />
                        </TableCell>
                        <TableCell sx={{ ...cellSx, backgroundColor: pickCellBg }}>
                          {r.quality?.quality_desc ?? ""}
                        </TableCell>
                        {KEYED.map(([field, label]) => (
                          <TableCell key={field} align="right" sx={cellSx}>
                            <TextField
                              fullWidth
                              type="number"
                              size="small"
                              variant="standard"
                              value={r[field]}
                              onChange={(e) => setKeyed(i, field, e.target.value)}
                              InputProps={{ disableUnderline: true }}
                              inputProps={{
                                step: "any",
                                min: 0,
                                "aria-label": `Line ${i + 1} ${label}`,
                                style: { textAlign: "right" },
                              }}
                            />
                          </TableCell>
                        ))}
                        <TableCell align="right" sx={cellSx}>{rate?.toFixed(6) ?? ""}</TableCell>
                        <TableCell align="right" sx={cellSx}>{calc ? fixed(calc.amount, 3) : ""}</TableCell>
                        {(["rate1", "rate2", "rate3", "rate4"] as const).map((k) => (
                          <TableCell key={k} align="right" sx={cellSx}>
                            {calc ? fixed(calc[k], 6) : ""}
                          </TableCell>
                        ))}
                        <TableCell align="center" sx={{ ...cellSx, px: 0 }}>
                          {!isBlank(r) && (
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => removeRow(i)}
                              aria-label={`Remove line ${i + 1}`}
                              sx={{ p: 0.25 }}
                            >
                              <DeleteIcon size={14} />
                            </IconButton>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>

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
