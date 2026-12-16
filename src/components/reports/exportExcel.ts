import { GridColDef, GridValidRowModel } from "@mui/x-data-grid";
import { reportTotalLevel } from "./ReportGrid";
import { columnAlign, columnDecimals, reportHeaderBands, type ReportColumnGroup } from "./columnGroups";

/** Optional report header block prepended above the column headers in the sheet. */
export interface ReportExportHeader {
  companyName?: string | null;
  branchName?: string | null;
  reportName?: string | null;
  reportNo?: string | number | null;
  /** Period line, e.g. "2026-07-01 To 2026-07-14" or a single as-on date. */
  reportFor?: string | null;
}

export const HEADER_FILL = "FF5F7B14";
export const WHITE = "FFFFFFFF";
export const GRID_LINE = { style: "thin", color: { argb: "FF9E9E9E" } } as const;
export const HEADER_LINE = { style: "thin", color: { argb: WHITE } } as const;
/** Border of every cell of an exported report table: thin black, so it shows when printed. */
export const CELL_LINE = { style: "thin", color: { argb: "FF000000" } } as const;
const CELL_BORDER = { top: CELL_LINE, bottom: CELL_LINE, left: CELL_LINE, right: CELL_LINE };

/** Summary-row shading per level — same three shades the grid renders. */
const TOTAL_ROW_FILL = {
  grand: { bg: HEADER_FILL, text: WHITE },
  group: { bg: "FFAAC464", text: WHITE },
  sub: { bg: "FFE7EED3", text: "FF29351D" },
} as const;

/** Minimal structural view of an exceljs worksheet — lets callers that build
 * their own sheets share the helpers below without importing exceljs types. */
export type Worksheet = {
  addRow: (values: unknown[]) => {
    number: number;
    height?: number;
    getCell: (i: number) => Record<string, unknown>;
    eachCell: (
      optsOrCb: unknown,
      cb?: (cell: Record<string, unknown>, colNumber: number) => void,
    ) => void;
  };
  mergeCells: (r1: number, c1: number, r2: number, c2: number) => void;
  getColumn: (i: number) => Record<string, unknown>;
  views: unknown[];
  pageSetup: Record<string, unknown>;
  getRow: (n: number) => { getCell: (i: number) => Record<string, unknown> };
};

/** Writes the centered Company / Branch / Report title block and returns
 * whether anything was written (callers add a spacer row after). */
export function writeReportHeaderBlock(
  ws: Worksheet,
  header: ReportExportHeader,
  width: number,
): boolean {
  const addCenteredRow = (value: string, size: number) => {
    const r = ws.addRow([value]);
    ws.mergeCells(r.number, 1, r.number, width);
    const cell = r.getCell(1);
    cell.alignment = { horizontal: "center", vertical: "middle" };
    cell.font = { bold: true, size };
  };
  let wrote = false;
  if (header.companyName) {
    addCenteredRow(header.companyName, 14);
    wrote = true;
  }
  if (header.branchName) {
    addCenteredRow(`${header.branchName} (Branch)`, 12);
    wrote = true;
  }
  if (header.reportName) {
    let line = header.reportName;
    if (header.reportFor) line += ` For the Period ${header.reportFor}`;
    if (header.reportNo != null && header.reportNo !== "") {
      line += ` (Report No: ${header.reportNo})`;
    }
    addCenteredRow(line, 12);
    wrote = true;
  }
  return wrote;
}

/** Applies the green header-band styling to an already-added row. */
export function styleHeaderRow(row: {
  eachCell: (cb: (cell: Record<string, unknown>) => void) => void;
}): void {
  row.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: HEADER_FILL } };
    cell.font = { bold: true, color: { argb: WHITE } };
    cell.alignment = { vertical: "middle", wrapText: true };
    cell.border = CELL_BORDER;
  });
}

/** Per-report print options of the exported sheet. */
export interface ReportSheetOptions {
  /** One-page report: stretch the data rows so the table fills the A4 landscape page down to the
   * bottom margin (e.g. NBJCL Daily Shift Wise Hands). */
  fillPage?: boolean;
}

// A4 landscape printable area inside the margins set below, in points (1 in = 72 pt).
const A4_LANDSCAPE_WIDTH_PT = 842 - (0.3 + 0.3) * 72;
const A4_LANDSCAPE_HEIGHT_PT = 595 - (0.4 + 0.4) * 72;
const DEFAULT_ROW_PT = 15;
/** Shortest data row of a fill-page sheet (Excel's default is 14.5-15). */
const MIN_FILL_ROW_PT = 20;
const HEADER_ROW_PT = 30;

/** Data-row height that makes the table fill one A4 landscape page. The sheet is printed fitted to the
 * page width, so the page holds `height / scale` points of unscaled rows; the rows above the data keep
 * their own height and the data rows share the rest (kept a little short so rounding never spills a
 * second page — fitToHeight 1 shrinks it back onto one page if it ever does). */
function fillPageHeight(
  ws: Worksheet,
  columnCount: number,
  firstHeaderRow: number,
  headingRows: { height?: number }[],
  dataRows: { height?: number }[],
): void {
  let widthPt = 0;
  for (let i = 1; i <= columnCount; i++) {
    const chars = Number(ws.getColumn(i).width ?? 9);
    widthPt += (chars * 7 + 5) * 0.75; // Excel column width (characters) -> pixels -> points
  }
  const scale = Math.min(1, A4_LANDSCAPE_WIDTH_PT / widthPt);
  const pageRows = (A4_LANDSCAPE_HEIGHT_PT / scale) * 0.97;
  // title block / spacer rows at default height, the column heading rows set a bit taller
  for (const r of headingRows) r.height = HEADER_ROW_PT;
  const above = (firstHeaderRow - 1) * DEFAULT_ROW_PT + headingRows.length * HEADER_ROW_PT;
  const rowPt = Math.max(MIN_FILL_ROW_PT, Math.min(60, (pageRows - above) / dataRows.length));
  for (const r of dataRows) r.height = Math.floor(rowPt * 10) / 10;
}

/**
 * Export grid rows to a styled .xlsx file using the grid's own column defs,
 * matching the on-screen report look: blue header band with white bold text,
 * borders on every cell, Total / Grand Total rows styled like the header, the
 * Item Description column 70 chars wide with wrapping, and other columns
 * auto-sized to content. Numbers stay numeric (2-decimal format for numeric
 * columns). When `header` is given, a report header block (Company / Branch /
 * Report / Report No / Report For) is written above the column headers.
 *
 * exceljs + file-saver are imported dynamically so the heavy spreadsheet lib is
 * loaded only when the user actually exports — it stays out of the page bundle.
 */
export async function exportRowsToExcel<T extends GridValidRowModel>(
  columns: GridColDef<T>[],
  rows: T[],
  fileNamePrefix = "jute-report",
  header?: ReportExportHeader,
  columnGroups?: ReportColumnGroup[],
  options?: ReportSheetOptions,
): Promise<void> {
  const ExcelJS = await import("exceljs");
  const { saveAs } = await import("file-saver");

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Report");
  buildReportSheet(ws as unknown as Worksheet, columns, rows, header, columnGroups, options);

  const buf = await wb.xlsx.writeBuffer();
  saveAs(
    new Blob([buf], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    `${fileNamePrefix}-${Date.now()}.xlsx`,
  );
}

/**
 * Writes a complete styled report sheet: header block, blue column-header band,
 * bordered data rows, content-sized columns and a frozen header. Shared by
 * {@link exportRowsToExcel} and by pages that assemble multi-sheet workbooks.
 */
export function buildReportSheet<T extends GridValidRowModel>(
  ws: Worksheet,
  columns: GridColDef<T>[],
  rows: T[],
  header?: ReportExportHeader,
  columnGroups?: ReportColumnGroup[],
  options?: ReportSheetOptions,
): void {
  // Report header block: each line merged across all report columns, centered.
  //   COMPANY NAME
  //   BranchName (Branch)
  //   ReportName For the Period <from> To <to> (Report No: N)
  if (header && writeReportHeaderBlock(ws, header, columns.length)) {
    ws.addRow([]); // blank spacer row before the column headers
  }

  let headerRow;
  let firstHeaderRow: number;
  let topRowRef: { height?: number } = {};
  if (columnGroups?.length) {
    // Two header rows: a group heading merged over its columns, the column headings below it;
    // an ungrouped column's heading is merged down over both rows.
    const bands = reportHeaderBands(columns, columnGroups);
    const top = columns.map(() => "" as string);
    const sub = columns.map((c) => c.headerName ?? String(c.field));
    for (const b of bands) top[b.start] = b.headerName;
    const topRow = ws.addRow(top);
    firstHeaderRow = topRow.number;
    topRowRef = topRow;
    headerRow = ws.addRow(sub);
    styleHeaderRow(topRow);
    styleHeaderRow(headerRow);
    for (const b of bands) {
      if (b.group) {
        if (b.span > 1) ws.mergeCells(topRow.number, b.start + 1, topRow.number, b.start + b.span);
        topRow.getCell(b.start + 1).alignment = { horizontal: "center", vertical: "middle" };
      } else {
        ws.mergeCells(topRow.number, b.start + 1, headerRow.number, b.start + 1);
      }
    }
  } else {
    headerRow = ws.addRow(
      columns.map((c) => c.headerName ?? String(c.field)),
    );
    styleHeaderRow(headerRow);
    firstHeaderRow = headerRow.number;
  }

  // centred columns: their headings centred as well
  columns.forEach((c, i) => {
    if (columnAlign(c as GridColDef) !== "center") return;
    for (const n of new Set([firstHeaderRow, headerRow.number])) {
      const cell = ws.getRow(n).getCell(i + 1);
      cell.alignment = { ...(cell.alignment as object), horizontal: "center" };
    }
  });

  const leadField = String(columns[0]?.field ?? "");
  const dataRows: { height?: number }[] = [];
  for (const row of rows) {
    const r = ws.addRow(
      columns.map(
        (c) => (row as Record<string, unknown>)[c.field as string] ?? "",
      ),
    );
    dataRows.push(r);
    const level = reportTotalLevel(row, leadField);
    const style = level ? TOTAL_ROW_FILL[level] : null;
    r.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cell.border = CELL_BORDER;
      const align = columnAlign(columns[colNumber - 1] as GridColDef);
      cell.alignment = {
        vertical: options?.fillPage ? "middle" : "top",
        wrapText: true,
        ...(align === "center" ? { horizontal: "center" } : {}),
      };
      if (style) {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: style.bg },
        };
        cell.font = { bold: true, color: { argb: style.text } };
      }
    });
  }

  columns.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    const name = c.headerName ?? String(c.field);
    if (/item description/i.test(name)) {
      col.width = 70;
    } else {
      const maxLen = Math.max(
        name.length,
        ...rows.map(
          (r) =>
            String((r as Record<string, unknown>)[c.field as string] ?? "")
              .length,
        ),
      );
      col.width = Math.min(Math.max(maxLen + 2, 10), 40);
    }
    if (c.type === "number") {
      const d = columnDecimals(c as GridColDef);
      col.numFmt = d > 0 ? `0.${"0".repeat(d)}` : "0";
    }
  });

  // Freeze everything above the first data row so headers stay visible.
  ws.views = [{ state: "frozen", ySplit: headerRow.number }];

  // Print on A4 landscape, all columns fitted to the page width (as many pages down as needed),
  // with the column headings repeated on every page.
  ws.pageSetup = {
    paperSize: 9, // A4
    orientation: "landscape",
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: options?.fillPage ? 1 : 0,
    horizontalCentered: true,
    margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
    printTitlesRow: `${firstHeaderRow}:${headerRow.number}`,
  };
  if (options?.fillPage && dataRows.length) {
    const headings = [headerRow, ...(firstHeaderRow < headerRow.number ? [topRowRef] : [])];
    fillPageHeight(ws, columns.length, firstHeaderRow, headings, dataRows);
  }
}
