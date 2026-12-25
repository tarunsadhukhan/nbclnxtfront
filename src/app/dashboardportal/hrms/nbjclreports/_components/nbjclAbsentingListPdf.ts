/**
 * NBJCL Absenting List as PDF: the legacy Crystal report DeptWiseAbsentList_NJB.rpt redrawn with jsPDF, portrait
 * Letter. Rows are the loaded rows of NBJCL Reports > Attendance Register > Absenting List
 * (pyhback src/hrms/nbjclAttendanceReports.py absenting_list): workers, a "Total" row per department and a
 * "Grand Total". Positions are points measured from a legacy print.
 */
import { dmy } from "./winsomePayslipPdf";

type Row = Record<string, unknown>;

export interface AbsentingListJob {
  filename: string;
  rows: Row[];
  /** Period (YYYY-MM-DD). */
  fromDate: string;
  toDate: string;
  company: string;
}

const LEFT = 19.5;
const RIGHT = 590.5;
const CENTER = 307;
const DATE_RIGHT = 418.2;
const TOTAL_LABEL_RIGHT = 357.5;
/** Left-aligned columns: [heading, field, x]. */
const COLS: [string, string, number][] = [
  ["D.Code", "grp", 22.5],
  ["ECode", "ecode", 61.2],
  ["CardNo", "card", 106.5],
  ["CAT", "cat", 153.8],
  ["EName", "ename", 195.5],
];
/** Top of the frame: the first page has the report heading above it. */
const FIRST_TOP = 76.25;
const NEXT_TOP = 29;
const ROW_HEIGHT = 21;
const TOTAL_HEIGHT = 15.75;
const BOTTOM = 756.25;
const SIZE = 7.3; // Helvetica as wide as the legacy 6.6pt Verdana

const str = (r: Row, k: string) => String(r[k] ?? "").trim();
const isTotal = (r: Row) => r.grp === "Total" || r.grp === "Grand Total";

/** Print date and time as on the legacy footer: 24/12/2026, 3:19:23PM. */
export const printedAt = (d: Date): [string, string] => {
  const two = (n: number) => String(n).padStart(2, "0");
  return [
    `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}`,
    `${d.getHours() % 12 || 12}:${two(d.getMinutes())}:${two(d.getSeconds())}${d.getHours() < 12 ? "AM" : "PM"}`,
  ];
};

/** Build the list and save it under the job's filename. */
export async function saveNbjclAbsentingListPdf(job: AbsentingListJob): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "letter", compress: true });
  const font = (bold: boolean, size: number) => doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size);
  const right = (text: string, x: number, y: number) => doc.text(text, x, y, { align: "right" });
  const center = (text: string, y: number) => doc.text(text, CENTER, y, { align: "center" });
  const rule = (y: number) => doc.setLineWidth(0.5).line(LEFT, y, RIGHT, y);

  let top = FIRST_TOP;
  let y = 0;
  const startPage = () => {
    font(false, SIZE);
    for (const [heading, , x] of COLS) doc.text(heading, x, top + 9.5);
    right("Last FNEDate", DATE_RIGHT, top + 9.5);
    rule(top + 13.75);
    y = top + 13;
  };
  const closePage = (bottom: number) => doc.setLineWidth(1).rect(20, top, 570.75, bottom - top);

  font(false, 8.9);
  // the legacy print abbreviates the company name
  center(job.company.toUpperCase().replace(/LIMITED$/, "LTD"), 27.7);
  center(`From : ${dmy(job.fromDate)}  To :${dmy(job.toDate)}`, 59.5);
  font(true, SIZE);
  center("ABSENTING LIST", 44);
  startPage();

  for (const r of job.rows) {
    const height = isTotal(r) ? TOTAL_HEIGHT : ROW_HEIGHT;
    if (y + height > BOTTOM) {
      closePage(BOTTOM);
      doc.addPage();
      top = NEXT_TOP;
      startPage();
    }
    if (isTotal(r)) {
      const grand = r.grp === "Grand Total";
      font(false, 8.9);
      right(grand ? "Grand Total :" : "Dept. Total :", TOTAL_LABEL_RIGHT, y + 11.95);
      font(true, 8.8);
      right(str(r, "count"), DATE_RIGHT, y + 11.5);
      if (!grand) rule(y + 17.5);
    } else {
      font(false, SIZE);
      for (const [, field, x] of COLS) doc.text(str(r, field), x, y + 15.75);
      right(str(r, "fne_date"), DATE_RIGHT, y + 15.75);
      rule(y + ROW_HEIGHT);
    }
    y += height;
  }
  closePage(Math.min(y, BOTTOM));

  const pages = doc.getNumberOfPages();
  const [date, time] = printedAt(new Date());
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    font(false, 6.2);
    doc.text(date, 61.5, 763);
    right(time, 130.5, 763);
    font(false, 7.2);
    doc.text(`Page ${page} of ${pages}`, 517.5, 764.5);
  }
  doc.save(job.filename);
}
