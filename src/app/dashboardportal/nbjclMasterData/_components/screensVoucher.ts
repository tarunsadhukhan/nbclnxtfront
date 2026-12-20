import type { DocForm, GridRow } from "./docForms";
import { countCol, dateCol, flag, num, ro, textCol, totalCol } from "./docForms";

/**
 * NBJCL Master Data screens: Work Type Master, Work Type Allocation, Dept. / Emp. Voucher Rate (legacy FrmWorkTypeMst,
 * FrmWorkTypeAllocation, FrmDptVchRate_NBJCL, FrmEmpVchRate_Dept_Ocp). Voucher rates are decimal(6,2).
 */

const RATE_MAX = 9999.99;
const rate = (key: string, label: string) => num(key, label, RATE_MAX);

export const WORK_TYPE: DocForm = {
  screen: "work_type",
  title: "Work Type Master",
  keys: [],
  lines: "free",
  columns: [num("SLNO", "SLNO", 999, 1, 1), { key: "WType", label: "WTYPE", kind: "text", width: 240 }],
  listColumns: [textCol("name", "MASTER"), countCol("WORK TYPES")],
  note: "Saved work types can't be changed or removed; new ones can be added.",
  canDelete: false,
  searchPlaceholder: "",
  single: true,
  lockSaved: true,
};

export const WORK_ALLOC: DocForm = {
  screen: "work_alloc",
  title: "Work Type Allocation",
  keys: [],
  lines: "free",
  columns: [
    { key: "ID", label: "ID", kind: "calc", calc: (v) => Number(v.WTypeId || 0) },
    { key: "WTypeId", label: "WType", kind: "select", width: 200 },
    { key: "Grade", label: "Grade", kind: "select", width: 220 },
    flag("RestDay", "Rest Day"), flag("Leave", "Leave"),
  ],
  listColumns: [textCol("name", "MASTER"), countCol("ALLOCATIONS")],
  note: "Which work types each grade may be given, and whether they count for rest day and leave.",
  canDelete: false,
  searchPlaceholder: "",
  single: true,
};

/** Legacy header Rate / R/D Rate / S-Rate boxes: a value entered there goes to every line. */
const copyRates = (rows: GridRow[], input: Record<string, string>): GridRow[] | string => {
  const set: Record<string, string> = {};
  for (const [key, label] of [["Rate", "Rate"], ["RestRate", "R/D Rate"], ["SRate", "S-Rate"]] as const) {
    const raw = (input[key] ?? "").trim();
    if (raw === "") continue;
    const n = Number(raw);
    if (!(n >= 0 && n <= RATE_MAX)) return `${label} must be between 0 and ${RATE_MAX}`;
    set[key] = n.toFixed(2);
  }
  if (Object.keys(set).length === 0) return "Enter a Rate, R/D Rate or S-Rate first";
  return rows.map((r) => ({ ...r, v: { ...r.v, ...set } }));
};

export const DEPT_VOUCHER: DocForm = {
  screen: "dept_vch",
  title: "Dept. Voucher Rate",
  keys: [
    { key: "eff_date", label: "Eff. Date", kind: "date" },
    { key: "dept", label: "Department", kind: "select" },
    { key: "shift", label: "W. Shift", kind: "select" },
  ],
  lines: "free",
  columns: [
    { key: "OcpCode", label: "Occupation", kind: "select", filterBy: "dept", width: 280 },
    rate("Rate", "Rate"), rate("RestRate", "R/D Rate"), ro("WShift", "WShift"), rate("SRate", "S-Rate"),
  ],
  tools: [{
    label: "Apply to all lines",
    inputs: [{ key: "Rate", label: "Rate" }, { key: "RestRate", label: "R/D Rate" }, { key: "SRate", label: "S-Rate" }],
    apply: copyRates,
  }],
  listColumns: [dateCol(), textCol("dept", "DEPT. CODE"), textCol("dept_name", "DEPT. NAME"),
    { field: "shift", headerName: "SHIFT", width: 90 }],
  note:
    "Daily voucher rate per occupation of the department and shift; every line needs a Rate. Fill starts from the " +
    "latest rates of the department and shift. A date earlier than the latest one is not allowed.",
  canDelete: false,
  searchPlaceholder: "Search by department, shift or date (dd-mm-yyyy)",
};

export const EMP_VOUCHER: DocForm = {
  screen: "emp_vch",
  title: "Emp. Voucher Rate - Dept/Occp/Shift Wise",
  keys: [{ key: "eff_date", label: "Eff. Date", kind: "date" }],
  lines: "free",
  columns: [
    { key: "ecode", label: "Employee", kind: "select", width: 280 },
    { key: "DeptCode", label: "Department", kind: "select", width: 200 },
    { key: "OcpCode", label: "Occupation", kind: "select", filterBy: "DeptCode", width: 240 },
    { key: "WShift", label: "Shift", kind: "select", width: 80 },
    num("SpRate", "Sp.Rate", RATE_MAX, -RATE_MAX), rate("RestDayRate", "RestDay Rate"),
    { key: "FinalRate", label: "Final Rate", kind: "calc", calc: (v) => Number(v.SpRate || 0) },
  ],
  listColumns: [dateCol(), countCol(), totalCol("TOTAL FINAL RATE")],
  note:
    "Daily voucher payment of single employees. Final Rate = Sp.Rate. Lines without an employee are not saved. " +
    "A future date, or one earlier than the latest date, is not allowed.",
  newRow: { WShift: "", DeptCode: "", OcpCode: "" },
  canDelete: false,
  searchPlaceholder: "Search by employee or date (dd-mm-yyyy)",
};
