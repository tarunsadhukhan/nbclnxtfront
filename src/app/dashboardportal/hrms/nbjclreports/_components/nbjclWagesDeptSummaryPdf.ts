/**
 * NBJCL Wages Department Wise Summary as PDF: the legacy Crystal report WagesRegisterSummary_NJB.rpt redrawn with
 * jsPDF, landscape Letter: one page per department and a closing grand summary page. Rows are the loaded rows of
 * NBJCL Reports > Wages > Wages Department Wise Summary (pyhback src/hrms/nbjclreports/wages.py
 * wages_dept_summary). Positions are points measured from a legacy print.
 */
import { printedAt } from "./nbjclAbsentingListPdf";
import { dmy } from "./winsomePayslipPdf";

type Row = Record<string, unknown>;
/** [label, field, y of the text line, label on the grand summary when it differs] */
type Line = [string, string, number, string?];
/** A label / figure column: labels start at `label`, figures end at `right`. */
interface Block {
  label: number;
  right: number;
  lines: Line[];
}

export interface WagesDeptSummaryJob {
  filename: string;
  rows: Row[];
  /** Fortnight end (YYYY-MM-DD). */
  toDate: string;
  company: string;
}

const BLOCKS: Block[] = [
  {
    label: 22.5, right: 131.2,
    lines: [
      ["WRK HRS", "work_hr", 88], ["NS HR", "ns_hr", 103], ["HOL HRS", "holiday_hr", 118, "HOL HR"],
      ["LOST HRS", "lost_hr", 133.9], ["STL HRS", "stl_hr", 150.3], ["STL DAYS", "stl_days", 167.6],
      ["OT HRS", "ot_hr", 197.6],
    ],
  },
  {
    label: 146.2, right: 286.8,
    lines: [
      ["VR BASIC", "vbasic_amt", 88], ["FIX BASIC", "fbasic_amt", 103], ["F.D.A.", "da_amt", 118],
      ["NS ALLOW", "ns_amt", 133.9], ["HOLIDAY WAGES", "holiday_amt", 150.3], ["LOST WAGES", "losthr_amt", 167.6],
      ["STL WAGES", "stl_amt", 182.1], ["ADJ. PF", "pfearnadj", 197.6, "ADJ PF"], ["DEF. WAGES", "def_wg", 210.4],
      ["PF GROSS", "pf_gross", 238.9],
    ],
  },
  {
    label: 313.8, right: 440.4,
    lines: [
      ["HRA", "hra_amt", 88], ["ADJ N.P.F.", "npfearnadj", 103, "ADJ NPF"], ["INCENTIVE", "incentive_amt", 118],
      ["MISC EARN", "miscearn", 133.9], ["ATTDN INC", "atten_amt", 150.3], ["OT AMOUNT", "ot_amt", 182.1],
    ],
  },
  {
    label: 303.8, right: 449.4,
    lines: [
      ["GROSS WGS", "wages_gross", 238.9], ["NET PAY", "netpay", 252.9], ["BF", "bf", 268.4], ["CF", "cf", 282.1],
      ["R/OFF", "roff", 296.6],
    ],
  },
  {
    label: 467.8, right: 592.9,
    lines: [
      ["PF CONT", "pfemployee", 88], ["ESI", "esi_amt", 103], ["LWF", "lwf_amt", 118],
      ["PF Loan", "pfloancap", 133.9, "PF LOAN"], ["STL ADV", "stladv", 150.3], ["ADVANCE", "advance", 167.6],
      ["SPL ADVANCE", "spladvance", 182.1, "SPL ADV"],
    ],
  },
  {
    label: 606.3, right: 750.7,
    lines: [
      ["P.TAX", "ptax_amt", 88], ["H RENT", "hrdeduction", 103], ["PF LOAN INT", "pfln_int", 118, "PF LOAN INT."],
      ["HAND WAGES", "handwg", 133.9], ["SET ADV", "setadv", 150.3], ["ELECTRIC", "electricity", 167.6],
      ["TOTAL DED.", "totaldeduction", 238.9, "TOTAL DED"],
    ],
  },
  {
    label: 192.2, right: 311.3,
    lines: [["PF GROSS", "pfgross", 331.7], ["PEN GROSS", "pngross", 346.9], ["ESI GROSS", "esigross", 362.9]],
  },
  {
    label: 339.9, right: 454.3,
    lines: [["PF CONT", "pfcont", 331.7], ["PEN CONT", "pncont", 346.9], ["ESI CONT", "esicont", 362.9]],
  },
  { label: 481.7, right: 596.3, lines: [["COC CONT", "coccont", 346.9]] },
  { label: 22.5, right: 236.5, lines: [["WITH FRINGE BENEFIT RATE PER DAY", "fringe1", 377.1]] },
  { label: 339.9, right: 553.4, lines: [["FRINGE BENEFIT RATE PER DAY", "fringe2", 377.1]] },
];

/** Member counts: whole on a department's page, with decimals on the grand summary (as legacy). */
const MEMBERS: Line[] = [
  ["NO. OF PF MEMBERS", "pfmember", 331.7],
  ["NO. OF PEN MEMBERS", "pnmember", 346.9],
  ["NO. OF ESI MEMBERS", "esimember", 362.9],
];

const LEFT = 18.7;
const RIGHT = 774.8;
const CENTER = 396.5;
const GREY = 192;
const SIZE = 7.3; // Helvetica as wide as the legacy 6.6pt Verdana

const num = (r: Row, k: string) => Number(r[k] ?? 0) || 0;

/** Build one page per row and save it under the job's filename. */
export async function saveNbjclWagesDeptSummaryPdf(job: WagesDeptSummaryJob): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "letter", compress: true });
  const font = (bold: boolean, size: number) => doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size);
  const right = (text: string, x: number, y: number) => doc.text(text, x, y, { align: "right" });
  const center = (text: string, x: number, y: number) => doc.text(text, x, y, { align: "center" });
  const rule = (y: number, grey = 0) => doc.setDrawColor(grey).setLineWidth(0.25).line(LEFT, y, RIGHT, y);
  const [date, time] = printedAt(new Date());
  // the legacy print abbreviates the company name
  const company = job.company.toUpperCase().replace(/LIMITED$/, "LTD");

  job.rows.forEach((r, i) => {
    if (i > 0) doc.addPage();
    const dept = String(r.dept ?? "").trim();
    const grand = dept === "Grand Total";
    // legacy prints thousands separators on the grand summary only
    const amount = (k: string) =>
      grand
        ? num(r, k).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : num(r, k).toFixed(2);

    font(true, SIZE);
    center(company, CENTER, 27);
    font(false, 8.9);
    center(
      `${grand ? "WORKERS' PAYROLL GRAND SUMMARY FOR THE F/E : " : "WAGES DEPARTMENT WISE SUMMARY FOR F/N - "} ${dmy(job.toDate)}`,
      CENTER,
      45.8,
    );
    rule(51.5);
    if (!grand) {
      font(true, 8.8);
      doc.text(`Dept : ${dept}`, 22.5, 63.8);
      font(false, 8.9);
    }
    doc.text("NO. OF PAYSLIP", 467.8, 63.8);
    right(num(r, "ecount").toFixed(0), 592.9, 63.4);

    font(false, SIZE);
    for (const block of BLOCKS) {
      for (const [label, field, y, grandLabel] of block.lines) {
        doc.text((grand && grandLabel) || label, block.label, y);
        right(amount(field), block.right, y);
      }
    }
    for (const [label, field, y] of MEMBERS) {
      doc.text(label, 22.5, y);
      right(num(r, field).toFixed(grand ? 2 : 0), 166, y);
    }
    font(true, SIZE);
    doc.text("NET PAYABLE", 303.8, 311.9);
    right(amount("netpayable"), 449.3, 311.9);
    rule(315.5, GREY);
    rule(317.5);
    rule(381, GREY);
    rule(383);

    font(false, 6.2);
    doc.text(date, 61.5, 588.8);
    right(time, 130.5, 588.8);
    font(false, 7.2);
    center(`Page ${i + 1} of ${job.rows.length}`, 714.3, 590.2);
  });
  doc.save(job.filename);
}
