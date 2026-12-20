import type { GridColDef } from "@mui/x-data-grid";
import type { DocForm, DocRow, GridRow, Tool } from "./docForms";
import { countCol, dateCol, flag, hours, num, ro, textCol, totalCol } from "./docForms";

/** NBJCL Master Data screens: DA Rate Setup (FrmDARate), DA Rate Update (FrmDAUpdate), Wages Rate Setup (FrmWagesRate). */

/**
 * Legacy Revise (FrmDARate btnRevise): every line whose HR equals DA Hours gets New DA = Old DA + DA Amt (2 decimals);
 * lines with other hours are left as they are.
 */
export const reviseDA: Tool = {
  label: "Revise",
  inputs: [
    { key: "da_amt", label: "DA Amt (+/-)" },
    { key: "da_hr", label: "DA Hours" },
  ],
  apply: (rows: GridRow[], input: Record<string, string>) => {
    const amt = Number(input.da_amt || 0);
    if (!amt) return "Please Enter DA Amount.";
    const hr = Number(input.da_hr || 0);
    if (!hr) return "Please Enter DA Hours.";
    return rows.map((r) =>
      Number(r.v.DA_HR || 0) === hr
        ? { ...r, v: { ...r.v, DA_Amt: (Math.round((Number(r.v.OldDA || 0) + amt) * 100) / 100).toFixed(2) } }
        : r,
    );
  },
};

export const DA_SETUP: DocForm = {
  screen: "da_setup",
  title: "DA Rate Setup",
  keys: [
    { key: "eff_date", label: "FNE Date", kind: "date" },
    { key: "category", label: "E. Group", kind: "select", optional: true },
  ],
  lines: "pick",
  columns: [ro("OrgECode", "OrgE.Code"), ro("OldDA", "Old DA"), num("DA_Amt", "New DA"), hours("DA_HR", "HR")],
  tools: [reviseDA],
  listColumns: [dateCol("eff_date", "FNE DATE"), textCol("category", "E. GROUP"), countCol("EMPLOYEES"),
    totalCol("TOTAL DA")],
  note:
    "Fill lists every working employee of the E. Group with the DA in force on the FNE Date. Revise adds DA Amt to " +
    "the Old DA of the lines whose HR equals DA Hours. A DA of 0 is allowed; a DA needs its HR. A date earlier than " +
    "the group's latest DA date can't be entered. The wages process takes the DA from Worker Rate Muster, which is " +
    "updated on save. Entries saved by the old program have no E. Group.",
  canDelete: true,
  searchPlaceholder: "Search by E. Group or date (dd-mm-yyyy)",
};

const plainCol = (field: string, headerName: string, width = 130): GridColDef<DocRow> => ({
  field, headerName, width,
});

export const DA_UPDATE: DocForm = {
  screen: "da_update",
  title: "DA Rate Update",
  keys: [
    { key: "eff_date", label: "W.E.F.Date", kind: "date" },
    { key: "employee", label: "Employee", kind: "select" },
  ],
  lines: "free",
  oneLine: true,
  columns: [hours("DA_HR", "DA Hour"), { ...num("DA_Amt", "DA Amt"), required: true }],
  listColumns: [
    dateCol("eff_date", "EFF. DATE"), plainCol("ecode", "E.CODE"), textCol("ename", "E.NAME"),
    { field: "da_amt", headerName: "DA", type: "number", width: 120 },
  ],
  note:
    "DA of one employee from the W.E.F. date. Saving replaces any DA of that employee and date, whichever screen " +
    "made it. DA Hour starts at the Prev DA Hour. Worker Rate Muster is updated on save.",
  canDelete: false,
  searchPlaceholder: "Search by E.Code, name or date (dd-mm-yyyy)",
};

export const WAGES_RATE: DocForm = {
  screen: "wages",
  title: "Wages Rate Setup",
  keys: [{ key: "eff_date", label: "Eff. Date", kind: "date" }],
  lines: "pick",
  columns: [
    num("FBasic", "Basic"), hours("FBasic_HR", "B/HR"), flag("VBasic", "VB"),
    hours("VBasic_HR", "VB/HR"), flag("DA_All", "DA"), flag("NS_All", "NS"), flag("OT_All", "OT"),
    flag("BeamChange_All", "B/C"), flag("Incentive", "Inc."), flag("Extra_All", "Ext"), flag("Oil_All", "Oil"),
    flag("HRA", "HRA"), num("HRA_Rate", "HRA Rate", 100), flag("PF", "PF"), flag("ESI", "ESI"), flag("PTax", "PTax"),
    flag("LWF", "LWF"), flag("Quarter", "Quarter"), flag("HRD", "HRD"),
  ],
  listColumns: [dateCol(), countCol("EMPLOYEES"), totalCol("TOTAL BASIC")],
  note:
    "Add Employee starts from the employee's rate in force. A date earlier than the latest wages date can't be " +
    "entered. Basic, B/HR and the DA, HRA, HRD, Quarter, PF, ESI and PTax flags also go to Worker Rate Muster, which " +
    "the wages process reads.",
  canDelete: true,
  searchPlaceholder: "Search by date (dd-mm-yyyy)",
};
