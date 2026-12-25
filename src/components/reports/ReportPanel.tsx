"use client";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Autocomplete,
  Box,
  Button,
  FormControl,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  TextField,
  Typography,
} from "@mui/material";
import { GridColDef, GridValidRowModel } from "@mui/x-data-grid";
import { usePathname } from "next/navigation";
import { useSidebarContext } from "@/components/dashboard/sidebarContext";
import { resolveReportMenuId } from "@/utils/reportMenuService";
import ReportGrid from "./ReportGrid";
import { exportRowsToExcel } from "./exportExcel";
import { exportRowsToPdf } from "./exportPdf";
import type { BranchOption } from "./types";
import type { ReportColumnGroup } from "./columnGroups";
import type { ReportSheetOptions } from "./exportExcel";

/** The filter values handed to the fetcher when the user submits (branch is
 * always set — the fetcher only runs once a branch is selected). */
export interface ReportFilters {
  branchId: number;
  dateFrom: string;
  dateTo: string;
  extra: string;
  /** Values of the panel's further `filters`, by name ("" or missing = all). */
  filters: Record<string, string>;
}

interface ExtraSelect {
  label: string;
  /** Omit for a free-text box instead of a dropdown (e.g. Item Code). */
  options?: { value: string; label: string }[];
}

/** A further filter beside `extra`, identified by name. */
interface NamedFilter extends ExtraSelect {
  name: string;
}

interface ReportPanelProps<TRow extends GridValidRowModel> {
  title: string;
  branches: BranchOption[];
  initialBranchId: number | null;
  /** "range" = From+To, "single" = one date (bound to dateTo), "none" = no date. */
  dates?: "range" | "single" | "none";
  initialDateFrom?: string;
  initialDateTo?: string;
  fromLabel?: string;
  toLabel?: string;
  singleLabel?: string;
  /** Optional single-select filter (e.g. Receipts/Issues/All). */
  extra?: ExtraSelect;
  initialExtra?: string;
  /** Further filters (dropdowns, or text boxes when they have no options). */
  filters?: NamedFilter[];
  /** Fetches the rows for the submitted filters. */
  fetcher: (filters: ReportFilters) => Promise<TRow[]>;
  columns: GridColDef<TRow>[];
  getRowId: (row: TRow) => string | number;
  sortField?: string;
  sortDir?: "asc" | "desc";
  exportName: string;
  /** Optional row drill-down (see ReportGrid); not fired for total rows. */
  onRowDoubleClick?: (row: TRow) => void;
  /** Show all rows in one scrolling table instead of pages (see ReportGrid). */
  scroll?: boolean;
  /** Replaces the generic grid PDF on "Export to PDF" (e.g. pay slips drawn in their legacy layout). */
  onExportPdf?: () => Promise<void>;
  /** Headings merged above adjacent columns, in the grid and both exports. */
  columnGroups?: ReportColumnGroup[];
  /** Print options of the Excel export (e.g. rows stretched to fill the page). */
  excelOptions?: ReportSheetOptions;
  /** Called with the branch and the (To) date whenever either changes, before Submit. */
  onDateChange?: (branchId: number | null, dateTo: string) => void;
  /** Each change of this number runs the report again with the current filters, as Submit does. */
  runSignal?: number;
}

/**
 * Filter toolbar (branch + date(s) + optional select + Submit + Export) over a
 * data grid. The report only (re)loads when Submit is clicked — plus one
 * automatic load once a branch is available — so changing filters doesn't fire
 * a request on every keystroke. Export builds an .xlsx from the loaded rows.
 */
export default function ReportPanel<TRow extends GridValidRowModel>({
  title,
  branches,
  initialBranchId,
  dates = "range",
  initialDateFrom = "",
  initialDateTo = "",
  fromLabel = "From Date",
  toLabel = "To Date",
  singleLabel = "Date",
  extra,
  initialExtra = "",
  filters,
  fetcher,
  columns,
  getRowId,
  sortField,
  sortDir,
  exportName,
  onRowDoubleClick,
  scroll,
  onExportPdf,
  onDateChange,
  runSignal,
  columnGroups,
  excelOptions,
}: ReportPanelProps<TRow>) {
  // Draft filters — bound to the inputs.
  // The branch is adopted after mount rather than seeded into useState:
  // initialBranchId comes from SidebarContext, whose selectedBranches is read
  // from localStorage in a lazy initializer (empty on the server, set on the
  // client), so seeding it here made the Autocomplete hydrate with a value
  // the server HTML did not have.
  const [branchId, setBranchId] = useState<number | null>(null);
  useEffect(() => {
    if (initialBranchId != null) setBranchId((b) => b ?? initialBranchId);
  }, [initialBranchId]);
  const [dateFrom, setDateFrom] = useState<string>(initialDateFrom);
  const [dateTo, setDateTo] = useState<string>(initialDateTo);
  const [extraValue, setExtraValue] = useState<string>(initialExtra);
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});

  useEffect(() => {
    onDateChange?.(branchId, dateTo);
  }, [branchId, dateTo, onDateChange]);

  const pathname = usePathname();
  const { selectedCompany } = useSidebarContext();

  const [rows, setRows] = useState<TRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runFetch = useCallback(async () => {
    if (branchId == null) return;
    setLoading(true);
    setError(null);
    try {
      setRows(await fetcher({ branchId, dateFrom, dateTo, extra: extraValue, filters: filterValues }));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load report");
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [branchId, dateFrom, dateTo, extraValue, filterValues, fetcher]);

  // One automatic load once a branch is available; afterwards only on Submit.
  const didInit = useRef(false);
  useEffect(() => {
    if (!didInit.current && branchId != null) {
      didInit.current = true;
      void runFetch();
    }
  }, [branchId, runFetch]);

  // Run again when the parent asks (e.g. after its "Save figures"); the first value is not a request.
  const lastSignal = useRef(runSignal);
  useEffect(() => {
    if (runSignal === lastSignal.current) return;
    lastSignal.current = runSignal;
    void runFetch();
  }, [runSignal, runFetch]);

  const branch = branches.find((b) => b.branch_id === branchId) ?? null;

  // Company / branch / report / period block written above the column headers
  // in the exported sheet.
  const handleExport = useCallback(async (format: "xlsx" | "pdf") => {
    const period =
      dates === "range"
        ? [dateFrom, dateTo].filter(Boolean).join(" To ")
        : dates === "single"
          ? dateTo
          : "";
    // Selected dropdown filter (e.g. "Work Type: Duty") goes on the period line.
    const extraLabel = extra?.options?.find((o) => o.value === extraValue)?.label;
    const filterTexts = (filters ?? []).map((flt) => {
      const value = filterValues[flt.name]?.trim();
      return value && `${flt.label}: ${flt.options?.find((o) => o.value === value)?.label ?? value}`;
    });
    const reportFor = [period, extraLabel && `${extra?.label}: ${extraLabel}`, ...filterTexts]
      .filter(Boolean)
      .join(", ");
    const header = {
      companyName: selectedCompany?.co_name,
      branchName: branch?.branch_name,
      reportName: title,
      reportNo: await resolveReportMenuId(pathname),
      reportFor,
    };
    if (format === "pdf" && onExportPdf) {
      await onExportPdf();
    } else if (format === "pdf") {
      await exportRowsToPdf(columns, rows, exportName, header, columnGroups);
    } else {
      await exportRowsToExcel(columns, rows, exportName, header, columnGroups, excelOptions);
    }
  }, [
    dates,
    dateFrom,
    dateTo,
    extra,
    extraValue,
    filters,
    filterValues,
    columns,
    rows,
    exportName,
    selectedCompany?.co_name,
    branch?.branch_name,
    title,
    pathname,
    onExportPdf,
    columnGroups,
    excelOptions,
  ]);

  return (
    <Box sx={{ p: 3 }}>
      <Typography
        variant="h5"
        sx={{ color: "#0C3C60", fontWeight: "bold", mb: 2 }}
      >
        {title}
      </Typography>

      <Paper elevation={1} sx={{ mb: 2, p: 2 }}>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            gap: 2,
            flexWrap: "wrap",
          }}
        >
          <Autocomplete
            options={branches}
            getOptionLabel={(option) => option.branch_name}
            isOptionEqualToValue={(option, value) =>
              option.branch_id === value.branch_id
            }
            value={branch}
            onChange={(_, newValue) => setBranchId(newValue?.branch_id ?? null)}
            renderInput={(params) => (
              <TextField {...params} label="Branch" size="small" />
            )}
            sx={{ minWidth: 240 }}
          />

          {dates === "range" && (
            <>
              <TextField
                type="date"
                label={fromLabel}
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                size="small"
                slotProps={{ inputLabel: { shrink: true } }}
                sx={{ width: 170 }}
              />
              <TextField
                type="date"
                label={toLabel}
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                size="small"
                slotProps={{ inputLabel: { shrink: true } }}
                sx={{ width: 170 }}
              />
            </>
          )}

          {dates === "single" && (
            <TextField
              type="date"
              label={singleLabel}
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              size="small"
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ width: 180 }}
            />
          )}

          {extra && !extra.options && (
            <TextField
              label={extra.label}
              value={extraValue}
              onChange={(e) => setExtraValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") void runFetch();
              }}
              size="small"
              sx={{ width: 170 }}
            />
          )}

          {extra?.options && (
            <FormControl size="small" sx={{ minWidth: 150 }}>
              <InputLabel id="report-extra-label">{extra.label}</InputLabel>
              <Select
                labelId="report-extra-label"
                label={extra.label}
                value={extraValue}
                onChange={(e) => setExtraValue(e.target.value)}
              >
                {extra.options.map((o) => (
                  <MenuItem key={o.value} value={o.value}>
                    {o.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          )}

          {filters?.map((flt) => (
            <TextField
              key={flt.name}
              select={Boolean(flt.options)}
              label={flt.label}
              value={filterValues[flt.name] ?? ""}
              onChange={(e) => setFilterValues((v) => ({ ...v, [flt.name]: e.target.value }))}
              onKeyDown={(e) => {
                if (!flt.options && e.key === "Enter") void runFetch();
              }}
              size="small"
              sx={{ width: 170 }}
            >
              {flt.options?.map((o) => (
                <MenuItem key={o.value} value={o.value}>
                  {o.label}
                </MenuItem>
              ))}
            </TextField>
          ))}

          <Button
            variant="contained"
            disabled={branchId == null || loading}
            onClick={() => {
              void runFetch();
            }}
            sx={{
              backgroundColor: "#0C3C60",
              "&:hover": { backgroundColor: "#092d47" },
              textTransform: "none",
            }}
          >
            Submit
          </Button>

          <Button
            variant="outlined"
            disabled={rows.length === 0}
            onClick={() => {
              void handleExport("xlsx");
            }}
            sx={{ textTransform: "none" }}
          >
            Export to Excel
          </Button>

          <Button
            variant="outlined"
            disabled={rows.length === 0}
            onClick={() => {
              void handleExport("pdf");
            }}
            sx={{ textTransform: "none" }}
          >
            Export to PDF
          </Button>
        </Box>
      </Paper>

      <ReportGrid
        rows={rows}
        columns={columns}
        getRowId={getRowId}
        loading={loading}
        error={error}
        branchId={branchId}
        sortField={sortField}
        sortDir={sortDir}
        onRowDoubleClick={onRowDoubleClick}
        scroll={scroll}
        columnGroups={columnGroups}
      />
    </Box>
  );
}
