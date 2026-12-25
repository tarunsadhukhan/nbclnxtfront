/**
 * Winsome Department Wise Wages Summary as PDF: the legacy Crystal reports WagesRegisterSummary_WAGES_WIL.rpt
 * ("wages") and WagesRegisterSummary_OT_WIL.rpt ("ot") redrawn with jsPDF, portrait A4. One page per department and a closing "Grand Total" page. Rows are the loaded
 * rows of the report (pyhback src/hrms/winsomereports/wages.py _summary). Positions (mm) are measured from the
 * legacy print.
 */
import { dmy } from "./winsomePayslipPdf";

type Row = Record<string, unknown>;
export type DeptSummaryLayout = "wages" | "ot";
/** [label, field, y of the text line] */
type Line = [string, string, number];
/** A label / figure column: labels start at `label`, figures end at `right`. */
interface Block {
  label: number;
  right: number;
  lines: Line[];
}

interface Layout {
  title: string;
  /** The blocks above NET PAYABLE. */
  blocks: Block[];
  netPayableY: number;
  /** Shift of the members section and its double rules. */
  membersDy: number;
  /** The OT print leaves the two fringe benefit rates blank. */
  fringe: boolean;
}

export interface DeptSummaryJob {
  layout: DeptSummaryLayout;
  filename: string;
  rows: Row[];
  /** Fortnight end (YYYY-MM-DD). */
  toDate: string;
  company: string;
}

const WAGES_BLOCKS: Block[] = [
  {
    label: 7.9, right: 44.6,
    lines: [
      ["WRK HRS", "work_hr", 31.7], ["NS HR", "ns_hr", 37], ["HOL HRS", "holiday_hr", 42.3], ["OT HRS", "ot_hr", 47.9],
      ["LOFF HRS", "layoff_hr", 53.7], ["LOST HRS", "lost_hr", 59.8], ["STL HRS", "stl_hr", 64.9],
      ["STL DAYS", "stl_days", 70.4], ["PL HRS", "pl_hr", 75.3], ["CL HRS", "cl_hr", 80.2],
      ["TotalDays", "total_days", 91.2],
    ],
  },
  {
    label: 47.3, right: 97.4,
    lines: [
      ["FIX BASIC", "fbasic", 31.7], ["FIX BASIC INC.", "fbasicinc", 37], ["PRD BASIC", "pbasic", 42.3],
      ["F.D.A.", "da", 47.9], ["NS ALLOW", "ns_amt", 53.7], ["HOLIDAY", "holiday_amt", 59.8],
      ["LOFF", "layoff_amt", 64.9], ["PL AMT", "pl_amt", 70.4], ["CL AMT", "cl_amt", 75.3],
      ["PF GROSS", "pf_gross", 80.2], ["GROSS WGS", "wages_gross", 84.8], ["OTAmt", "ot_amt", 91.2],
      ["PFEarnAdj", "pfearnadj", 96.7], ["NPFEarnAdj", "npfearnadj", 101.5], ["INCENTIVE", "incentive", 106],
    ],
  },
  {
    label: 100.8, right: 152.3,
    lines: [["NET PAY", "netpay", 101.5], ["BF", "bf", 106], ["CF", "cf", 110.3], ["R/OFF", "roff", 115.4]],
  },
  {
    label: 154.7, right: 199,
    lines: [
      ["PF", "pension", 31.7], ["FPF", "coc", 37], ["ESI", "esi_amt", 42.3], ["H RENT", "hrd", 47.9],
      ["Loan Cap.", "loan_cap", 53.7], ["Loan Int.", "loan_int", 59.8], ["TOTAL DED.", "total_ded", 76],
    ],
  },
];

const OT_BLOCKS: Block[] = [
  {
    label: 7.9, right: 44.6,
    lines: [
      ["WRK HRS", "work_hr", 31.7], ["NS HR", "ns_hr", 37], ["HOL HRS", "holiday_hr", 42.3], ["OT HRS", "ot_hr", 47.9],
      ["LOFF HRS", "layoff_hr", 53.7], ["LOST HRS", "lost_hr", 59.8], ["STL HRS", "stl_hr", 65],
      ["STL DAYS", "stl_days", 70.4], ["TotalDays", "total_days", 82.2],
    ],
  },
  {
    label: 47.3, right: 97.4,
    lines: [
      ["FIX BASIC", "fbasic", 31.7], ["FIX BASIC INC.", "fbasicinc", 37], ["PRD BASIC", "pbasic", 42.3],
      ["F.D.A.", "da", 47.9], ["NS ALLOW", "ns_amt", 53.7], ["HOLIDAY", "holiday_amt", 59.8],
      ["LOFF", "layoff_amt", 65], ["PF GROSS", "pf_gross", 70.1], ["GROSS WGS", "wages_gross", 75.8],
      ["OTAmt", "ot_amt", 82], ["PFEarnAdj", "pfearnadj", 87.5], ["NPFEarnAdj", "npfearnadj", 92.4],
      ["INCENTIVE", "incentive", 97.5],
    ],
  },
  {
    label: 100.8, right: 152.3,
    lines: [["NET PAY", "netpay", 99.5], ["BF", "bf", 104.9], ["CF", "cf", 109.8], ["R/OFF", "roff", 114.9]],
  },
  {
    label: 154.7, right: 199,
    lines: [
      ["PF", "pension", 31.7], ["FPF", "coc", 37], ["ESI", "esi_amt", 42.3], ["H RENT", "hrd", 47.9],
      ["TOTAL DED.", "total_ded", 75.8],
    ],
  },
];

const LAYOUTS: Record<DeptSummaryLayout, Layout> = {
  wages: {
    title: "Department Wise Wages Summary", blocks: WAGES_BLOCKS, netPayableY: 123.4, membersDy: 0, fringe: true,
  },
  ot: {
    title: "Department Wise Wages Summary [ OT ]", blocks: OT_BLOCKS, netPayableY: 122.7, membersDy: -0.7, fringe: false,
  },
};

const MEMBER_BLOCKS: Block[] = [
  {
    label: 67.8, right: 110,
    lines: [["PF GROSS", "pfgross", 130.3], ["PEN GROSS", "pngross", 135.7], ["ESI GROSS", "esigross", 141.4]],
  },
  {
    label: 112.1, right: 152.6,
    lines: [["PF CONT", "pfcont", 130.3], ["PEN CONT", "pncont", 135.7], ["ESI CONT", "esicont", 141.4]],
  },
  { label: 162.1, right: 202.7, lines: [["COC CONT", "coccont", 135.7]] },
];

const MEMBERS: Line[] = [
  ["NO. OF PF MEMBERS", "pfmember", 130.3], ["NO. OF PEN MEMBERS", "pnmember", 135.7],
  ["NO. OF ESI MEMBERS", "esimember", 141.4],
];

/** [label, printed rate, field, y] of the contributions at the foot. */
const CONTRIBUTIONS: [string, string, string, number][] = [
  ["PF EMPLOYEE CONT", "[ 10.00 % ]", "pfcont", 154.1], ["PF EMPLOYER CONT", "[ 8.33 % ]", "pncont", 159.4],
  ["", "[ 1.67 % ]", "coccont", 164.4], ["ESI EMPLOYEE CONT", "[ 0.75 % ]", "esicont", 175.7],
  ["ESI EMPLOYER CONT", "[ 3.25 % ]", "esic", 180.3],
];

const LEFT = 6.6;
const RIGHT = 203;
const MID = 104.5;

const num = (r: Row, k: string) => Number(r[k] ?? 0) || 0;

/** 24/12/2026 12:19:08PM */
const printedAt = (d: Date): string => {
  const two = (n: number) => String(n).padStart(2, "0");
  const time = `${two(d.getHours() % 12 || 12)}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()} ${time}${d.getHours() < 12 ? "AM" : "PM"}`;
};

/** Build one page per row and save it under the job's filename. */
export async function saveWinsomeDeptSummaryPdf(job: DeptSummaryJob): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const { title, blocks, netPayableY, membersDy, fringe } = LAYOUTS[job.layout];
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const font = (bold: boolean, size: number) => doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size);
  const right = (text: string, x: number, y: number) => doc.text(text, x, y, { align: "right" });
  const doubleRule = (y: number) => {
    doc.line(LEFT, y, RIGHT, y);
    doc.line(LEFT, y + 0.7, RIGHT, y + 0.7);
  };
  const stamp = printedAt(new Date());

  job.rows.forEach((r, i) => {
    if (i > 0) doc.addPage();
    const dept = String(r.dept ?? "");
    const isGrand = dept === "Grand Total";
    // legacy prints thousands separators, and member counts with decimals, on the grand total page only
    const amount = (k: string) =>
      isGrand
        ? num(r, k).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : num(r, k).toFixed(2);
    doc.setLineWidth(0.15);

    font(true, 9);
    doc.text(job.company, MID, 9.4, { align: "center" });
    font(false, 10.5);
    doc.text(`${title} FOR F/N -  ${dmy(job.toDate)}`, MID, 16, { align: "center" });
    doc.line(LEFT, 18.1, RIGHT, 18.1);

    font(true, 10.5);
    doc.text(dept, 7.9, 22.4);
    font(false, 10.5);
    doc.text("NO. OF PAYSLIP", 154.7, 22.4);
    right(num(r, "ecount").toFixed(0), 199, 22.4);

    font(false, 8.5);
    const drawBlock = (block: Block, dy: number) => {
      for (const [label, field, y] of block.lines) {
        doc.text(label, block.label, y + dy);
        right(amount(field), block.right, y + dy);
      }
    };
    blocks.forEach((block) => drawBlock(block, 0));
    MEMBER_BLOCKS.forEach((block) => drawBlock(block, membersDy));
    for (const [label, field, y] of MEMBERS) {
      doc.text(label, 7.9, y + membersDy);
      right(num(r, field).toFixed(isGrand ? 2 : 0), 58.7, y + membersDy);
    }
    doc.text("WITH FRINGE BENEFIT RATE PER DAY", 7.9, 146.4 + membersDy);
    doc.text("WITH OUT FRINGE BENEFIT RATE PER DAY", 112.1, 146.4 + membersDy);
    if (fringe) {
      right(amount("fringe1"), 79.1, 146.4 + membersDy);
      right(amount("fringe2"), 190.4, 146.4 + membersDy);
    }

    font(true, 8.5);
    doc.text("NET PAYABLE", 100.8, netPayableY);
    right(amount("netpayable"), 152.3, netPayableY);
    doubleRule(124.8 + membersDy);
    doubleRule(147.9 + membersDy);

    font(false, 8.5);
    for (const [label, rate, field, y] of CONTRIBUTIONS) {
      doc.text(label, 19.2, y);
      right(rate, 68, y);
      right(amount(field), 91.4, y);
    }
    font(true, 7.5);
    right(num(r, "tot_pf").toFixed(2), 91.3, 168.9);
    right(num(r, "tot_esi").toFixed(2), 91.3, 185.3);
    doc.setLineDashPattern([0.9, 0.3], 0);
    [165.7, 170.5, 182.1, 186.9].forEach((y) => doc.line(19.9, y, 91.3, y));
    doc.setLineDashPattern([], 0);

    font(false, 7);
    doc.text(stamp, 21.6, 288.8);
    font(false, 8.5);
    doc.text(`Page ${i + 1} of ${job.rows.length}`, 168.5, 289.2, { align: "center" });
  });
  doc.save(job.filename);
}
