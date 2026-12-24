/**
 * Excel download of a processed Winsome period: every PayWages column in table order, one header
 * row (layout of the legacy Winsome_PayWages workbook), plus two closing rows:
 * "No of Persons Worked" and "Total Amount".
 * exceljs is imported lazily so it stays out of the page bundle.
 */

type CellValue = string | number | null;

export interface PayWagesExport {
  columns: string[];
  /** One array per row, in `columns` order. */
  data: CellValue[][];
  date_columns: string[];
  datetime_columns: string[];
  /** Workers with work or OT hours, each counted once. */
  persons_worked: number;
  period: { code: string; name: string; to_date: string };
}

const WIDE_COLUMNS: Readonly<Record<string, number>> = Object.freeze({
  EName: 25, Grade: 14, EGroup: 15, BankName: 25, Branch: 20, IFSC: 14, AccNo: 20, BenificiaryName: 25,
  CreateDate: 20, UpdatedDate: 20, PCName: 14,
});

/** Numeric columns where a sum means nothing: serial numbers, rates and the monthly basis of a rate. */
const NOT_TOTALLED: ReadonlySet<string> = new Set([
  "SrlNo", "SlNo", "OFBasic", "OFBasic_HR", "FBasic_Rate", "OFBasicInc", "OFBasicInc_HR", "FBasicInc_Rate",
  "OPBasic", "OPBasic_HR", "PBasic_Rate", "OVBasic_HR", "VBasic_Rate", "ODA_Rate", "ODA_HR", "DA_Rate",
]);

/** ISO text -> Date in UTC: exceljs writes the UTC clock, so the cell shows the stored value. */
const toDate = (iso: string): Date => new Date(iso.includes("T") ? `${iso}Z` : `${iso}T00:00:00Z`);

export async function exportWinsomePayWagesExcel(exp: PayWagesExport): Promise<void> {
  const [{ default: ExcelJS }, { saveAs }] = await Promise.all([import("exceljs"), import("file-saver")]);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("WAGES", { views: [{ state: "frozen", ySplit: 1 }] });
  const isDate = exp.columns.map((c) => exp.date_columns.includes(c) || exp.datetime_columns.includes(c));

  ws.addRow(exp.columns).font = { bold: true };
  for (const row of exp.data) {
    ws.addRow(row.map((v, i) => (isDate[i] && typeof v === "string" ? toDate(v) : v)));
  }
  const lastRow = ws.rowCount;
  // labels overflow into the empty cells beside them; the count sits in the 4th column
  ws.addRow(["No of Persons Worked", null, null, exp.persons_worked]).font = { bold: true };
  const totals = ws.addRow(
    exp.columns.map((name, i) => {
      if (i === 0) return "Total Amount";
      if (NOT_TOTALLED.has(name) || !exp.data.some((r) => typeof r[i] === "number")) return null;
      const sum = exp.data.reduce((t, r) => t + (Number(r[i]) || 0), 0);
      const col = ws.getColumn(i + 1).letter;
      return { formula: `SUM(${col}2:${col}${lastRow})`, result: Math.round(sum * 1e4) / 1e4 };
    }),
  );
  totals.font = { bold: true };
  exp.columns.forEach((name, i) => {
    const col = ws.getColumn(i + 1);
    col.width = WIDE_COLUMNS[name] ?? Math.max(12, name.length + 2);
    if (isDate[i]) col.numFmt = exp.datetime_columns.includes(name) ? "yyyy-mm-dd h:mm:ss" : "yyyy-mm-dd";
  });

  const buf = await wb.xlsx.writeBuffer();
  saveAs(
    new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }),
    `Winsome_PayWages_${exp.period.to_date}.xlsx`,
  );
}
