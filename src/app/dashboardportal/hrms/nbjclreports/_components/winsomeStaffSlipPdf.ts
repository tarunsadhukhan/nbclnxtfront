/**
 * Winsome staff salary slips as PDF, two per A4 page (STAFF > Check List > Salary Slip). The layout is ours: the
 * legacy StaffSalarySlip_WIL.rpt layout could not be read. Slips are the loaded rows of the report
 * (pyhback src/hrms/winsomereports/staff.py salary_slip).
 */
type Slip = Record<string, unknown>;
type Line = [string, string];

const DAYS: Line[] = [
  ["Month Days", "MonthDays"], ["Present", "Present"], ["Rest Day", "DO"], ["PL", "PL"], ["CL", "CL"], ["SL", "SL"],
  ["Absent", "Absent"], ["Payable Days", "PayableDays"], ["OT Hrs", "OT_Hrs"],
];
const EARNINGS: Line[] = [
  ["Basic", "BASICAmt"], ["DA", "DAAmt"], ["Holiday Amt", "HOLAmt"], ["PF Adj.", "PFAdj"], ["HRA", "HRA"],
  ["NPF Adj.", "NPFAdj"], ["OT Amt", "OT_Amt"],
];
const DEDUCTIONS: Line[] = [
  ["PF", "PF_E"], ["PF 12", "PF_12"], ["ESI", "ESI"], ["P.Tax", "PTAX"], ["TDS", "TDSAmt"], ["PF Loan", "Loan_PF"],
  ["Advance", "Advance"], ["HRD", "HRD"], ["F.Rent", "FRent"], ["Chanda", "Chanda"], ["Fooding", "Fooding"],
];

const str = (s: Slip, k: string) => String(s[k] ?? "").trim();
const num = (s: Slip, k: string) => Number(s[k] ?? 0) || 0;
const money = (v: number) => v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Only the lines that carry an amount. */
export const filled = (s: Slip, lines: Line[]): Line[] => lines.filter(([, k]) => num(s, k) !== 0);

const L = 12;
const R = 198;
const MID = 105;
const SLIP_H = 143;

export async function saveWinsomeStaffSlipPdf(slips: Slip[], company: string, filename: string): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const font = (bold: boolean, size: number) => doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size);

  slips.forEach((s, i) => {
    if (i > 0 && i % 2 === 0) doc.addPage();
    const y0 = 8 + (i % 2) * SLIP_H;
    font(true, 12);
    doc.text(company, MID, y0 + 4, { align: "center" });
    font(true, 10);
    doc.text(`Salary Slip for ${str(s, "month")}`, MID, y0 + 10, { align: "center" });

    const info: [Line, Line][] = [
      [["Emp Code", "ECode"], ["Department", "DeptName"]],
      [["Name", "EName"], ["Designation", "Designation"]],
      [["Date of Joining", "DoJ"], ["PF No", "PFNo"]],
      [["UAN", "UAN"], ["ESI No", "ESINo"]],
      [["Bank", "BankName"], ["A/c No", "AccNo"]],
    ];
    info.forEach((pair, r) =>
      pair.forEach(([label, key], c) => {
        const x = c ? MID + 2 : L + 2;
        font(false, 8.5);
        doc.text(label, x, y0 + 18 + r * 5);
        font(true, 8.5);
        doc.text(`: ${str(s, key)}`, x + 25, y0 + 18 + r * 5);
      }),
    );

    // days
    const w = (R - L) / DAYS.length;
    DAYS.forEach(([label, key], c) => {
      font(false, 7.5);
      doc.text(label, L + w * (c + 0.5), y0 + 46, { align: "center" });
      font(true, 8.5);
      doc.text(num(s, key).toFixed(2), L + w * (c + 0.5), y0 + 51, { align: "center" });
    });
    doc.rect(L, y0 + 42, R - L, 11.5);

    // earnings | deductions
    const top = y0 + 53.5;
    font(true, 9);
    doc.text("Earnings", L + 2, top + 5);
    doc.text("Deductions", MID + 2, top + 5);
    doc.line(L, top + 7, R, top + 7);
    font(false, 8.5);
    const column = (lines: Line[], x: number, right: number) =>
      filled(s, lines).forEach(([label, key], r) => {
        doc.text(label, x, top + 12 + r * 4.6);
        doc.text(money(num(s, key)), right, top + 12 + r * 4.6, { align: "right" });
      });
    column(EARNINGS, L + 2, MID - 2);
    column(DEDUCTIONS, MID + 2, R - 2);

    const foot = top + 62;
    doc.line(L, foot - 5, R, foot - 5);
    font(true, 9);
    doc.text("Gross Earnings", L + 2, foot);
    doc.text(money(num(s, "GROSS_EARN")), MID - 2, foot, { align: "right" });
    doc.text("Total Deductions", MID + 2, foot);
    doc.text(money(num(s, "TOTAL_DED")), R - 2, foot, { align: "right" });
    doc.rect(L, top, R - L, foot + 2 - top);
    doc.line(MID, top, MID, foot + 2);

    // what else moves gross - deductions to the net pay
    font(false, 8.5);
    const other = filled(s, [["SH Pay", "SH_PAY"], ["Excess", "EXCESS"], ["Round Off", "ROFF"]]);
    doc.text(other.map(([label, key]) => `${label} : ${money(num(s, key))}`).join("     "), L + 2, foot + 7);
    font(true, 10);
    doc.text(`Net Pay : ${money(num(s, "NETPAY"))}`, R - 2, foot + 7, { align: "right" });
    font(false, 8.5);
    doc.text(`Rupees ${str(s, "words")}`, L + 2, foot + 12);

    if (i % 2 === 0) {
      doc.setLineDashPattern([1, 1], 0);
      doc.line(L, y0 + SLIP_H - 4, R, y0 + SLIP_H - 4);
      doc.setLineDashPattern([], 0);
    }
  });
  doc.save(filename);
}
