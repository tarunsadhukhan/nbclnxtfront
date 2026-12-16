import { GridColDef, GridColumnGroupingModel, GridValidRowModel } from "@mui/x-data-grid";

/**
 * A heading merged above adjacent report columns (e.g. shift "A" over its category
 * columns and its TOTAL). Columns not in any group span both header rows.
 */
export interface ReportColumnGroup {
  headerName: string;
  fields: string[];
}

/** One cell of the top header row: a group over `span` columns, or an ungrouped column
 * (`group` null) whose own heading fills both rows. */
export interface ReportHeaderBand {
  headerName: string;
  span: number;
  /** Index of the first column it covers. */
  start: number;
  group: boolean;
}

/** Top header row cells, left to right. Group fields must be adjacent in `columns`. */
export function reportHeaderBands<T extends GridValidRowModel>(
  columns: GridColDef<T>[],
  groups: ReportColumnGroup[],
): ReportHeaderBand[] {
  const groupOf = new Map<string, ReportColumnGroup>();
  for (const g of groups) for (const f of g.fields) groupOf.set(f, g);
  const bands: ReportHeaderBand[] = [];
  columns.forEach((c, i) => {
    const g = groupOf.get(String(c.field));
    const last = bands[bands.length - 1];
    if (g && last?.group && last.headerName === g.headerName && last.start + last.span === i) {
      last.span += 1;
    } else if (g) {
      bands.push({ headerName: g.headerName, span: 1, start: i, group: true });
    } else {
      bands.push({ headerName: c.headerName ?? String(c.field), span: 1, start: i, group: false });
    }
  });
  return bands;
}

/** The same groups as a DataGrid columnGroupingModel. */
export function toColumnGroupingModel(groups: ReportColumnGroup[]): GridColumnGroupingModel {
  return groups.map((g, i) => ({
    groupId: `${g.headerName}#${i}`,
    headerName: g.headerName,
    headerAlign: "center",
    children: g.fields.map((field) => ({ field })),
  }));
}

/** Horizontal alignment of a report column: its own `align`, else numbers right and text left. */
export function columnAlign(c: GridColDef): "left" | "center" | "right" {
  return c.align ?? (c.type === "number" ? "right" : "left");
}

/** Decimals of a numeric report column (see numCol); 2 unless the column says otherwise. */
export function columnDecimals(c: GridColDef): number {
  const d = (c as { decimals?: number }).decimals;
  return typeof d === "number" ? d : 2;
}
