/**
 * The SmartEye cross-tabs (a column per date) as generated layouts for the engine. The heading and page footer
 * come from the converted .rpt; the grid's column widths, row heights and fonts are those of the .rpt's
 * cross-tab object. Dates that do not fit beside each other go on to further pages, as in SmartEye.
 */
import type { LayoutObject, LayoutSection, Row, SmartEyeLayout, SmartEyeSpec, Value } from "./smartEyeEngine";

/** A date column: its heading and the row keys of its values. */
export interface DateColumn {
  heading: string;
  keys: string[];
}

interface GridRow {
  height: number;
  /** Texts in the label columns: [column, field or text]. */
  labels: [number, { f: string } | string][];
  size: number;
  bold?: boolean;
}

interface CrossTab {
  /** Left edges of the label columns, then of the first date column. */
  labelEdges: number[];
  headings: [number, string][];
  /** Heading rows: the dates, then the names of the values where a date has several. */
  headHeights: number[];
  headSize: number;
  dateWidth: number;
  totalWidth: number;
  /** One per value: name (only printed when there are several), decimals. */
  measures: { name: string; decimals: number }[];
  /** What a zero prints as in the details; without it a zero is left blank. */
  zero?: string;
  /** Label columns printed centred. */
  centred?: number[];
  detail: GridRow;
  groupTotal?: GridRow;
  grandTotal: GridRow;
  spec: Pick<SmartEyeSpec, "fields" | "isDetail">;
  groups: string[];
  totalKeys: string[];
}

const PEN = 0.25;
const text = (row: Row, key: string) => String(row[key] ?? "").trim();
const isWorkRow = (row: Row) => text(row, "work_type") !== "" && row.d0 !== undefined;

const dateDept: CrossTab = {
  labelEdges: [3.75, 68, 109.25],
  headings: [[0, "DEPARTMENT"], [1, "WORK TYPE"]],
  headHeights: [12],
  headSize: 6,
  dateWidth: 36.75,
  totalWidth: 42.75,
  measures: [{ name: "", decimals: 2 }],
  detail: { height: 9, labels: [[0, { f: "Dept" }], [1, { f: "Work_Type" }]], size: 7 },
  groupTotal: { height: 9, labels: [[1, "Total"]], size: 7 },
  grandTotal: { height: 9.5, labels: [[0, "Total"]], size: 5, bold: true },
  spec: { fields: { Dept: "k_dept", Work_Type: "work_type" }, isDetail: (row) => row.k_dept !== undefined && isWorkRow(row) },
  groups: ["Dept"],
  totalKeys: ["total"],
};

export const CROSS_TABS: Record<string, CrossTab> = {
  Date_Dept_WT_WHr_NJB: dateDept,
  Date_Dept_WT_WHands_NJB: dateDept,
  AttendanceReportFNMainShiftDeptWise_Emp_NJB: {
    labelEdges: [6.25, 43.5, 128.75, 162, 176.25, 205.5],
    // the page heading of the .rpt already names the label columns
    headings: [],
    headHeights: [12],
    headSize: 7,
    dateWidth: 31.75,
    totalWidth: 42.75,
    measures: [{ name: "", decimals: 1 }],
    detail: { height: 14, labels: [[0, { f: "ECode" }], [1, { f: "EName" }], [2, { f: "Dept_Code" }], [4, { f: "work_type" }]], size: 7 },
    groupTotal: { height: 13, labels: [[1, "Total"]], size: 7 },
    grandTotal: { height: 12.2, labels: [[0, "Total"]], size: 6, bold: true },
    spec: {
      fields: { ECode: "ecode", EName: "ename", Dept_Code: (row) => text(row, "dept").split(" ")[0], work_type: "work_type" },
      isDetail: (row) => row.ename !== undefined && isWorkRow(row),
    },
    groups: ["ECode"],
    totalKeys: ["total"],
  },
  OutSiderPaymentSummary2_NJB: {
    labelEdges: [4.75, 30.35, 109.95],
    headings: [[0, "Code"], [1, "DEPARTMENT"]],
    headHeights: [10.5, 9.05],
    headSize: 7,
    dateWidth: 90.3,
    totalWidth: 90.3,
    measures: [{ name: "Paid_Amt", decimals: 0 }, { name: "Hands", decimals: 2 }],
    zero: "-",
    centred: [0],
    detail: { height: 9.65, labels: [[0, { f: "DeptCode" }], [1, { f: "DeptName" }]], size: 7 },
    grandTotal: { height: 11.2, labels: [[0, "Total"]], size: 6, bold: true },
    spec: { fields: { DeptCode: "code", DeptName: "dept" }, isDetail: (row) => row.code !== undefined && row.code !== "Total" },
    groups: [],
    totalKeys: ["paid_total", "hands_total"],
  },
};

/** One layout per page width of dates: the .rpt's own heading and footer around the generated grid. */
export function crossTabLayouts(tab: CrossTab, base: SmartEyeLayout, dates: DateColumn[]): SmartEyeLayout[] {
  const [left, right] = base.margins;
  const firstDate = tab.labelEdges[tab.labelEdges.length - 1];
  const room = base.paper[0] - left - right - firstDate;
  const perPage = Math.max(1, Math.floor(room / tab.dateWidth));
  const chunks: DateColumn[][] = [];
  for (let i = 0; i < dates.length; i += perPage) chunks.push(dates.slice(i, i + perPage));
  if (!chunks.length) chunks.push([]);
  // the Total column goes after the last date, on a further page when it does not fit
  if (chunks[chunks.length - 1].length * tab.dateWidth + tab.totalWidth > room) chunks.push([]);

  const layoutOf = (columns: DateColumn[], last: boolean): SmartEyeLayout => {
    const cells = [
      ...columns.map((c) => ({ ...c, width: tab.dateWidth, bold: false })),
      ...(last ? [{ heading: "Total", keys: tab.totalKeys, width: tab.totalWidth, bold: true }] : []),
    ];
    const edges = cells.reduce((all, c) => [...all, all[all.length - 1] + c.width], [firstDate]);
    const end = edges[edges.length - 1];
    const slots = tab.measures.length;
    const rule = (x: number, y: number, x2: number, y2: number): LayoutObject => ({ k: "l", x, y, x2, y2, lw: PEN });
    /** Lines around the label columns and values of a row. */
    const frame = (height: number, labelLines: number[], from: number): LayoutObject[] => [
      ...labelLines.map((x) => rule(x, 0, x, height)),
      ...cells.map((_, i) => rule(edges[i], 0, edges[i], height)),
      rule(end, 0, end, height),
      rule(from, height, end, height),
    ];
    const label = (column: number, part: { f: string } | string, height: number, size: number, bold?: boolean): LayoutObject => ({
      x: tab.labelEdges[column] + 1.5,
      y: Math.max(0, (height - size * 1.25) / 2),
      w: tab.labelEdges[column + 1] - tab.labelEdges[column] - 2.5,
      h: size * 1.25,
      p: [[part]],
      a: "l",
      s: size,
      ...(bold ? { bold: 1 } : {}),
    });
    const row = (r: GridRow, name: (key: string) => string, zero: string | undefined): LayoutObject[] => [
      ...r.labels.map(([column, part]) => label(column, part, r.height, r.size, r.bold)),
      ...cells.flatMap((c, i) =>
        c.keys.map((key, m): LayoutObject => ({
          x: edges[i] + (m * c.width) / slots + 1,
          y: Math.max(0, (r.height - r.size * 1.25) / 2),
          w: c.width / slots - 2.5,
          h: r.size * 1.25,
          p: [[{ f: name(key), d: tab.measures[m].decimals, ...(zero === undefined ? {} : { z: zero }) }]],
          a: "r",
          s: r.size,
          ...(r.bold ? { bold: 1 } : {}),
        })),
      ),
    ];

    const headHeight = tab.headHeights.reduce((a, b) => a + b, 0);
    const outer = [...tab.labelEdges.slice(0, tab.headings.length)];
    const heading: LayoutSection = {
      b: "PH",
      h: headHeight,
      o: [
        ...tab.headings.map(([column, title]): LayoutObject => ({ ...label(column, title, headHeight, tab.headSize, true), a: "c" })),
        ...cells.map((c, i): LayoutObject => ({
          x: edges[i], y: (tab.headHeights[0] - tab.headSize * 1.25) / 2, w: c.width, h: tab.headSize * 1.25, p: [[c.heading]], a: "c", s: tab.headSize, bold: 1,
        })),
        ...(slots > 1
          ? cells.flatMap((c, i) =>
              tab.measures.map((m, k): LayoutObject => ({
                x: edges[i] + (k * c.width) / slots, y: tab.headHeights[0], w: c.width / slots, h: tab.headHeights[1], p: [[m.name]], a: "c", s: tab.headSize, bold: 1,
              })),
            )
          : []),
        ...outer.map((x) => rule(x, 0, x, headHeight)),
        ...edges.map((x) => rule(x, 0, x, headHeight)),
        ...(slots > 1
          ? [
              rule(firstDate, tab.headHeights[0], end, tab.headHeights[0]),
            ]
          : []),
        rule(tab.headings.length ? tab.labelEdges[0] : firstDate, 0, end, 0),
        rule(tab.labelEdges[0], headHeight, end, headHeight),
      ],
    };
    const labelLines = tab.labelEdges.slice(0, -1).filter((_, i) => tab.detail.labels.some(([column]) => column === i));
    const asSum = (key: string) => `sum:${key}`;
    // page heading and footer of the .rpt, without its own grid titles
    const own = (bands: string[]) =>
      base.sections
        .filter((s) => bands.includes(s.b) && s.o.some((o) => o.p))
        // a strip under the grid's heading row holds the label columns' titles
        .map((s) => ({ ...s, o: s.o.filter((o) => !o.k && (s.under || !o.bd)) }));
    const report = own(["RH"]).map((s) => ({ ...s, h: Math.min(s.h, 41) }));
    return {
      ...base,
      groups: tab.groups,
      sections: [
        ...report,
        ...own(["PH"]).map((s) => ({ ...s, o: s.o })),
        heading,
        { b: "D", h: tab.detail.height, o: [...row(tab.detail, (k) => k, tab.zero ?? "").map((o, i) => (tab.centred?.includes(i) ? { ...o, a: "c" } : o)), ...frame(tab.detail.height, labelLines, tab.labelEdges[0])] },
        ...(tab.groupTotal
          ? [{ b: "GF", g: 0, h: tab.groupTotal.height, o: [...row(tab.groupTotal, asSum, undefined), ...frame(tab.groupTotal.height, [tab.labelEdges[0], tab.labelEdges[1]], tab.labelEdges[0])] }]
          : []),
        { b: "RF", h: tab.grandTotal.height, o: [...row(tab.grandTotal, asSum, undefined), ...frame(tab.grandTotal.height, [tab.labelEdges[0]], tab.labelEdges[0])] },
        ...own(["PF"]),
      ],
    };
  };
  return chunks.map((columns, i) => layoutOf(columns, i === chunks.length - 1));
}

/** The spec of a cross-tab: its label fields, and every date value under its own row key. */
export function crossTabSpec(tab: CrossTab): SmartEyeSpec {
  const heading = (label: string) => (_row: Row, run: { extra: string }): Value => (run.extra ? `\n${label} - ${run.extra}` : "");
  return {
    ...tab.spec,
    fields: {
      "@HeaderParameter": heading("Dept. Code"),
      "@HeaderParam": (_row, run) => `GRADE : MILL-WORKMEN${run.extra ? `\nMAIN SHIFT :${run.extra}` : ""}`,
      ...tab.spec.fields,
    },
  };
}
