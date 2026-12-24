/**
 * Winsome pay sheets as PDF: the legacy Crystal reports WagesPaySheet_WIL.rpt ("wages") and
 * WagesPaySheet_OT_WIL.rpt ("ot") redrawn with jsPDF, landscape A4.
 * Two printed lines per worker under a two-line heading, grouped by department. Rows are the loaded rows of
 * Winsome Reports > Wages PaySheet / Wages PaySheet [ OT ] in print order (pyhback src/hrms/winsomereports/wages.py _sheet): department
 * heading, workers, department "Total", and a closing "Grand Total".
 */
import { UNIT_LINE, agreementLine, dmy } from "./winsomePayslipPdf";

type Row = Record<string, unknown>;
export type PaysheetLayout = "wages" | "ot";
/** amt = 1,234.00; plain = 1234.00; the dash forms show zero as "-" (the legacy formats). */
type Fmt = "amt" | "plain" | "amtDash" | "plainDash";
/** [heading, field, format]; an empty heading leaves the cell blank. */
type Cell = [string, string, Fmt];
/** [right edge, upper cell, lower cell] */
type Col = [number, Cell, Cell];

interface Layout {
  title: string;
  nameX: number; // ECode | EName line
  figuresX: number; // EName | figures line
  rowH: number;
  /** Gap between a figure and its column line. */
  pad: number;
  /** ECode heading and values centred (wages) or at the left (OT). */
  codeCentred: boolean;
  cols: Col[];
}

export interface PaysheetJob {
  layout: PaysheetLayout;
  filename: string;
  rows: Row[];
  /** Fortnight end (YYYY-MM-DD). */
  toDate: string;
  company: string;
}

const LEFT = 5;
const RIGHT = 292;
const BOTTOM = 203;
const HEAD_H = 10.8;
const DEPT_H = 5.3;
const NONE: Cell = ["", "", "plain"];

const WAGES_COLS: Col[] = [
  [83.1, ["W.HR", "Work_HR", "plain"], ["LF HR", "LayOff_HR", "plain"]],
  [98.3, ["Hol HR", "Holiday_HR", "plain"], ["NS HR", "NS_HR", "plain"]],
  [110.4, ["PL HR", "PL_HR", "plain"], ["CL HR", "CL_HR", "plain"]],
  [127.4, ["Basic", "FBasic_Amt", "amt"], ["PF", "Pension", "amt"]],
  [144.3, ["IncBasic", "FBasicInc_Amt", "amt"], ["FPF", "CoC", "amt"]],
  [161.3, ["PBasic", "PBasic_Amt", "amt"], ["ESI", "ESI_Amt", "amt"]],
  [178.6, ["DA", "DA_Amt", "amt"], ["HRD", "HRDeduction", "amt"]],
  [192.9, ["HolAmt", "Holiday_Amt", "amt"], ["Inc.Amt", "Incentive_Amt", "amt"]],
  [209.4, ["PLAmt", "PL_Amt", "amt"], ["CLAmt", "CL_Amt", "amt"]],
  [222.5, NONE, ["NSAmt", "NS_Amt", "amt"]],
  [238.9, ["PFAdj", "PFEarnAdj", "amt"], ["NPFAdj", "NPFEarnAdj", "amt"]],
  [254.1, ["Lay Off", "LayOffHR_Amt", "amt"], ["LoanCap", "PFLoanCap", "amtDash"]],
  [272.8, ["Gross", "Wages_Gross", "plain"], ["Tot.Ded", "TotalDeduction", "plain"]],
  [RIGHT, ["NetPayable", "NetPayable", "plain"], ["ROff", "ROff", "plain"]],
];

const OT_COLS: Col[] = [
  [87.8, ["W.HR", "Work_HR", "plainDash"], ["LF HR", "LayOff_HR", "plainDash"]],
  [105.5, ["OT HR", "OT_HR", "plainDash"], ["NS HR", "NS_HR", "plainDash"]],
  [123.6, ["Basic", "FBasic_Amt", "plainDash"], ["PF", "Pension", "plainDash"]],
  [142.3, ["IncBasic", "FBasicInc_Amt", "plainDash"], ["FPF", "CoC", "plainDash"]],
  [162.4, ["PBasic", "PBasic_Amt", "plainDash"], ["ESI", "ESI_Amt", "plainDash"]],
  [180.6, ["DA", "DA_Amt", "plainDash"], ["HRD", "HRDeduction", "plainDash"]],
  [197.6, ["HolAmt", "Holiday_Amt", "plain"], ["Inc.Amt", "Incentive_Amt", "plain"]],
  [214.5, ["OT Amt", "OT_Amt", "plainDash"], ["NSAllow", "NS_Amt", "plainDash"]],
  [230.2, ["PFAdj", "PFEarnAdj", "plain"], ["NPFAdj", "NPFEarnAdj", "plainDash"]],
  [246.9, ["Lay Off", "LayOffHR_Amt", "plainDash"], ["ROff", "ROff", "plain"]],
  [267.4, ["Gross Earn", "Wages_Gross", "plain"], ["TotalDed", "TotalDeduction", "plainDash"]],
  [RIGHT, ["NetPayable", "NetPayable", "plain"], NONE],
];

const LAYOUTS: Record<PaysheetLayout, Layout> = {
  wages: {
    title: "Wages PaySheet", nameX: 21.9, figuresX: 68.2, rowH: 9.4, pad: 0.4, codeCentred: true, cols: WAGES_COLS,
  },
  ot: {
    title: "Wages PaySheet [ OT ]", nameX: 22.3, figuresX: 70.8, rowH: 10.1, pad: 0.9, codeCentred: false, cols: OT_COLS,
  },
};

const str = (r: Row, k: string) => String(r[k] ?? "").trim();

const figure = (r: Row, [heading, field, fmt]: Cell): string => {
  if (!heading) return "";
  const v = Number(r[field] ?? 0) || 0;
  if (fmt.endsWith("Dash") && v === 0) return "-";
  if (fmt.startsWith("plain")) return v.toFixed(2);
  return v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

/** Build the pay sheet and save it under the job's filename. */
export async function saveWinsomePaysheetPdf(job: PaysheetJob): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const mid = (LEFT + RIGHT) / 2;
  const { title, nameX, figuresX, rowH, pad, codeCentred, cols } = LAYOUTS[job.layout];
  const font = (bold: boolean, size: number) => doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size);
  /** Write `text` in the current font, shrunk when wider than `width` (grand totals, long names). */
  const fit = (text: string, x: number, y: number, width: number, align: "left" | "right" = "left") => {
    const size = doc.getFontSize();
    const w = doc.getTextWidth(text);
    if (w > width) doc.setFontSize((size * width) / w);
    doc.text(text, x, y, { align });
    doc.setFontSize(size);
  };

  const putCode = (text: string, at: number) =>
    codeCentred ? doc.text(text, (LEFT + nameX) / 2, at, { align: "center" }) : doc.text(text, LEFT + 0.6, at);

  let y = 0;
  let tableTop = 0;

  /** Column lines between two heights. Totals print their label across ECode + EName. */
  const columnLines = (from: number, to: number, isTotal = false) => {
    doc.setLineWidth(0.1);
    if (!isTotal) doc.line(nameX, from, nameX, to);
    [figuresX, ...cols.slice(0, -1).map(([right]) => right)].forEach((x) => doc.line(x, from, x, to));
  };

  const drawHeading = () => {
    font(true, 8);
    putCode("ECode", y + 3.5);
    doc.text("EName", nameX + 0.6, y + 3.5);
    cols.forEach(([right, upper, lower], i) => {
      const left = i ? cols[i - 1][0] : figuresX;
      doc.text(upper[0], (left + right) / 2, y + 3.5, { align: "center" });
      doc.text(lower[0], (left + right) / 2, y + 8.6, { align: "center" });
    });
    columnLines(y, y + HEAD_H);
    doc.setLineWidth(0.35);
    doc.line(LEFT, y + HEAD_H, RIGHT, y + HEAD_H);
    y += HEAD_H;
  };

  const startPage = (first: boolean) => {
    y = 8;
    if (first) {
      font(true, 12);
      doc.text(job.company, mid, y + 4, { align: "center" });
      font(false, 8.5);
      doc.text(UNIT_LINE, mid, y + 9.5, { align: "center" });
      doc.text(agreementLine(job.toDate), mid, y + 13.1, { align: "center" });
      font(true, 10);
      doc.text(title, mid, y + 17.5, { align: "center" });
      font(true, 8.5);
      doc.text(`Period Register For : ${dmy(job.toDate)}`, mid, y + 22.2, { align: "center" });
      y += 24.5;
    }
    tableTop = y;
    drawHeading();
  };

  const closePage = () => {
    doc.setLineWidth(0.35);
    doc.rect(LEFT, tableTop, RIGHT - LEFT, y - tableTop);
  };

  const ensureSpace = (height: number): boolean => {
    if (y + height <= BOTTOM) return false;
    closePage();
    doc.addPage();
    startPage(false);
    return true;
  };

  const drawDepartment = (name: string) => {
    font(true, 9.5);
    doc.text(name, LEFT + 0.8, y + 3.8);
    y += DEPT_H;
    doc.setLineWidth(0.1);
    doc.line(LEFT, y, RIGHT, y);
  };

  const drawFigures = (r: Row, totalLabel: string | null) => {
    const isTotal = totalLabel != null;
    font(isTotal, 8);
    if (isTotal) {
      fit(totalLabel, LEFT + 0.8, y + 3.4, figuresX - LEFT - 1.6);
    } else {
      putCode(str(r, "ECode"), y + 3.4);
      fit(str(r, "EName"), nameX + 0.6, y + 3.4, figuresX - nameX - 1.2);
    }
    cols.forEach(([right, upper, lower], i) => {
      const width = right - (i ? cols[i - 1][0] : figuresX) - 2 * pad;
      fit(figure(r, upper), right - pad, y + 3.4, width, "right");
      fit(figure(r, lower), right - pad, y + 8.3, width, "right");
    });
    columnLines(y, y + rowH, isTotal);
    y += rowH;
    doc.setLineWidth(isTotal ? 0.35 : 0.1);
    doc.line(LEFT, y, RIGHT, y);
  };

  startPage(true);
  let department = "";
  for (const r of job.rows) {
    const lead = str(r, "grp");
    const code = str(r, "ECode");
    if (lead === "Grand Total" || (lead === "Total" && r.Wages_Gross != null)) {
      ensureSpace(rowH);
      drawFigures(r, lead === "Total" ? `Total : ${code}` : lead);
    } else if (code) {
      // a department running over the page repeats its heading
      if (ensureSpace(rowH) && department) drawDepartment(department);
      drawFigures(r, null);
    } else {
      department = lead;
      ensureSpace(DEPT_H + rowH); // never leave a heading alone at the foot of a page
      drawDepartment(department);
    }
  }
  closePage();
  doc.save(job.filename);
}
