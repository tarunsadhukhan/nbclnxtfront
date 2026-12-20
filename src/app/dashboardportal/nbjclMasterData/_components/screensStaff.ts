import type { DocForm, GridRow } from "./docForms";
import { countCol, dateCol, flag, hours, num, ro, textCol, totalCol } from "./docForms";

/** NBJCL Master Data screens: Staff Salary Setup (legacy FrmPayOSAL_NJB), PTAX Rate Setup (legacy FrmPTaxRate). */

const val = (x: string | undefined) => Number(x || 0) || 0;
const fix2 = (x: number) => x.toFixed(2);

/**
 * Legacy btnRevise_Click: rows with Old Basic > 0 get Basic = Old Basic + Basic Amt (+/-) and Basic/HR = Basic Hours
 * (blank = 0); other rows get Basic = Old Basic. The same for DA.
 */
function revise(rows: GridRow[], input: Record<string, string>): GridRow[] {
  return rows.map((r) => {
    const v = { ...r.v };
    const oldBasic = val(v.OldBasic);
    if (oldBasic > 0) {
      v.BasicAmt = fix2(oldBasic + val(input.basicAmt));
      v.BasicHR = fix2(val(input.basicHr));
    } else v.BasicAmt = fix2(oldBasic);
    const oldDA = val(v.OldDA);
    if (oldDA > 0) {
      v.DAAmt = fix2(oldDA + val(input.daAmt));
      v.DAHR = fix2(val(input.daHr));
    } else v.DAAmt = fix2(oldDA);
    return { ...r, v };
  });
}

export const STAFF_SALARY: DocForm = {
  screen: "staff",
  title: "Staff Salary Setup",
  // legacy header order: Location (login location), Grade, Sub Group, Eff. Date
  keys: [
    { key: "location", label: "Location", kind: "select", optional: true, default: "FACTORY" },
    { key: "grade", label: "Grade", kind: "select" },
    { key: "sub_group", label: "Sub Group", kind: "select", filterBy: "grade" },
    { key: "eff_date", label: "Eff. Date", kind: "date" },
  ],
  lines: "pick",
  tools: [
    {
      label: "Revise",
      inputs: [
        { key: "basicAmt", label: "Basic Amt (+/-)" },
        { key: "basicHr", label: "Basic Hours" },
        { key: "daAmt", label: "DA Amt (+/-)" },
        { key: "daHr", label: "DA Hours" },
      ],
      apply: revise,
    },
  ],
  columns: [
    ro("OldBasic", "Old Basic"), num("BasicAmt", "Basic"), hours("BasicHR", "Basic/HR"), ro("OldDA", "Old DA"),
    num("DAAmt", "DA"), hours("DAHR", "DA/HR"), flag("HRA", "HRA"), num("HRARate", "HRA Rate", 100),
    flag("Gas", "Gas"), num("GasAmt", "GasAmt"), flag("Coal", "Coal"), hours("CoalDays", "CoalDays"),
    num("CoalRate", "CoalRate"), flag("Washing", "Washing"), num("WashingAmt", "WashingAmt"),
    flag("Conveyance", "Conv."), num("ConveyanceAmt", "Conv.Amt"), flag("Mobile", "Mobile"),
    num("MobileAmt", "MobileAmt"), flag("Fooding", "Fooding"), num("FoodingAmt", "FoodingAmt"),
    flag("Special", "Special"), num("SpecialAmt", "SpecialAmt"), flag("TA", "TA"), flag("NightAllow", "NightAllow"),
    flag("OTAllow", "OTAllow"), num("OTRate", "OTRate"), hours("OTHR", "OTHR"), flag("LTA", "LTA"),
    flag("Leave", "Leave"), flag("Bonus", "Bonus"), flag("PF", "PF"), flag("ESI", "ESI"), flag("PTax", "PTax"),
    flag("TDS", "TDS"), flag("ITAX", "ITAX"), flag("HRD", "HRD"), flag("ELEC", "ELEC"), flag("LIC", "LIC"),
    num("LICAmt", "LICAmt"), flag("LIP", "LIP"), num("LIPAmt", "LIPAmt"),
  ],
  listColumns: [
    dateCol(), textCol("grade", "GRADE"), textCol("sub_group", "SUB GROUP"), textCol("location", "LOCATION"),
    countCol("EMPLOYEES"), totalCol("TOTAL BASIC"),
  ],
  note:
    "Fill lists the active employees of the group that already have a salary rate, with the rate in force (NJB " +
    "STAFF: OTHR = days of the month x 8). Revise changes Basic / DA of the lines with an Old value. On save, an " +
    "amount whose flag is not ticked is cleared. The staff salary process takes each employee's latest rate on or " +
    "before the month end.",
  canDelete: true,
  searchPlaceholder: "Search by group or date (dd-mm-yyyy)",
};

export const PTAX_RATE: DocForm = {
  screen: "ptax",
  title: "PTAX Rate Setup",
  keys: [
    { key: "location", label: "Location", kind: "select", optional: true, default: "FACTORY" },
    { key: "eff_date", label: "Eff. Date", kind: "date" },
  ],
  lines: "free",
  columns: [num("FRate", "Rate1", 99999999999), num("SRate", "Rate2", 99999999999), num("FRate_HR", "Amt", 999.99)],
  listColumns: [textCol("location", "LOCATION"), dateCol(), countCol("SLABS"), totalCol("HIGHEST TAX")],
  note:
    "Monthly gross from Rate1 to Rate2 pays Amt. Fill copies the slabs of the latest date. Rate1 and Rate2 can't be " +
    "0; only the lowest slab may have Amt 0. Slabs must not overlap. A date earlier than the latest is refused.",
  canDelete: true,
  searchPlaceholder: "Search by location or date (dd-mm-yyyy)",
};
