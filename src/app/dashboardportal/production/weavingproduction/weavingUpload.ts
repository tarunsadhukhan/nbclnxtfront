/**
 * Reads the mill's LP workbook ("LP FNE-30-11-2026.xlsx") into entry-grid rows.
 *
 * The sheet is picked by production date: LP + DDMMYY (30/11/2026 -> LP301126).
 * Nothing is saved here — the rows go into the Create grid for checking, and
 * anything that cannot be matched with certainty is left blank and reported
 * rather than guessed, because these rows feed wages.
 */
import type { WorkSheet } from "xlsx";
import type { MachineOption, WeavingProdGridRow, WeavingProdSetup } from "./types";

/** Every LP row is booked under this Q-code. */
export const LP_QUALITY_CODE = "0101";
/** 0101 exists for SACK and HESS at different rates; LP is booked on SACK. */
const LP_QUALITY_TYPE = "SACK";

const HEADER_SCAN_ROWS = 30;

/** Accepted column titles, compared with spaces and punctuation removed. */
const COLUMNS = {
  code: ["CNO", "CODENO", "CODE", "ECODE", "EBNO", "EMPCODE", "EMPNO"],
  mc1: ["MC1", "MCNO1", "MCH1", "MACHINE1", "LOOM1"],
  mc2: ["MC2", "MCNO2", "MCH2", "MACHINE2", "LOOM2"],
  line: ["LINENO", "LINE"],
  hrs: ["WKHRS", "WKHR", "WKGHRS", "WORKHRS", "WORKINGHRS", "HRS", "HOURS"],
  prod: ["CUTS", "PROD", "PRODN", "PRODUCTION", "PRODQTY"],
  shift: ["SHIFT", "SPELL"],
} as const;
type ColumnKey = keyof typeof COLUMNS;
const COLUMN_KEYS = Object.keys(COLUMNS) as ColumnKey[];
const REQUIRED: Partial<Record<ColumnKey, string>> = { code: "C.NO.", mc1: "MC-1", prod: "CUTS" };

export interface WeavingUploadResult {
  rows: WeavingProdGridRow[];
  /** Rows needing attention, each starting with its Excel row number. */
  issues: string[];
  /** What was read, with totals to compare against the sheet. */
  summary: string;
}

const squash = (v: unknown) => String(v ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const stripZeros = (s: string) => s.replace(/^0+(?=.)/, "");
/** "S-7", "S007" and "s 07" are all loom S7. */
const loomKey = (v: unknown) => squash(v).replace(/^([A-Z]*)0+(?=\d)/, "$1");

/** 2026-11-30 -> LP301126 */
export function lpSheetName(prodDate: string): string {
  const [y, m, d] = prodDate.split("-");
  return `LP${d}${m}${y.slice(2)}`;
}

function toNumber(v: unknown): number | null {
  if (typeof v === "number") return v;
  const s = String(v ?? "").replace(/,/g, "").trim();
  return s === "" ? 0 : Number.isFinite(Number(s)) ? Number(s) : null;
}

function groupBy<T>(items: T[], key: (item: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const item of items) m.set(key(item), [...(m.get(key(item)) ?? []), item]);
  return m;
}

function findHeader(raw: unknown[][]): { at: number; cols: Partial<Record<ColumnKey, number>> } | null {
  for (let at = 0; at < Math.min(raw.length, HEADER_SCAN_ROWS); at++) {
    const titles = Array.from(raw[at] ?? [], squash);
    const cols: Partial<Record<ColumnKey, number>> = {};
    for (const key of COLUMN_KEYS) {
      const i = titles.findIndex((t) => (COLUMNS[key] as readonly string[]).includes(t));
      if (i >= 0) cols[key] = i;
    }
    // The title row is the one naming the worker column plus something else we know.
    if (cols.code !== undefined && Object.keys(cols).length >= 2) return { at, cols };
  }
  return null;
}

/** Throws an Error with a user-facing message when the sheet cannot be read at all. */
export async function readWeavingUpload(
  file: ArrayBuffer,
  prodDate: string,
  setup: WeavingProdSetup,
): Promise<WeavingUploadResult> {
  const XLSX = await import("xlsx");
  const book = XLSX.read(file, { type: "array" });
  const wanted = lpSheetName(prodDate);
  const sheetName = book.SheetNames.find((n) => squash(n) === wanted);
  if (!sheetName) {
    throw new Error(`Sheet ${wanted} not found. Sheets in this file: ${book.SheetNames.join(", ")}`);
  }

  const sheet: WorkSheet = book.Sheets[sheetName];
  const firstRow = sheet["!ref"] ? XLSX.utils.decode_range(sheet["!ref"]).s.r : 0;
  const read = (rawValues: boolean) =>
    XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: rawValues, defval: "", blankrows: true });
  const raw = read(true); // full-precision numbers
  const shown = read(false); // codes as displayed, keeping leading zeros

  const header = findHeader(raw);
  if (!header) throw new Error(`Sheet ${sheetName}: no title row with a C.NO. column was found`);
  const { at, cols } = header;
  const missing = COLUMN_KEYS.filter((k) => REQUIRED[k] && cols[k] === undefined);
  if (missing.length > 0) {
    const found = raw[at].map((c) => String(c).trim()).filter(Boolean).join(", ");
    throw new Error(
      `Sheet ${sheetName}: column ${missing.map((k) => REQUIRED[k]).join(", ")} not found. Columns in the sheet: ${found}`,
    );
  }

  const workers = groupBy(
    setup.employees.filter((e) => e.emp_code),
    (e) => stripZeros(squash(e.emp_code)),
  );
  const looms = groupBy(setup.machines, (m) => loomKey(m.label));
  const lpQualities = setup.qualities.filter(
    (q) => q.quality_code === LP_QUALITY_CODE && q.quality_type === LP_QUALITY_TYPE,
  );
  const shifts = new Set(setup.shifts.map((s) => s.value));
  if (lpQualities.length !== 1) {
    throw new Error(`Quality ${LP_QUALITY_CODE} (${LP_QUALITY_TYPE}) was not found in the quality master`);
  }

  const rows: WeavingProdGridRow[] = [];
  const issues: string[] = [];
  let hrsTotal = 0;
  let prodTotal = 0;

  for (let i = at + 1; i < raw.length; i++) {
    const cell = (key: ColumnKey, from = raw) => (cols[key] === undefined ? "" : from[i]?.[cols[key]] ?? "");
    const text = (key: ColumnKey) => String(cell(key, shown)).trim();
    const where = `Excel row ${firstRow + i + 1}`;

    const code = squash(text("code"));
    const prod = toNumber(cell("prod"));
    const hrs = toNumber(cell("hrs"));
    if (!/\d/.test(code)) {
      // Blank, TOTAL and repeated title rows are not entries; a loom with production is.
      if (/\d/.test(text("mc1")) && !/^MC/i.test(text("mc1")) && prod) issues.push(`${where}: no C.NO. — not loaded`);
      continue;
    }
    if (prod === null || prod < 0 || hrs === null || hrs < 0) {
      issues.push(`${where}: C.NO. ${text("code")} has an invalid Wk Hrs or Prod — not loaded`);
      continue;
    }
    if (prod === 0) {
      issues.push(`${where}: C.NO. ${text("code")} has no Prod — not loaded`);
      continue;
    }
    const shift = squash(text("shift")).replace(/^(SHIFT|SPELL)/, "");
    if (shift && !shifts.has(shift)) {
      issues.push(`${where}: C.NO. ${text("code")} has unknown shift "${text("shift")}" — not loaded`);
      continue;
    }

    // Some codes exist both with and without the leading zero (048114 / 48114):
    // Excel drops that zero, so only a code shown with it settles which one.
    const sameCode = workers.get(stripZeros(code)) ?? [];
    const worker =
      sameCode.length === 1
        ? sameCode[0]
        : code.startsWith("0")
          ? sameCode.find((e) => squash(e.emp_code) === code)
          : undefined;
    if (!worker) {
      issues.push(
        `${where}: C.NO. ${text("code")} ${sameCode.length > 1 ? "matches more than one worker" : "not found"} — select the worker`,
      );
    }

    const loom = (key: "mc1" | "mc2"): MachineOption | undefined => {
      const name = text(key);
      if (!/[A-Z0-9]/i.test(name) || (key === "mc2" && /^0+$/.test(name))) {
        if (key === "mc1") issues.push(`${where}: C.NO. ${text("code")} has no MC-1 — select the loom`);
        return undefined;
      }
      const found = looms.get(loomKey(name)) ?? [];
      if (found.length !== 1) {
        issues.push(`${where}: ${key === "mc1" ? "MC-1" : "MC-2"} "${name}" not found — select the loom`);
        return undefined;
      }
      return found[0];
    };
    const mc1 = loom("mc1");
    const mc2 = loom("mc2");
    const otherType = mc1 !== undefined && mc1.machine_type !== LP_QUALITY_TYPE;
    if (otherType) {
      issues.push(`${where}: ${mc1.label} is a ${mc1.machine_type} loom — select the quality`);
    }

    hrsTotal += hrs;
    prodTotal += prod;
    rows.push({
      eb_id: worker ? Number(worker.value) : "",
      machine_id: mc1 ? Number(mc1.value) : "",
      machine_id2: mc2 ? Number(mc2.value) : "",
      line_no: text("line").slice(0, 10),
      quality_id: otherType ? "" : Number(lpQualities[0].value),
      wk_hrs: hrs > 0 ? String(hrs) : "",
      prod: String(prod),
      shift,
      uploaded: true,
      saved_id: null,
      dirty: false,
      remarks: null,
    });
  }

  if (rows.length === 0) {
    throw new Error(`Sheet ${sheetName} has no rows to load${issues.length ? `. ${issues[0]}` : ""}`);
  }
  const round = (n: number) => Math.round(n * 100) / 100;
  return {
    rows,
    issues,
    summary: `${rows.length} rows loaded from ${sheetName}: Wk Hrs ${round(hrsTotal)}, Prod ${round(prodTotal)}. Check them, then Save All.`,
  };
}
