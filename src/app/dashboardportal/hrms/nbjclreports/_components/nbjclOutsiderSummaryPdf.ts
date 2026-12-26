/**
 * NBJCL Outsider Payment Summary as PDF: the legacy Crystal cross-tab OutSiderPaymentSummary_NJB.rpt (the
 * "Provisional Wages Summary" print) redrawn with jsPDF, landscape Letter. Rows are the loaded rows of NBJCL
 * Reports > Outsider > Outsider Payment Summary (pyhback src/hrms/nbjclreports/outsider.py _xtab): paid amount,
 * hands and work hours per department with a value per date (d0, d1, ...), and "Total" rows, the first with
 * "entered", the dates that have entries. Positions are points measured from a legacy print.
 */
import { printedAt } from "./nbjclAbsentingListPdf";
import { dmy } from "./winsomePayslipPdf";

type Row = Record<string, unknown>;

export interface OutsiderSummaryJob {
  filename: string;
  rows: Row[];
  /** Period (YYYY-MM-DD). */
  fromDate: string;
  toDate: string;
  company: string;
}

/** A department's three printed lines. */
interface Block {
  name: string;
  paid: Row;
  hands: Row;
  hours: Row;
}

const LEFT = 15.8;
const NAME_RIGHT = 85.3;
const DAY_WIDTH = 37.75;
const TOTAL_WIDTH = 44.8;
/** Date columns that fit beside the Total column; a longer period goes on to further pages. */
const DAYS_PER_PAGE = 17;
const HEAD_TOP = 49;
const ROWS_TOP = 62.5;
const DEPT_HEIGHT = 28.65;
const TOTAL_HEIGHT = 33.3;
/** Departments that fit on a page together with the Total row. */
const DEPTS_PER_PAGE = 17;
const SIZE = 6.6; // Helvetica as wide as the legacy 5.8pt Verdana
const TOTAL_SIZE = 6.2;

const num = (r: Row, k: string) => Number(r[k] ?? 0) || 0;
const plain = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));
/** Without decimals when whole, "-" for none. */
const orDash = (n: number) => (n ? plain(n) : "-");
const twoDecimals = (n: number) => n.toFixed(2);

/** The date `days` after an ISO date as dd/mm/yy. */
const dayHeading = (from: string, days: number) => {
  const d = new Date(`${from}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  const [year, month, day] = d.toISOString().slice(0, 10).split("-");
  return `${day}/${month}/${year.slice(2)}`;
};

const chunks = <T>(items: T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out.length ? out : [[]];
};

/** Build the summary and save it under the job's filename. */
export async function saveNbjclOutsiderSummaryPdf(job: OutsiderSummaryJob): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "letter", compress: true });
  const font = (bold: boolean, size: number) => doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size);
  const right = (text: string, x: number, y: number) => doc.text(text, x, y, { align: "right" });

  // the Total lines close the rows; the PDF adds them up itself
  const totalAt = job.rows.findIndex((r) => r.dept === "Total");
  const total = totalAt < 0 ? undefined : job.rows[totalAt];
  const body = totalAt < 0 ? job.rows : job.rows.slice(0, totalAt);
  const blocks: Block[] = chunks(body, 3)
    .filter((b) => b.length === 3)
    .map(([paid, hands, hours]) => ({ name: String(paid.dept ?? ""), paid, hands, hours }));
  const days = String(total?.entered ?? "").split(",").filter(Boolean);
  const sum = (line: "paid" | "hands" | "hours", k: string) => blocks.reduce((s, b) => s + num(b[line], k), 0);

  const [date, time] = printedAt(new Date());
  const dayPages = chunks(days, DAYS_PER_PAGE);
  const deptPages = chunks(blocks, DEPTS_PER_PAGE);

  deptPages.forEach((depts, deptPage) => {
    const lastDepts = deptPage === deptPages.length - 1;
    dayPages.forEach((shownDays, dayPage) => {
      const lastDays = dayPage === dayPages.length - 1;
      if (deptPage || dayPage) doc.addPage();

      font(true, 8.8);
      // the legacy print abbreviates the company name
      doc.text(job.company.toUpperCase().replace(/LIMITED$/, "LTD"), 13, 22.2);
      font(true, 7.5);
      doc.text("Outsider Payment Summary", 13.5, 39.7);
      font(false, 8.9);
      doc.text(`From : ${dmy(job.fromDate)}  To : ${dmy(job.toDate)}`, 126.8, 39.7);
      font(false, 7.2);
      doc.text(date, 13.5, 596.7);
      doc.text(time, 67.8, 596.7);
      if (!total) return;

      const daysRight = NAME_RIGHT + shownDays.length * DAY_WIDTH;
      const tableRight = daysRight + (lastDays ? TOTAL_WIDTH : 0);
      const totalTop = ROWS_TOP + depts.length * DEPT_HEIGHT;
      const bottom = totalTop + (lastDepts ? TOTAL_HEIGHT : 0);
      /** Right edges of the date columns. */
      const edges = shownDays.map((k, i): [string, number] => [k, NAME_RIGHT + (i + 1) * DAY_WIDTH]);

      font(true, 6.1);
      for (const [k, x] of edges) right(dayHeading(job.fromDate, Number(k.slice(1))), x, 55.3);
      font(true, SIZE);
      if (lastDays) doc.text("Total", daysRight + 1, 56.1);

      depts.forEach((b, i) => {
        const y = ROWS_TOP + i * DEPT_HEIGHT;
        font(true, 6.1);
        doc.text(b.name, LEFT, y + 6.3);
        font(false, SIZE);
        for (const [k, x] of edges) {
          right(orDash(num(b.paid, k)), x, y + 7);
          right(twoDecimals(num(b.hands, k)), x, y + 17.6);
          right(orDash(num(b.hours, k)), x, y + 26.7);
        }
        if (lastDays) {
          font(true, TOTAL_SIZE);
          right(orDash(num(b.paid, "total")), tableRight, y + 6);
          right(twoDecimals(num(b.hands, "total")), tableRight, y + 16.6);
          right(orDash(num(b.hours, "total")), tableRight, y + 25.6);
        }
      });
      if (lastDepts) {
        font(true, SIZE);
        doc.text("Total", LEFT, totalTop + 7.1);
        font(true, TOTAL_SIZE);
        const columns = lastDays ? [...edges, ["total", tableRight] as [string, number]] : edges;
        for (const [k, x] of columns) {
          right(orDash(sum("paid", k)), x, totalTop + 6);
          right(twoDecimals(sum("hands", k)), x, totalTop + 17.2);
          right(orDash(sum("hours", k)), x, totalTop + 28.3);
        }
      }

      doc.setDrawColor(0).setLineWidth(0.15);
      doc.line(NAME_RIGHT, HEAD_TOP, tableRight, HEAD_TOP);
      doc.line(LEFT, bottom, tableRight, bottom);
      for (let i = 0; i <= depts.length; i += 1) {
        const y = ROWS_TOP + i * DEPT_HEIGHT;
        doc.line(LEFT, y, tableRight, y);
      }
      doc.line(LEFT, ROWS_TOP, LEFT, bottom);
      for (const x of [NAME_RIGHT, ...edges.map(([, edge]) => edge), tableRight]) doc.line(x, HEAD_TOP, x, bottom);
    });
  });
  doc.save(job.filename);
}
