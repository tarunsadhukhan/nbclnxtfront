"use client";
import React from "react";
import {
  Box,
  Alert,
  CircularProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import {
  DataGrid,
  GridColDef,
  GridValidRowModel,
} from "@mui/x-data-grid";
import {
  useColumnsSizedToContent,
  wrappingGridSx,
  autoRowHeight,
  estimatedRowHeight,
  showCellTooltip,
  WRAPPED_HEADER_HEIGHT,
} from "@/components/ui/gridAutoSize";
import {
  columnAlign,
  columnDecimals,
  reportHeaderBands,
  toColumnGroupingModel,
  type ReportColumnGroup,
} from "./columnGroups";

const NO_ROWS: never[] = [];

interface ReportGridProps<T extends GridValidRowModel> {
  rows: T[];
  columns: GridColDef<T>[];
  getRowId: (row: T) => string | number;
  loading: boolean;
  error: string | null;
  /** When provided and null, shows a "select a branch" prompt instead of the grid. */
  branchId?: number | null;
  height?: number;
  sortField?: string;
  sortDir?: "asc" | "desc";
  /** Marks summary rows to render bold. Defaults to detecting cells whose text
   * is "Total" / "Grand Total" / "Opening Balance" / "Closing". */
  isTotalRow?: (row: T) => boolean;
  /** Row drill-down. Never fired for total rows — they have no detail behind
   * them. When set, data rows get a pointer cursor to advertise it. */
  onRowDoubleClick?: (row: T) => void;
  /** Render every row in one scrolling table (sticky header) instead of the
   * paged DataGrid — the MIT DataGrid caps pages at 100 rows. Rows are shown
   * in the given order (no column sort). */
  scroll?: boolean;
  /** Headings merged above adjacent columns (a second header row). */
  columnGroups?: ReportColumnGroup[];
}

// An optional trailing ":" covers labels written like the legacy sheets ("TOTAL :", "Grand Total :").
const TOTAL_ROW_RE =
  /^(grand\s+total|sub\s*total|total|monthly\s*&\s*others\s+total|opening\s+balance|closing)\s*:?$/i;

/** Shared summary-row detection — also used by the Excel export so grid and
 * sheet highlight the same rows. */
export function isReportTotalRow(row: GridValidRowModel): boolean {
  return Object.values(row).some(
    (v) => typeof v === "string" && TOTAL_ROW_RE.test(v.trim()),
  );
}

/** Summary rows come in levels on grouped reports (IS01: a Total per cost
 * centre, per department, then the Grand Total). The level is read off the
 * leading column: filled = the outer group's total, blank = an inner subtotal.
 * Shared with the Excel export so sheet and grid shade the same way. */
export function reportTotalLevel(
  row: GridValidRowModel,
  leadField: string,
): "grand" | "group" | "sub" | null {
  if (!isReportTotalRow(row)) return null;
  const lead = row[leadField];
  if (typeof lead === "string" && /^grand\s+total\s*:?$/i.test(lead.trim())) {
    return "grand";
  }
  return lead ? "group" : "sub";
}

const TOTAL_ROW_CLASS = {
  grand: "report-total-row",
  group: "report-total-row report-group-total-row",
  sub: "report-subtotal-row",
} as const;

/**
 * Shared presentational grid shell for the jute report pages — loading overlay,
 * error alert, branch-null guard, and the standard DataGrid styling. Each report
 * component supplies its own rows/columns/getRowId.
 */
export default function ReportGrid<T extends GridValidRowModel>({
  rows,
  columns,
  getRowId,
  loading,
  error,
  branchId,
  height = 600,
  sortField,
  sortDir = "asc",
  isTotalRow = isReportTotalRow,
  onRowDoubleClick,
  scroll = false,
  columnGroups,
}: ReportGridProps<T>) {
  // Same content-width + hover-tooltip treatment the list grids get. While no branch
  // is selected the previous branch's rows may still be held, so don't size from them.
  const sizedColumns = useColumnsSizedToContent(columns, branchId === null ? NO_ROWS : rows);

  if (branchId === null) {
    return (
      <Box sx={{ p: 4, textAlign: "center" }}>
        <Typography color="text.secondary">
          Select a branch to view the report
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ position: "relative", width: "100%" }}>
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {loading && (
        <Box
          sx={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            bgcolor: "rgba(255,255,255,0.7)",
            zIndex: 10,
          }}
        >
          <CircularProgress />
        </Box>
      )}

      {scroll ? (
        <ScrollTable rows={rows} columns={columns} getRowId={getRowId} height={height} columnGroups={columnGroups} />
      ) : (
      <Box onMouseOver={showCellTooltip} sx={{ height, width: "100%" }}>
        <DataGrid
          rows={rows}
          columns={sizedColumns}
          getRowId={getRowId}
          getRowHeight={autoRowHeight}
          getEstimatedRowHeight={estimatedRowHeight}
          columnHeaderHeight={WRAPPED_HEADER_HEIGHT}
          columnGroupingModel={columnGroups?.length ? toColumnGroupingModel(columnGroups) : undefined}
          pageSizeOptions={[25, 50, 100]}
          initialState={{
            pagination: { paginationModel: { page: 0, pageSize: 50 } },
            ...(sortField
              ? { sorting: { sortModel: [{ field: sortField, sort: sortDir }] } }
              : {}),
          }}
          disableRowSelectionOnClick
          onRowDoubleClick={
            onRowDoubleClick
              ? (params) => {
                  if (!isTotalRow(params.row as T)) {
                    onRowDoubleClick(params.row as T);
                  }
                }
              : undefined
          }
          getRowClassName={(params) => {
            if (!isTotalRow(params.row)) return "";
            const level =
              reportTotalLevel(params.row, String(columns[0]?.field ?? "")) ??
              "grand";
            return TOTAL_ROW_CLASS[level];
          }}
          sx={{
            ...wrappingGridSx,
            border: "1px solid",
            borderColor: "divider",
            ...(onRowDoubleClick
              ? {
                  "& .MuiDataGrid-row:not(.report-total-row):not(.report-subtotal-row)":
                    {
                      cursor: "pointer",
                    },
                }
              : {}),
            "& .MuiDataGrid-columnHeader": {
              backgroundColor: "hsl(var(--table-header))",
              color: "white",
              fontWeight: "bold",
            },
            "& .MuiDataGrid-columnHeaderTitle": {
              ...wrappingGridSx["& .MuiDataGrid-columnHeaderTitle"],
              fontWeight: 700,
            },
            "& .MuiDataGrid-columnHeader:not(:last-of-type)": {
              borderRight: "1px solid rgba(255,255,255,0.4)",
            },
            "& .MuiDataGrid-cell": {
              borderRight: "1px solid",
              borderRightColor: "divider",
              whiteSpace: "normal",
              wordBreak: "break-word",
              display: "flex",
              alignItems: "center",
              py: 0.5,
            },
            "& .MuiDataGrid-cell:last-of-type": { borderRight: "none" },
            "& .MuiDataGrid-cell--textRight": { justifyContent: "flex-end" },
            "& .MuiDataGrid-cell--textCenter": { justifyContent: "center" },
            "& .report-total-row, & .report-total-row:hover, & .report-total-row.Mui-hovered":
              {
                backgroundColor: "hsl(var(--table-header))",
                color: "white",
              },
            "& .report-total-row .MuiDataGrid-cell": {
              fontWeight: 700,
              borderRightColor: "rgba(255,255,255,0.4)",
            },
            // Group total (e.g. IS01 department) — one shade off the Grand
            // Total so the two read as different levels.
            "& .report-group-total-row, & .report-group-total-row:hover, & .report-group-total-row.Mui-hovered":
              {
                backgroundColor: "#aac464",
                color: "white",
              },
            // Inner subtotal (e.g. IS01 cost centre) — lightest of the three.
            "& .report-subtotal-row, & .report-subtotal-row:hover, & .report-subtotal-row.Mui-hovered":
              {
                backgroundColor: "#e7eed3",
                color: "#29351d",
              },
            "& .report-subtotal-row .MuiDataGrid-cell": {
              fontWeight: 700,
              borderRightColor: "rgba(41,53,29,0.2)",
            },
          }}
        />
      </Box>
      )}
    </Box>
  );
}

/** Total-row shading per level — the same shades the DataGrid uses above. */
const SCROLL_TOTAL_SX = {
  grand: { bgcolor: "hsl(var(--table-header))", color: "white" },
  group: { bgcolor: "#aac464", color: "white" },
  sub: { bgcolor: "#e7eed3", color: "#29351d" },
} as const;

/** Height of the group heading row; the column headings below stick under it. */
const GROUP_ROW_HEIGHT = 34;

/** Unpaged sticky-header table used by `ReportGrid` when `scroll` is set. */
function ScrollTable<T extends GridValidRowModel>({
  rows,
  columns,
  getRowId,
  height,
  columnGroups,
}: {
  rows: T[];
  columns: GridColDef<T>[];
  getRowId: (row: T) => string | number;
  height: number;
  columnGroups?: ReportColumnGroup[];
}) {
  const leadField = String(columns[0]?.field ?? "");
  const cellSx = {
    borderRight: "1px solid",
    borderRightColor: "divider",
    py: 0.75,
    "&:last-of-type": { borderRight: "none" },
  };
  const headSx = {
    ...cellSx,
    backgroundColor: "hsl(var(--table-header))",
    color: "white",
    fontWeight: 700,
    borderRightColor: "rgba(255,255,255,0.4)",
  };
  const grouped = !!columnGroups?.length;
  const groupedFields = new Set((columnGroups ?? []).flatMap((g) => g.fields));
  return (
    <TableContainer
      sx={{ maxHeight: height, border: "1px solid", borderColor: "divider" }}
    >
      <Table stickyHeader size="small">
        <TableHead>
          {grouped ? (
            <>
              <TableRow>
                {reportHeaderBands(columns, columnGroups ?? []).map((b) => {
                  const c = columns[b.start];
                  return (
                    <TableCell
                      key={`band-${b.start}`}
                      colSpan={b.group ? b.span : undefined}
                      rowSpan={b.group ? undefined : 2}
                      align={b.group ? "center" : columnAlign(c as GridColDef)}
                      sx={{
                        ...headSx,
                        height: GROUP_ROW_HEIGHT,
                        borderBottom: b.group ? "1px solid rgba(255,255,255,0.4)" : undefined,
                        minWidth: b.group ? undefined : c.minWidth ?? c.width,
                      }}
                    >
                      {b.headerName}
                    </TableCell>
                  );
                })}
              </TableRow>
              <TableRow>
                {columns
                  .filter((c) => groupedFields.has(String(c.field)))
                  .map((c) => (
                    <TableCell
                      key={c.field}
                      align={columnAlign(c as GridColDef)}
                      sx={{ ...headSx, top: GROUP_ROW_HEIGHT, minWidth: c.minWidth ?? c.width }}
                    >
                      {c.headerName ?? c.field}
                    </TableCell>
                  ))}
              </TableRow>
            </>
          ) : (
            <TableRow>
              {columns.map((c) => (
                <TableCell
                  key={c.field}
                  align={columnAlign(c as GridColDef)}
                  sx={{ ...headSx, minWidth: c.minWidth ?? c.width }}
                >
                  {c.headerName ?? c.field}
                </TableCell>
              ))}
            </TableRow>
          )}
        </TableHead>
        <TableBody>
          {rows.length === 0 ? (
            <TableRow>
              <TableCell colSpan={columns.length} align="center">
                No rows
              </TableCell>
            </TableRow>
          ) : (
            rows.map((row) => {
              const level = reportTotalLevel(row, leadField);
              return (
                <TableRow
                  key={getRowId(row)}
                  hover={!level}
                  sx={level ? SCROLL_TOTAL_SX[level] : undefined}
                >
                  {columns.map((c) => {
                    const v = (row as Record<string, unknown>)[c.field];
                    return (
                      <TableCell
                        key={c.field}
                        align={columnAlign(c as GridColDef)}
                        sx={{
                          ...cellSx,
                          color: "inherit",
                          fontWeight: level ? 700 : undefined,
                        }}
                      >
                        {c.type === "number" ? fmtNum(v, columnDecimals(c)) : String(v ?? "")}
                      </TableCell>
                    );
                  })}
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

/** Number formatter shared by the report column defs (2 decimals unless told otherwise). */
export function fmtNum(value: unknown, decimals = 2): string {
  if (value == null) return "";
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(decimals) : "";
}

/** Helper to build a right-aligned numeric column (2 decimals by default; `decimals` is kept on the
 * column so the Excel / PDF exports format it the same way). */
export function numCol<T extends GridValidRowModel>(
  field: string,
  headerName: string,
  width = 120,
  decimals = 2,
): GridColDef<T> {
  const col = {
    field,
    headerName,
    type: "number",
    width,
    valueFormatter: (value: unknown) => fmtNum(value, decimals),
    decimals,
  };
  return col as GridColDef<T>;
}
