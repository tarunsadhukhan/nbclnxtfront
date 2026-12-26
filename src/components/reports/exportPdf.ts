import { GridColDef, GridValidRowModel } from "@mui/x-data-grid";
import { fmtNum, reportTotalLevel } from "./ReportGrid";
import type { ReportExportHeader } from "./exportExcel";
import { columnAlign, columnDecimals, reportHeaderBands, type ReportColumnGroup } from "./columnGroups";

/** Summary-row shading per level — same three shades as the grid / sheet. */
const TOTAL_FILL = {
  grand: { bg: [95, 123, 20], text: [255, 255, 255] },
  group: { bg: [170, 196, 100], text: [255, 255, 255] },
  sub: { bg: [231, 238, 211], text: [41, 53, 29] },
} as const;

const FONT_SIZE = 8;
const PADDING = 1.5;
/** Smaller letters tried, in order, before a wide table is split over pages. */
const SMALLER_SIZES = [7, 6];
const SIDE_MARGIN = 8;
/** Share of the page the leading columns repeated on each part of a split table may take. */
const REPEAT_SHARE = 0.35;

/**
 * Split columns too wide for one page into page-wide parts. Each part starts with the leading text columns
 * (employee code, name, ...) and holds whole `bands` (a merged heading keeps its columns together).
 * Returns the column indexes of each part; everything in one part when it fits.
 */
export function splitWideColumns(
  widths: number[],
  bands: { start: number; span: number }[],
  leadCount: number,
  pageWidth: number,
): number[][] {
  const sum = (idx: number[]) => idx.reduce((s, i) => s + widths[i], 0);
  const all = widths.map((_, i) => i);
  if (sum(all) <= pageWidth) return [all];

  const repeat: number[] = [];
  while (repeat.length < leadCount && sum(repeat) + widths[repeat.length] <= pageWidth * REPEAT_SHARE) {
    repeat.push(repeat.length);
  }
  const parts: number[][] = [];
  let part = [...repeat];
  for (const b of bands) {
    const idx = all.slice(b.start, b.start + b.span).filter((i) => i >= repeat.length);
    if (!idx.length) continue;
    if (part.length > repeat.length && sum(part) + sum(idx) > pageWidth) {
      parts.push(part);
      part = [...repeat];
    }
    part.push(...idx);
  }
  parts.push(part);
  return parts;
}

/**
 * Download the loaded report rows as a landscape A4 PDF using the grid's own
 * column defs: header block, header band, 2-decimal numeric columns and the
 * Total / Grand Total rows shaded like the grid. A table whose words do not fit the
 * page prints in smaller letters and, if still too wide, goes on to further pages with
 * its leading columns repeated. jsPDF is imported lazily.
 */
export async function exportRowsToPdf<T extends GridValidRowModel>(
  columns: GridColDef<T>[],
  rows: T[],
  fileNamePrefix: string,
  header: ReportExportHeader,
  columnGroups?: ReportColumnGroup[],
): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const { autoTable } = await import("jspdf-autotable");

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const mid = doc.internal.pageSize.getWidth() / 2;
  let y = 12;
  const line = (text: string | null | undefined, size: number) => {
    if (!text) return;
    doc.setFontSize(size);
    doc.text(text, mid, y, { align: "center" });
    y += size / 2;
  };
  line(header.companyName, 14);
  line(header.branchName ? `${header.branchName} (Branch)` : null, 11);
  let title = header.reportName ?? "";
  if (header.reportFor) title += ` For the Period ${header.reportFor}`;
  if (header.reportNo != null && header.reportNo !== "") {
    title += ` (Report No: ${header.reportNo})`;
  }
  line(title, 11);

  const leadField = String(columns[0]?.field ?? "");
  const levels = rows.map((r) => reportTotalLevel(r, leadField));

  /** A column's own heading, aligned like the figures under it. */
  const heading = (c: GridColDef<T>, rowSpan = 1) => ({
    content: c.headerName ?? String(c.field),
    rowSpan,
    styles: { halign: columnAlign(c as GridColDef) },
  });

  const cellText = (r: T, c: GridColDef<T>) => {
    const v = (r as Record<string, unknown>)[c.field as string];
    return c.type === "number" ? fmtNum(v, columnDecimals(c as GridColDef)) : String(v ?? "");
  };
  const body = rows.map((r) => columns.map((c) => cellText(r, c)));

  /** Width each column needs for its longest word at a letter size (bold, as in headings and totals). */
  const wordWidths = (size: number, padding: number) => {
    doc.setFont("helvetica", "bold").setFontSize(size);
    return columns.map((c, i) => {
      const words = new Set([c.headerName ?? String(c.field), ...body.map((r) => r[i])].flatMap((s) => s.split(/\s+/)));
      let widest = 0;
      for (const w of words) widest = Math.max(widest, doc.getTextWidth(w));
      return widest + 2 * padding + 0.1;
    });
  };
  const usable = doc.internal.pageSize.getWidth() - 2 * SIDE_MARGIN;
  let fontSize = FONT_SIZE;
  let cellPadding = PADDING;
  let widths = wordWidths(fontSize, cellPadding);
  const fits = (w: number[]) => w.reduce((s, x) => s + x, 0) <= usable;
  if (!fits(widths)) {
    // split tables gain nothing from the smallest letters, so they keep the first smaller size
    fontSize = SMALLER_SIZES.find((size) => fits(wordWidths(size, 1))) ?? SMALLER_SIZES[0];
    cellPadding = 1;
    widths = wordWidths(fontSize, cellPadding);
  }
  const firstNumber = columns.findIndex((c) => c.type === "number");
  const parts = splitWideColumns(
    widths,
    reportHeaderBands(columns, columnGroups ?? []),
    firstNumber < 0 ? columns.length : firstNumber,
    usable,
  );

  parts.forEach((part, p) => {
    if (p) doc.addPage();
    const shown = part.map((i) => columns[i]);
    autoTable(doc, {
      startY: p ? SIDE_MARGIN : y + 2,
      head: columnGroups?.length
        ? [
            reportHeaderBands(shown, columnGroups).map((b) =>
              b.group
                ? { content: b.headerName, colSpan: b.span, styles: { halign: "center" as const } }
                : heading(shown[b.start], 2),
            ),
            shown
              .filter((c) => columnGroups.some((g) => g.fields.includes(String(c.field))))
              .map((c) => heading(c)),
          ]
        : [shown.map((c) => heading(c))],
      body: body.map((r) => part.map((i) => r[i])),
      styles: { fontSize, cellPadding },
      headStyles: { fillColor: [12, 60, 96], textColor: 255, fontStyle: "bold" },
      columnStyles: Object.fromEntries(
        shown.map((c, i) => [i, { halign: columnAlign(c as GridColDef) }]),
      ),
      didParseCell: (data) => {
        if (data.section !== "body") return;
        const level = levels[data.row.index];
        if (!level) return;
        data.cell.styles.fontStyle = "bold";
        data.cell.styles.fillColor = [...TOTAL_FILL[level].bg];
        data.cell.styles.textColor = [...TOTAL_FILL[level].text];
      },
      margin: { left: SIDE_MARGIN, right: SIDE_MARGIN },
    });
  });

  doc.save(`${fileNamePrefix}-${Date.now()}.pdf`);
}
