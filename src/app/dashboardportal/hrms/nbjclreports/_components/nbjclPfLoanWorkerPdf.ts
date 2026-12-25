/**
 * NBJCL PF Loan Register Worker Wise as PDF: the legacy report PFLoanRegisterWorker_NJB.rpt redrawn with jsPDF,
 * portrait Letter. Rows are the loaded rows of NBJCL Reports > Loan & Advances > PF Loan Register Worker Wise
 * (pyhback src/hrms/nbjclreports/loans.py _by_date): a heading row per employee and the employee's lines by date.
 * Positions are points measured from a legacy print.
 */
import { printedAt } from "./nbjclAbsentingListPdf";
import { dmy } from "./winsomePayslipPdf";

type Row = Record<string, unknown>;

export interface PfLoanWorkerJob {
  filename: string;
  rows: Row[];
  /** Period (YYYY-MM-DD). */
  fromDate: string;
  toDate: string;
  company: string;
  /** Employee filter ("" = all). */
  employee: string;
}

const LEFT = 13;
const RIGHT = 586.3;
/** Pairs of columns: [heading, centre, capital field, interest field, right edges of the two]. */
const PAIRS: [string, number, string, string, number, number][] = [
  ["Opening", 123.8, "op", "op_int", 122.6, 174.5],
  ["Addition", 226.2, "loan", "loan_int", 225.4, 277.2],
  ["Adjustment", 330.2, "repay", "repay_int", 329.3, 381.1],
  ["Return", 432.4, "ded", "ded_int", 431.5, 483.1],
  ["Closing", 534.8, "bal", "bal_int", 532.6, 584.4],
];
/** Right of the date column, then right of each pair but the last. */
const DATE_RULE = 73.2;
const PAIR_RULES = [176.4, 280, 382, 484.8];
/** Dotted rules between a pair's capital and interest. */
const MIDDLE_RULES = [123.8, 226.6, 331, 433, 534];
const TOP = 51.4;
const ROWS_TOP = 76.5;
const BOTTOM = 763.4;
const NAME_HEIGHT = 11;
const LINE_HEIGHT = 13.6;
const GREY = 128;
const DOT_GREY = 192;
const SIZE = 8.6; // Helvetica as wide as the legacy 7.9pt Verdana

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const str = (r: Row, k: string) => String(r[k] ?? "").trim();
/** Whole rupees without decimals, "-" for none. */
const amount = (r: Row, k: string) => {
  const n = Number(r[k] ?? 0) || 0;
  if (!n) return "-";
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
};

/** Build the register and save it under the job's filename. */
export async function saveNbjclPfLoanWorkerPdf(job: PfLoanWorkerJob): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "letter", compress: true });
  const font = (bold: boolean, size: number) => doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size);
  const right = (text: string, x: number, y: number) => doc.text(text, x, y, { align: "right" });
  const center = (text: string, x: number, y: number) => doc.text(text, x, y, { align: "center" });
  const stroke = (x1: number, y1: number, x2: number, y2: number, grey = GREY) =>
    doc.setDrawColor(grey).setLineWidth(0.5).line(x1, y1, x2, y2);

  const now = new Date();
  const [, clock] = printedAt(now); // 3:36:05PM
  const time = clock.replace(/:\d\d([AP]M)$/, (_, half: string) => ` ${half.toLowerCase()}`);
  const today = `${String(now.getDate()).padStart(2, "0")}-${MONTHS[now.getMonth()]}-${now.getFullYear()}`;
  // the legacy print abbreviates the company name
  const company = job.company.toUpperCase().replace(/LIMITED$/, "LTD");

  let y = ROWS_TOP;
  const startPage = () => {
    font(true, 11);
    center(company, 300.6, 23.8);
    font(true, SIZE);
    center(`PF Loan Register Worker Wise  From : ${dmy(job.fromDate)} To: ${dmy(job.toDate)}`, 297.5, 37.2);
    doc.text(`Employee : ${job.employee}`, 19, 48.2);
    center("Date", 42.6, 60.7);
    for (const [heading, x] of PAIRS) center(heading, x, 60.7);
    font(false, SIZE);
    right(time, 520.8, 48.2);
    right(today, 581.3, 48.2);
    PAIRS.forEach(([, , , , cap, int]) => {
      center("Capital", cap - 24.7, 72.7);
      center("Interest", int - 25.4, 72.7);
    });
    stroke(LEFT, 64.3, RIGHT, 64.3);
    stroke(LEFT, 76.5, RIGHT, 76.5);
    stroke(DATE_RULE, TOP, DATE_RULE, 76.5);
    y = ROWS_TOP;
  };
  const closePage = (bottom: number) => {
    for (const x of PAIR_RULES) stroke(x, TOP, x, bottom);
    doc.setDrawColor(0).setLineWidth(1).rect(LEFT, TOP, RIGHT - LEFT, bottom - TOP);
  };
  const newPage = () => {
    closePage(BOTTOM);
    doc.addPage();
    startPage();
  };
  const drawName = (name: string) => {
    font(true, SIZE);
    doc.text(name, 13.7, y + 7.7);
    stroke(LEFT, y + 10.6, RIGHT, y + 10.6);
    y += NAME_HEIGHT;
  };

  startPage();
  let name = "";
  job.rows.forEach((r, i) => {
    if (!r.date) {
      name = str(r, "grp");
      // an employee's lines stay together when they fit on one page
      let lines = 0;
      while (job.rows[i + 1 + lines]?.date) lines += 1;
      const block = NAME_HEIGHT + lines * LINE_HEIGHT;
      const fitsPage = block <= BOTTOM - ROWS_TOP;
      if (y + (fitsPage ? block : NAME_HEIGHT + LINE_HEIGHT) > BOTTOM + 1.5) newPage();
      drawName(name);
      return;
    }
    if (y + LINE_HEIGHT > BOTTOM + 1.5) {
      newPage();
      drawName(name);
    }
    font(false, SIZE);
    doc.text(str(r, "date"), 13.7, y + 8.9);
    for (const [, , cap, int, capRight, intRight] of PAIRS) {
      right(amount(r, cap), capRight, y + 8.9);
      right(amount(r, int), intRight, y + 8.9);
    }
    stroke(DATE_RULE, y, DATE_RULE, y + LINE_HEIGHT);
    for (const x of MIDDLE_RULES) stroke(x, y, x, y + LINE_HEIGHT, DOT_GREY);
    y += LINE_HEIGHT;
    if (!job.rows[i + 1]?.date) stroke(LEFT, y, RIGHT, y);
  });
  closePage(Math.min(y, BOTTOM));

  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    font(false, SIZE);
    right(`Page ${page} of ${pages}`, 585.8, 775.7);
  }
  doc.save(job.filename);
}
