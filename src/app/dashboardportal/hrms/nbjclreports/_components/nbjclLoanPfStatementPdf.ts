/**
 * NBJCL Loan & PF Statement as PDF: the legacy Crystal report PFCont_AdvBalStatement_NJB_2.rpt redrawn with jsPDF,
 * landscape Letter. Rows are the loaded rows of NBJCL Reports > New > Loan & PF Statement (pyhback
 * src/hrms/nbjclreports/outsider.py loan_pf_statement): workers, a "Total" row per PF group and a "Grand Total",
 * both printed as a block of totals. Positions are points measured from a legacy print.
 */
import { printedAt } from "./nbjclAbsentingListPdf";
import { dmy } from "./winsomePayslipPdf";

type Row = Record<string, unknown>;

export interface LoanPfStatementJob {
  filename: string;
  rows: Row[];
  /** Period (YYYY-MM-DD). */
  fromDate: string;
  toDate: string;
  company: string;
}

const LEFT = 20;
const RIGHT = 771.2;
const CENTER = 395.7;
/** Left-aligned columns: [heading, field, x]. */
const TEXT_COLS: [string, string, number][] = [
  ["PFNo", "pf_no", 22.5],
  ["ECode", "ecode", 54.2],
  ["Rec.No", "card", 86],
  ["EName", "ename", 117.5],
];
/** Right-aligned columns: [heading, second heading line, field, right edge]. */
const NUM_COLS: [string, string, string, number][] = [
  ["PF Gross", "", "pf_gross", 283.8],
  ["PFC", "10%", "pfc", 319.9],
  ["C.PFC", "10%", "c_pfc", 360.9],
  ["PNC", "8.33%", "pnc", 397.3],
  ["C.PNC", "8.33%", "c_pnc", 437.1],
  ["COC", "1.67%", "coc", 472.3],
  ["C.COC", "1.67%", "c_coc", 512.9],
  ["NREMP", "", "nremp", 550.2],
  ["NRCOMP", "", "nrcomp", 588.1],
  ["PFLoan", "Capital", "pf_loan_cap", 664.3],
  ["PFLoan", "Balance", "ytd_loan", 700.6],
  ["PFLoan", "Interest", "pf_loan_int", 733.8],
  ["PFInt", "Balance", "ytd_int", 770.4],
];
/** Loan columns: whole rupees, "-" for none. */
const LOAN_FIELDS = new Set(["nremp", "nrcomp", "pf_loan_cap", "ytd_loan", "pf_loan_int", "ytd_int"]);
/** First line of a totals block: [label, field, right edge]. */
const TOTAL_COLS: [string, string, number][] = [
  ["PF Gross", "pf_gross", 95.3],
  ["PF Cont.", "pfc", 150.8],
  ["Cumm PF Cont.", "c_pfc", 211.1],
  ["PN Cont.", "pnc", 266.3],
  ["Cumm PN Cont.", "c_pnc", 326.6],
  ["Co Cont.", "coc", 381.5],
  ["Cumm Co Cont.", "c_coc", 441.8],
  ["Adv. Recv", "adv_r", 495.7],
  ["Adv. Bal", "adv_bal", 549.5],
  ["SET Recv", "set_adv_g", 603.8],
  ["SET Bal", "set_adv_bal", 658.5],
  ["STL Bal", "stl", 712.8],
];
/** Member lines of a totals block: [label, x, y from the block's top, field, right edge]. Legacy prints the
 * PF-member line without figures. */
const MEMBER_CELLS: [string, number, number, string, number][] = [
  ["PFGROSS PF-MEMBER", 35.7, 43, "", 0],
  ["PF Cont.1", 214.5, 43, "", 0],
  ["PN Cont.1", 311.7, 43, "", 0],
  ["Co Cont.1", 411.7, 43, "", 0],
  ["Loan Recov.", 507.5, 43, "pf_loan_cap", 621.7],
  ["Int Recov", 625, 43, "pf_loan_int", 739.2],
  ["PFGROSS PEN-MEMBER", 35.7, 59.8, "pf_gross", 187.6],
  ["PF Cont.2", 215.2, 59.8, "pfc", 301.3],
  ["PN Cont.2", 312.4, 59.8, "pnc", 399.3],
  ["Co Cont.2", 412.4, 59.8, "coc", 498.5],
  ["Loan Balance", 507.5, 59.8, "ytd_loan", 621.7],
  ["Int Balance", 625, 59.8, "ytd_int", 739.2],
];
/** Top of the frame: the first page also has the company name above it. */
const FIRST_TOP = 67.75;
const NEXT_TOP = 54;
const BOTTOM = 576.2;
const ROW_HEIGHT = 15;
const TOTAL_HEIGHT = 84.75;
/** The grand total has a title line above its block. */
const GRAND_TITLE = 17;
const GREY = 128;
const SIZE = 6.2;

const str = (r: Row, k: string) => String(r[k] ?? "").trim();
const num = (r: Row, k: string) => Number(r[k] ?? 0) || 0;

/** Build the statement and save it under the job's filename. */
export async function saveNbjclLoanPfStatementPdf(job: LoanPfStatementJob): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "letter", compress: true });
  const font = (bold: boolean, size: number) => doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size);
  const right = (text: string, x: number, y: number) => doc.text(text, x, y, { align: "right" });
  const center = (text: string, y: number) => doc.text(text, CENTER, y, { align: "center" });
  const rule = (y: number, grey = 0) => doc.setDrawColor(grey).setLineWidth(0.5).line(LEFT, y, RIGHT, y);

  let top = FIRST_TOP;
  let y = 0;
  const startPage = () => {
    font(true, 7.3);
    center("Loan & PF Statement", top - 28);
    font(false, 8.9);
    center(`From :${dmy(job.fromDate)}  Date :${dmy(job.toDate)}`, top - 13.2);
    font(false, SIZE);
    for (const [heading, , x] of TEXT_COLS) doc.text(heading, x, top + 8);
    for (const [heading, second, , x] of NUM_COLS) {
      right(heading, x, top + 8);
      if (second) right(second, x, top + 17);
    }
    rule(top + 24.8);
    y = top + 25.25;
  };
  const closePage = (bottom: number) =>
    doc.setDrawColor(0).setLineWidth(1).rect(LEFT, top, RIGHT - LEFT, bottom - top);

  const drawTotals = (r: Row) => {
    for (const [label, field, x] of TOTAL_COLS) {
      font(false, 7.2);
      right(label, x, y + 11);
      font(true, 6.1);
      right(num(r, field).toFixed(2), x, y + 21.2);
    }
    rule(y + 29);
    for (const [label, x, dy, field, edge] of MEMBER_CELLS) {
      font(false, 7.2);
      doc.text(label, x, y + dy);
      if (!field) continue;
      font(true, 6.1);
      right(num(r, field).toFixed(2), edge, y + dy - 1.8);
    }
    font(false, 7.2);
    doc.text("NO. OF PEN-MEMBER", 35.7, y + 77.5);
    font(true, 6.1);
    doc.text(num(r, "pensioner").toLocaleString("en-US", { minimumFractionDigits: 2 }), 129.7, y + 76.6);
  };

  font(false, 8.9);
  // the legacy print abbreviates the company name
  center(job.company.toUpperCase().replace(/LIMITED$/, "LTD"), 28.7);
  startPage();

  for (const r of job.rows) {
    const grand = r.grp === "Grand Total";
    const total = grand || r.grp === "Total";
    if (!total && !r.ecode) continue; // PF group heading of the grid; not on the legacy form
    const height = total ? TOTAL_HEIGHT + (grand ? GRAND_TITLE : 0) : ROW_HEIGHT;
    if (y + height > BOTTOM) {
      closePage(BOTTOM);
      doc.addPage();
      top = NEXT_TOP;
      startPage();
    }
    if (total) {
      if (grand) {
        font(false, 8.9);
        doc.text("*** G R A N D  T O T A L ***", 35.7, y + 11.8);
        y += GRAND_TITLE;
      }
      drawTotals(r);
      if (!grand) rule(y + 83.3);
      y += TOTAL_HEIGHT;
      continue;
    }
    font(false, SIZE);
    for (const [, field, x] of TEXT_COLS) doc.text(str(r, field), x, y + 9);
    for (const [, , field, x] of NUM_COLS) {
      const value = num(r, field);
      right(LOAN_FIELDS.has(field) ? (value ? value.toFixed(0) : "-") : value.toFixed(2), x, y + 9);
    }
    rule(y + 14, GREY);
    y += ROW_HEIGHT;
  }
  closePage(Math.min(y + 1.2, BOTTOM));

  const pages = doc.getNumberOfPages();
  const [date, time] = printedAt(new Date());
  for (let page = 1; page <= pages; page += 1) {
    doc.setPage(page);
    font(false, 6.2);
    doc.text(date, 61.5, 583);
    right(time, 130.5, 583);
    font(false, 7.2);
    doc.text(`Page ${page} of ${pages}`, 714.3, 584.5, { align: "center" });
  }
  doc.save(job.filename);
}
