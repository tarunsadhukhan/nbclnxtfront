import type { DocForm } from "./docForms";
import { countCol, dateCol, flag, hours, num, ro, textCol, totalCol } from "./docForms";

/** The screens of the NBJCL Master Data menu (legacy Smart-Eye Northbrook "Master_Data"). */

const daColumns = [ro("OldDA", "Old DA"), num("DA_Amt", "New DA"), hours("DA_HR", "HR")];

export const DA_SETUP: DocForm = {
  screen: "da_setup",
  title: "DA Rate Setup",
  keys: [
    { key: "eff_date", label: "Eff. Date", kind: "date" },
    { key: "category", label: "Category", kind: "select", optional: true },
  ],
  lines: "pick",
  columns: daColumns,
  listColumns: [dateCol(), textCol("category", "CATEGORY"), countCol("EMPLOYEES"), totalCol("TOTAL DA")],
  note:
    "Fill lists every working employee of the category with the DA in force. A rate applies from its date; the wages " +
    "process takes it from Worker Rate Muster, which is updated on save. Entries saved by the old program have no " +
    "category.",
  canDelete: true,
  searchPlaceholder: "Search by category or date (dd-mm-yyyy)",
};

export const DA_UPDATE: DocForm = {
  ...DA_SETUP,
  screen: "da_update",
  title: "DA Rate Update",
  keys: [{ key: "eff_date", label: "W.E.F. Date", kind: "date" }],
  listColumns: [dateCol("eff_date", "W.E.F. DATE"), countCol("EMPLOYEES"), totalCol("TOTAL DA")],
  note:
    "DA of single employees from the W.E.F. date: Add Employee shows the DA in force. Worker Rate Muster is updated " +
    "on save.",
  searchPlaceholder: "Search by date (dd-mm-yyyy)",
};

export const WAGES_RATE: DocForm = {
  screen: "wages",
  title: "Wages Rate Setup",
  keys: [{ key: "eff_date", label: "Eff. Date", kind: "date" }],
  lines: "pick",
  columns: [
    ro("OldBasic", "Old Basic"), num("FBasic", "Basic"), hours("FBasic_HR", "B/HR"), flag("VBasic", "VB"),
    hours("VBasic_HR", "VB/HR"), flag("DA_All", "DA"), flag("NS_All", "NS"), flag("OT_All", "OT"),
    flag("BeamChange_All", "B/C"), flag("Incentive", "Inc."), flag("Extra_All", "Ext"), flag("Oil_All", "Oil"),
    flag("HRA", "HRA"), num("HRA_Rate", "HRA Rate", 100), flag("PF", "PF"), flag("ESI", "ESI"), flag("PTax", "PTax"),
    flag("LWF", "LWF"), flag("Quarter", "Quarter"), flag("HRD", "HRD"),
  ],
  listColumns: [dateCol(), countCol("EMPLOYEES"), totalCol("TOTAL BASIC")],
  note:
    "Add Employee starts from the employee's rate in force. Basic, B/HR and the DA, HRA, HRD, Quarter, PF, ESI and " +
    "PTax flags also go to Worker Rate Muster, which the wages process reads.",
  canDelete: true,
  searchPlaceholder: "Search by date (dd-mm-yyyy)",
};

export const STAFF_SALARY: DocForm = {
  screen: "staff",
  title: "Staff Salary Setup",
  keys: [
    { key: "eff_date", label: "Eff. Date", kind: "date" },
    { key: "group", label: "Location / Grade / Sub Group", kind: "select" },
  ],
  lines: "pick",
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
    dateCol(), textCol("location", "LOCATION"), textCol("grade", "GRADE"), textCol("sub_group", "SUB GROUP"),
    countCol("EMPLOYEES"), totalCol("TOTAL BASIC"),
  ],
  note:
    "Fill lists the active employees of the group with their rate in force. The staff salary process takes each " +
    "employee's latest rate on or before the month end.",
  canDelete: true,
  searchPlaceholder: "Search by group or date (dd-mm-yyyy)",
};

export const PTAX_RATE: DocForm = {
  screen: "ptax",
  title: "PTAX Rate Setup",
  keys: [
    { key: "location", label: "Location", kind: "select" },
    { key: "eff_date", label: "Eff. Date", kind: "date" },
  ],
  lines: "free",
  columns: [num("FRate", "Rate1", 99999999999), num("SRate", "Rate2", 99999999999), num("FRate_HR", "Amt", 999.99)],
  listColumns: [textCol("location", "LOCATION"), dateCol(), countCol("SLABS"), totalCol("HIGHEST TAX")],
  note: "Monthly gross from Rate1 to Rate2 pays Amt. A new date starts from the slabs in force; slabs must not overlap.",
  canDelete: true,
  searchPlaceholder: "Search by location or date (dd-mm-yyyy)",
};

export const WORK_TYPE: DocForm = {
  screen: "work_type",
  title: "Work Type Master",
  keys: [],
  lines: "free",
  columns: [num("SLNO", "SlNo", 999, 1, 1), { key: "WType", label: "Work Type", kind: "text", width: 240 }],
  listColumns: [textCol("name", "MASTER"), countCol("WORK TYPES")],
  note: "A work type used in Work Type Allocation can't be removed.",
  canDelete: false,
  searchPlaceholder: "",
  single: true,
};

export const WORK_ALLOC: DocForm = {
  screen: "work_alloc",
  title: "Work Type Allocation",
  keys: [],
  lines: "free",
  columns: [
    { key: "WTypeId", label: "Work Type", kind: "select", width: 200 },
    { key: "Grade", label: "Grade", kind: "select", width: 220 },
    flag("RestDay", "Rest Day"), flag("Leave", "Leave"),
  ],
  listColumns: [textCol("name", "MASTER"), countCol("ALLOCATIONS")],
  note: "Which work types each grade may be given, and whether they count for rest day and leave.",
  canDelete: false,
  searchPlaceholder: "",
  single: true,
};

export const DEPT_VOUCHER: DocForm = {
  screen: "dept_vch",
  title: "Dept. Voucher Rate",
  keys: [
    { key: "eff_date", label: "Eff. Date", kind: "date" },
    { key: "dept", label: "Department", kind: "select" },
  ],
  lines: "free",
  columns: [
    { key: "OcpCode", label: "Occupation", kind: "select", filterBy: "dept", width: 280 },
    { key: "WShift", label: "W. Shift", kind: "select", width: 90 },
    num("Rate", "Rate"), num("RestRate", "R/D Rate"), num("SRate", "S-Rate"),
  ],
  listColumns: [dateCol(), textCol("dept", "DEPT. CODE"), textCol("dept_name", "DEPT. NAME"),
    countCol("OCCUPATIONS"), totalCol("TOTAL RATE")],
  note: "Daily voucher rate per occupation (and shift) of the department. A new date starts from the rates in force.",
  newRow: { WShift: "" },
  canDelete: true,
  searchPlaceholder: "Search by department or date (dd-mm-yyyy)",
};

export const EMP_VOUCHER: DocForm = {
  screen: "emp_vch",
  title: "Emp. Voucher Rate - Dept/Occp/Shift Wise",
  keys: [{ key: "eff_date", label: "Post Date", kind: "date" }],
  lines: "free",
  columns: [
    { key: "ecode", label: "Employee", kind: "select", width: 280 },
    { key: "DeptCode", label: "Department", kind: "select", width: 200 },
    { key: "OcpCode", label: "Occupation", kind: "select", filterBy: "DeptCode", width: 240 },
    { key: "WShift", label: "Shift", kind: "select", width: 80 },
    num("Rate", "Rate"), num("SpRate", "Sp.Rate", 99999999.99, -99999999.99), num("RestDayRate", "RestDay Rate"),
    { key: "FinalRate", label: "Final Rate", kind: "calc",
      calc: (v) => Number(v.Rate || 0) + Number(v.SpRate || 0) },
  ],
  listColumns: [dateCol("eff_date", "POST DATE"), countCol(), totalCol("TOTAL FINAL RATE")],
  note: "Daily voucher payment of single employees. Final Rate = Rate + Sp.Rate. A future date is not allowed.",
  newRow: { WShift: "A", DeptCode: "", OcpCode: "" },
  canDelete: true,
  searchPlaceholder: "Search by employee or date (dd-mm-yyyy)",
};
