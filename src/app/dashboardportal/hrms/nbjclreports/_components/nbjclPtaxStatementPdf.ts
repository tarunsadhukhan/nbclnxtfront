/**
 * NBJCL PTax Statement as PDF: the legacy Crystal report PTaxSummary_ANG.rpt redrawn with jsPDF, portrait Letter.
 * Rows are the loaded rows of NBJCL Reports > Wages Monthly Reports > PTax Statement (pyhback
 * src/hrms/nbjclreports/pf.py ptax_statement): one row per slab and a "Grand Total". Positions are points measured
 * from a legacy print.
 */
type Row = Record<string, unknown>;

export interface PtaxStatementJob {
  filename: string;
  rows: Row[];
  company: string;
}

const LEFT = 66;
const RIGHT = 540.6;
const CENTER = 297;
const SLAB_CENTER = 127.4;
const RATE_RIGHT = 253.7;
const EMP_RIGHT = 397.9;
const AMOUNT_RIGHT = 530.4;
const FIRST_ROW = 116.3;
const ROW_HEIGHT = 21.55;
const SIZE = 9; // Helvetica as wide as the legacy 8.2pt Verdana

const num = (r: Row, k: string) => Number(r[k] ?? 0) || 0;
/** Whole rupees without decimals. */
const amount = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

/** Build the statement and save it under the job's filename. */
export async function saveNbjclPtaxStatementPdf(job: PtaxStatementJob): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "letter", compress: true });
  const font = (bold: boolean, size: number) => doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size);
  const right = (text: string, x: number, y: number) => doc.text(text, x, y, { align: "right" });
  const center = (text: string, x: number, y: number) => doc.text(text, x, y, { align: "center" });
  const doubleRule = (y: number, gap: number) => {
    doc.setLineWidth(0.4).setLineDashPattern([1, 3], 0);
    doc.line(LEFT, y, RIGHT, y);
    doc.line(LEFT, y + gap, RIGHT, y + gap);
    doc.setLineDashPattern([], 0);
  };

  const slabs = job.rows.filter((r) => r.month !== "Grand Total");
  const total = job.rows.find((r) => r.month === "Grand Total") ?? {};

  font(true, 10);
  // the legacy print abbreviates the company name
  center(job.company.toUpperCase().replace(/LIMITED$/, "LTD"), CENTER, 23);
  font(false, SIZE);
  center("PTax Statement", CENTER, 40);
  center(`FOR THE MONTH OF  ${String(slabs[0]?.month ?? "")}`, CENTER, 52);

  doubleRule(71.1, 4);
  center("SLAB", SLAB_CENTER, 87.4);
  const half = doc.getTextWidth("SLAB") / 2;
  doc.setLineWidth(0.5).line(SLAB_CENTER - half, 88.8, SLAB_CENTER + half, 88.8);
  center("RATE", 229.8, 87.4);
  center("NO. OF EMPLOYEES", 367, 87.4);
  center("AMOUNT(RS.)", 498.8, 87.4);
  doubleRule(93.1, 3);

  slabs.forEach((r, i) => {
    const y = FIRST_ROW + i * ROW_HEIGHT;
    center(String(r.slab ?? ""), SLAB_CENTER, y);
    right(amount(num(r, "rate")), RATE_RIGHT, y);
    right(num(r, "emp").toLocaleString("en-US"), EMP_RIGHT, y);
    right(amount(num(r, "ptax")), AMOUNT_RIGHT, y);
  });

  const end = FIRST_ROW + slabs.length * ROW_HEIGHT; // where the next slab would print
  doubleRule(end - 14.4, 2);
  center("TOTAL :-", 241, end - 0.5);
  font(true, 10);
  right(String(num(total, "emp")), 398.1, end);
  right(amount(num(total, "ptax")), AMOUNT_RIGHT, end);
  doubleRule(end + 6.6, 2);
  doc.save(job.filename);
}
