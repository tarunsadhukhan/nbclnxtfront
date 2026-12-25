/**
 * NBJCL Wages Register as PDF: the legacy Crystal report WagesRegister_NJB.rpt redrawn with jsPDF, landscape
 * Letter, nine workers to a page and four printed lines per worker. Rows are the loaded rows of
 * NBJCL Reports > Wages > Wages Register (pyhback src/hrms/nbjclreports/wages.py wages_register).
 * Positions are millimetres measured from a legacy print.
 */
import { dmy } from "./winsomePayslipPdf";

type Row = Record<string, unknown>;
/** [heading, field]; null leaves the line of that column blank. */
type Cell = [string, string] | null;

export interface WagesRegisterJob {
  filename: string;
  rows: Row[];
  /** Fortnight end (YYYY-MM-DD). */
  toDate: string;
  company: string;
}

const LEFT = 6.6;
const RIGHT = 273;
const TEXT_X = 7.4;
const RIGHT_OF_CODE = 42.7;
const PER_PAGE = 9;
const FIRST_Y = 33.07; // top of the first worker
const PITCH = 17.475;
const HEAD_LINES = [19.9, 23.37, 26.88, 31.11];
const LINES = [3.34, 7.32, 11.17, 14.98]; // the four figure lines, from the top of the worker
const CODE_LINE = 3.89;
const NAME_LINE = 7.65;
const SIZE = 7.3; // Helvetica as wide as the legacy 6.6pt Verdana
const NET_SIZE = 8.2; // net payable, legacy 7.4pt
/** Working hours of a month: the rates are printed per month of 26 days of 8 hours. */
const MONTH_HOURS = 208;

/** [right edge, the four lines of the column] */
const COLS: [number, Cell[]][] = [
  [56.5, [null, ["W.Day", "work_day"], ["W.HR", "work_hr"], null]],
  [70.4, [["NS HR", "ns_hr"], ["HOL HR", "holiday_hr"], ["Lost HR", "lost_hr"], ["ESINo", "esino"]]],
  [87.2, [["VR BAS", "vbasic_amt"], ["Fx BAS", "fbasic_amt"], ["Fx DA", "da_amt"], ["STL_HR", "stl_hr"]]],
  [103.2, [["NS_Amt", "ns_amt"], ["HOL Amt", "holiday_amt"], ["Lost Amt", "losthr_amt"], ["Att Inc", "atten_amt"]]],
  [119.4, [["PF Adj", "pfearnadj"], ["STL_Amt", "stl_amt"], ["PF_Gross", "pf_gross"], ["DEF_WG", "def_wg"]]],
  [135.8, [["NPF Adj", "npfearnadj"], ["MiscEarn", "miscearn"], ["Incen Amt", "incentive_amt"], ["HRD", "hrdeduction"]]],
  [152.2, [["PFCont", "pfcont"], ["PTAX_Amt", "ptax_amt"], ["ESI_Amt", "esi_amt"], ["WG Gross", "wages_gross"]]],
  [168.7, [["HRA_Amt", "hra_amt"], ["STLAdv", "stladv"], ["PFLoan", "pfloancap"], ["LWF_Amt", "lwf_amt"]]],
  [184.9, [["SET_Adv", "set_adv"], ["Advance", "advance"], ["HandWg", "handwg"], ["PFL INT", "pfloanint"]]],
  [201.1, [null, null, ["Tot.Ded.", "totaldeduction"], ["Misc.Ded", "miscded"]]],
  [219.4, [["CPNC", "cpnc"], ["NetPay", "netpay"], ["ROff", "roff"], ["NetPayable", "netpayable"]]],
  [235.7, [["YTD_Days", "ytd_days"], ["STL_Day", "stl_day"], ["STL_Yr", "stl_yr"], null]],
  [255.8, [["YTD_PFGR", "ytd_pfgross"], ["YTD_PF", "ytd_pfemployee"], ["YTD_Pension", "ytd_pension"], ["YTD_COC", "ytd_fpf"]]],
  [272.1, [["PFLN Bal", "ytd_loanamt"], ["Int_Bal", "ytd_intamt"], ["Spl_Bal", "spl_bal"], null]],
];

const str = (r: Row, k: string) => String(r[k] ?? "").trim();
const num = (r: Row, k: string) => Number(r[k] ?? 0) || 0;

/** Legacy prints the rate the basic was paid at (basic / hours x 208, an exact half paisa rounded down),
 * the master rate when nothing was worked. */
const fixRate = (r: Row) => {
  const hours = num(r, "work_hr");
  return hours ? (num(r, "fbasic_amt") / hours) * MONTH_HOURS - 1e-6 : num(r, "ofbasic");
};
/** Monthly DA rate; legacy prints the hourly one for a worker without working hours (leave wages only). */
const daRate = (r: Row) => (num(r, "work_hr") ? num(r, "oda_rate") : num(r, "oda_rate") / MONTH_HOURS);

/** Print time as on the legacy footer: 24/12/2026 2:44:13PM. */
const printedAt = (d: Date) => {
  const two = (n: number) => String(n).padStart(2, "0");
  const time = `${d.getHours() % 12 || 12}:${two(d.getMinutes())}:${two(d.getSeconds())}${d.getHours() < 12 ? "AM" : "PM"}`;
  return `${two(d.getDate())}/${two(d.getMonth() + 1)}/${d.getFullYear()}  ${time}`;
};

/** Build the register and save it under the job's filename. */
export async function saveNbjclWagesRegisterPdf(job: WagesRegisterJob): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "letter", compress: true });
  const font = (bold: boolean, size: number) => doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size);
  const right = (text: string, x: number, y: number) => doc.text(text, x, y, { align: "right" });
  const rule = (y: number, grey = 0) => {
    doc.setDrawColor(grey);
    doc.line(LEFT, y, RIGHT, y);
  };

  const pages = Math.max(1, Math.ceil(job.rows.length / PER_PAGE));
  const printed = printedAt(new Date());

  const drawPage = (page: number) => {
    doc.setLineWidth(0.05);
    font(true, 7.5);
    doc.text("WAGES REGISTER", TEXT_X, 9.57);
    // the legacy print abbreviates the company name
    doc.text(job.company.toUpperCase().replace(/LIMITED$/, "LTD"), 147.6, 9.57, { align: "center" });
    font(false, 8.9);
    doc.text(`FNE Date :${dmy(job.toDate)}`, TEXT_X, 14.77);
    rule(16.17);
    font(false, SIZE);
    const [y1, y2, y3, y4] = HEAD_LINES;
    doc.text("REC-No", TEXT_X, y1);
    doc.text("ECode", 27.2, y1);
    doc.text("EName", TEXT_X, y2);
    doc.text("TP", TEXT_X, y3);
    doc.text("CAT", 14.6, y3);
    doc.text("GR", 23.2, y3);
    doc.text("P/F", 31.3, y3);
    right("Q", 41.1, y3);
    right("Fx Rate", 23.3, y4);
    right("DA Rate", RIGHT_OF_CODE, y4);
    for (const [x, cells] of COLS) cells.forEach((c, i) => c && right(c[0], x, HEAD_LINES[i]));
    rule(32.81);
    font(false, 6.2);
    doc.text(printed, 21.6, 207.73);
    font(false, 7.2);
    right(`Page ${page} of ${pages}`, 259.9, 208.24);
  };

  const drawWorker = (r: Row, top: number) => {
    font(false, SIZE);
    doc.text(str(r, "card"), TEXT_X, top + CODE_LINE);
    right(str(r, "ecode"), RIGHT_OF_CODE, top + CODE_LINE);
    // a name too long for its column is printed smaller (legacy cuts it off)
    const name = str(r, "ename");
    const width = doc.getTextWidth(name);
    const room = RIGHT_OF_CODE - TEXT_X;
    if (width > room) doc.setFontSize((SIZE * room) / width);
    doc.text(name, TEXT_X, top + NAME_LINE);
    doc.setFontSize(SIZE);
    doc.text(str(r, "tp"), TEXT_X, top + LINES[2]);
    doc.text(str(r, "cat"), 14.6, top + LINES[2]);
    doc.text(str(r, "gr"), 23.2, top + LINES[2]);
    doc.text(str(r, "pf"), 31.3, top + LINES[2]);
    right(fixRate(r).toFixed(2), 23.3, top + LINES[3]);
    right(daRate(r).toFixed(2), RIGHT_OF_CODE, top + LINES[3]);
    for (const [x, cells] of COLS) {
      cells.forEach((c, i) => {
        if (!c) return;
        const field = c[1];
        if (field === "netpayable") doc.setFontSize(NET_SIZE);
        right(field === "esino" ? str(r, field) : num(r, field).toFixed(2), x, top + LINES[i]);
        doc.setFontSize(SIZE);
      });
    }
    font(true, SIZE);
    right(str(r, "q"), 41.1, top + LINES[2]);
    rule(top + 16.8, 192);
    rule(top + 17.48);
  };

  for (let page = 1; page <= pages; page += 1) {
    if (page > 1) doc.addPage();
    drawPage(page);
    job.rows
      .slice((page - 1) * PER_PAGE, page * PER_PAGE)
      .forEach((r, i) => drawWorker(r, FIRST_Y + i * PITCH));
  }
  doc.save(job.filename);
}
