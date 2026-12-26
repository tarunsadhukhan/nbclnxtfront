/**
 * What the fields of each SmartEye layout mean in the rows of the portal reports (pyhback
 * src/hrms/nbjclAttendanceReports.py and src/hrms/nbjclreports/*.py), one entry per layout file.
 */
import type { Row, RunInfo, SmartEyeSpec, Value } from "./smartEyeEngine";

const text = (row: Row, key: string) => String(row[key] ?? "").trim();
const num = (row: Row, key: string) => Number(row[key] ?? 0) || 0;
/** A detail row has this key; group headings and totals do not. */
const has =
  (...keys: string[]) =>
  (row: Row) =>
    keys.every((k) => row[k] !== undefined && row[k] !== null);
/** Part of a text before / after its first separator ("01 JUTE" -> "01", "JUTE"). */
const before = (key: string, separator: string) => (row: Row) => text(row, key).split(separator)[0].trim();
const after = (key: string, separator: string) => (row: Row) => text(row, key).split(separator).slice(1).join(separator).trim();
const none = (): Value => "";
const isoDate = (key: string) => (row: Row) => text(row, key).slice(0, 10).split("-").reverse().join("/");
/** Day of the month the period starts on: SmartEye's fortnights are 1-15 and 16-end. */
const firstDay = (run: RunInfo) => Number(run.fromDate.slice(0, 2));
const MONTHS = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"];
const wageMonth: SmartEyeSpec["fields"] = {
  "@WMonth": (_row, run) => MONTHS[Number(run.toDate.slice(3, 5)) - 1] ?? "",
  "@WYear": (_row, run) => run.toDate.slice(6),
};
const mapEach = (count: number, name: (i: number) => string, key: (i: number) => string) =>
  Object.fromEntries(Array.from({ length: count }, (_, i) => [name(i), key(i)]));
const two = (n: number) => String(n).padStart(2, "0");
/** Columns of a fortnight page. */
export const FORTNIGHT_COLUMNS = 16;

const grade = (row: Row) => `${text(row, "Grade")} / ${text(row, "SubGroup")}`;
const employee = { ECode: "ECode", EName: "EName" };
const worker = { ECode: "ecode", EName: "ename", CardNo: "card" };

const HANDS = {
  PERMANENT_DUTY: "duty",
  PERMANENT_OT: "ot",
  PERMANENT_VOUCHER: "voucher",
  PERMANENT_OTHER: "other",
  OUTSIDER: "outsider",
  CONTRACTOR: "contractor",
  RETIRE: "retire",
  OTHERS: "others",
  "@RowTotal": "total",
};

const LOAN = { OpLoan: "op", Loan: "loan", RepayLoan: "repay", DedLoan: "ded", BalLoan: "bal", "@F_Employee": "emp" };
const LOAN_INTEREST = { OpInt: "op_int", LoanInt: "loan_int", RepayInt: "repay_int", DedInt: "ded_int", BalInt: "bal_int" };

/** Attendance, earnings and deductions of the staff summaries (salary.py SUMMARY). */
const SUMMARY = {
  Hands: "hands", WDay: "wday", AdjDay: "adj_day", Holiday: "holiday", CLDay: "cl_day", PLDay: "pl_day", SLDay: "sl_day",
  STL_Days: "stl_days", OT_HR: "ot_hr", NS_HR: "ns_hr", PF_Gross: "pf_gross", "@PFGross": "pf_gross", FBasic_Amt: "basic",
  DA_Amt: "da", Holiday_Amt: "holiday_amt", NS_Amt: "ns_amt", STL_Amt: "stl_amt", HRA_Amt: "hra", OT_Amt: "ot_amt",
  PFEarnAdj: "pf_adj", NPFEarnAdj: "npf_adj", Spl_All_Amt: "spl", Incentive_Amt: "incentive", MiscEarn: "misc_earn",
  OthAll: "oth_all", FuelAmt: "fuel", Mobile_Amt: "mobile", Tiffin_Amt: "tiffin", MedAmt: "med", LTAAmt: "lta",
  Washing_Amt: "washing", Adhoc: "adhoc", Conv_Amt: "conv", Wages_Gross: "gross", PFEmployee: "pf", ESI_Amt: "esi",
  PTax_Amt: "ptax", LWF_Amt: "lwf", PFLoanCap: "pf_loan", PFLoanInt: "pf_int", STLAdv: "stl_adv", PujaAdv: "puja_adv",
  Advance: "advance", SplAdvance: "spl_adv", LIC: "lic", LIP: "lip", Mess: "mess", ITaxAmt: "itax", TDSAmt: "tds",
  Electricity: "elec", OtherDeduction: "other_ded", TotalDeduction: "total_ded", ROff: "roff", NetPayable: "net",
  SubGroup: "SubGroup",
  "@OPF": (row: Row) => (row.OPF === "Y" ? "PF" : "NPF"),
};

/** Staff PF statements (salary.py PF_COLS). */
const PF_STATEMENT = {
  ...employee,
  ...wageMonth,
  CardNo: "CardNo", PFNo: "PFNo", PF_Gross: "pf_gross", PFEmployee: "pfc", C_PF: "c_pfc", Pension: "pension", FPF_Pension: "c_pnc",
  COC: "coc", PF_Employer: "c_coc", C_COC: "c_coc", Advance: "advance", AdvBal: "adv_bal", AdvanceBal: "adv_bal", SetAdv: "set_adv",
  SetBal: "set_bal", STL_HR: "stl_hr", NRADate: "nra_date", PNMember: "pn_member", PFAmt1: "pf_amt1", PFC1: "pfc1", PNC1: "pnc1",
  COC1: "coc1", PFAmt2: "pf_amt2", PFC2: "pfc2", PNC2: "pnc2", COC2: "coc2",
};

const statement = (fields: SmartEyeSpec["fields"], detail = has("ename")): SmartEyeSpec => ({ fields: { ...worker, ...fields }, isDetail: detail });

export const SMART_EYE_SPECS: Record<string, SmartEyeSpec> = {
  AttendanceWokTypeWiseDetails_NJB: {
    isDetail: has("ename"),
    fields: {
      ...worker, ...HANDS, WTime: "time", Mch1_Code: "machine", WShift: "wshift", WDate: isoDate("wdate"), WUnit: () => "01",
      "@UnitDateShift": "k_ds", "@DeptCodeName": "k_dept", Designation: "k_desig",
    },
  },
  AttendanceRegisterFortNightWise_NJB: {
    isDetail: has("ename"),
    fields: {
      ...worker, WorkType: "work_type", ETotal: "total", WUnit: "unit",
      DeptCode: before("k_dept", " "), DeptName: after("k_dept", " "),
      ...mapEach(FORTNIGHT_COLUMNS, (i) => String(16 + i), (i) => `d${i}`),
      ...Object.fromEntries(
        Array.from({ length: FORTNIGHT_COLUMNS }, (_, i) => [
          `@D${i + 1}`,
          (row: Row, run: RunInfo) => (row[`d${i}`] === undefined ? "" : two(firstDay(run) + i)),
        ]),
      ),
      "@HeaderParam": (_row, run) => (run.extra ? `SHIFT : ${run.extra}` : ""),
    },
  },
  AttendanceRegisterFortNightShiftWise_NJB: {
    isDetail: has("ename"),
    fields: {
      ...worker, TotalHrs: "total", WorkType: "work_type", WShift: after("k_shift", ":"), "@Department": "k_dept",
      "@HeaderParam": (_row, run) => `WORK TYPE : ALL${run.extra ? `\nSHIFT :${run.extra}` : ""}`,
    },
  },
  WorkerRollRegister_NJB: {
    isDetail: has("ename"),
    ints: ["@TotW_Day"],
    fields: {
      ...worker, ESINo: "esi", WShift: "wshift", DeptCode: "dept_code", DeptName: "dept_name", OcpCode: "ocp_code", OcpName: "ocp_name",
      "@G_Shift_Dept": "k_sd", ...mapEach(FORTNIGHT_COLUMNS, (i) => `D${two(i + 1)}`, (i) => `d${i}`), "@TotW_Day": "work_day",
      "@TotW_HR": "work_hr", NS_HR: "ns_hr", HolD_HR: "fest_hr", Lost_HR: none, RateCode: none, Qnty: none, Quality: none, Advance: none,
      Rate_Type: "cat", Rate: "rate",
    },
    // the days of the other fortnight are not printed: section 5 has the headings 01-15, section 6 16-31
    hideSection: (index, _row, run) => (firstDay(run) > 15 ? index === 5 : index === 6),
  },
  AttendanceRegisterManual_NJB: {
    isDetail: has("ename"),
    fields: {
      emp_code: "ecode", EName: "ename", WShift: "wshift", dept_code: "dept_code", ocp_code: "ocp_code", WUnit: "unit",
      Shift_HR: "shift_hr", GatePass_HR: "gp_hr", Work_HR: "work_hr", WDate: "k_date", "?UnitCode": () => "01",
      "?Shift": (_row, run) => run.extra,
    },
    hideObject: (_row, run) => !run.extra,
  },
  GatePassRegister_NJB: {
    isDetail: has("ename"),
    fields: {
      emp_code: "ecode", EName: "ename", WShift: "wshift", dept_code: "dept_code", ocp_code: "ocp_code", WUnit: "unit",
      Shift_HR: "shift_hr", GatePass_HR: "gp_hr", Work_HR: "work_hr", WDate: "k_date",
    },
  },
  DepartmentwiseSummary_NJB: {
    isDetail: has("k_ds", "dept"),
    fields: {
      ...HANDS, WUnit: () => "01", UnitName: () => "01", WDate: isoDate("wdate"), WShift: "wshift", "@DeptCodeName": "dept", Designation: none,
      "@RowTotal_Spell": (row) => num(row, "total") * (Math.round((num(row, "spell_hr") / 8) * 1000) / 1000),
      "@RawTotal_Spell_lbl": (row, run) => {
        const hands = run.rows
          .filter((r) => r.wdate === row.wdate && r.wshift === row.wshift)
          .reduce((sum, r) => sum + num(r, "total"), 0);
        return `${hands.toFixed(2)} X ${num(row, "spell_hr").toFixed(2)} / 8.00 =`;
      },
    },
  },
  OccupationWiseSummary_NJB: {
    isDetail: has("k_dept", "desig"),
    fields: {
      MILLWORKMENDUTY: "duty", MILLWORKMENOT: "ot", MILLWORKMENVOUCHER: "voucher", OUTSIDER: "outsider", CONTRACTOR: "contractor",
      OTHERS: "others", "@Total": "total", OcpName: "desig", OcpCode: "ocp_code", DeptCode: before("k_dept", " "),
      DeptName: after("k_dept", " "), "?Shift": (_row, run) => run.extra || "ALL",
    },
  },
  AttendanceTimeReport_NBJCL: {
    isDetail: has("ename"),
    fields: {
      ...worker, DeptName: "dept", WTime: "time", work_type: "work_type", Work_HR: "work_hr", DeviceID: after("k_user", "DEVICE ID :"),
      UserID: (row) => /USER ID :(.*?)DEVICE ID/.exec(text(row, "k_user"))?.[1].trim() ?? "", "?Shift": (_row, run) => run.extra || "ALL",
    },
  },
  DepttWiseOcpWiseHandsSummary_NJB: {
    isDetail: has("k_dept", "desig"),
    fields: {
      Worker_A: "a", Worker_B: "b", Worker_C: "c", Worker_Total: "total", OcpCode: "ocp_code", OcpName: "desig", "@Dept": "k_dept",
      EType: none, MDept: none,
    },
  },
  RegisteredEmployeeDetails_NJB: statement({ CreatedDate: "regd" }),
  PendingForRegistrationSummary_NJB: {
    isDetail: (row) => row.subgroup !== undefined,
    ints: ["TotalWorker", "Regd", "Pending"],
    fields: { Grade: "grade", SubGroup: "subgroup", TotalWorker: "total", Regd: "regd", Pending: "pending" },
  },
  PendingForRegistrationDetails_NJB: statement({ Grade: "grade", SubGroup: "subgroup" }),
  RegisteredEmployeeUserWiseDateWise_NJB: statement({ userid: "grp", CreatedDate: "regd", emp_code: "ecode", emp_name: "ename", $rec: "sl" }),
  LWFStatement_NJB: statement({ LWFAmt: "lwf" }),
  PensionBalStatement_NJB: statement({ ECode: "grp", PensionAmt: "pension" }),
  PFCont_AdvBalStatement_NJB: {
    isDetail: has("ename"),
    ints: ["Pensioner"],
    fields: {
      ...worker, PFNo: "pfno", "@PFGroup": "k_pf", PF_Gross: "pf_gross", PFC: "pfc", C_PFC: "c_pfc", PNC: "pnc", C_PNC: "c_pnc", COC: "coc",
      C_COC: "c_coc", ADV_R: "adv_r", ADV_BAL: "adv_bal", SET_ADV_G: "set_g", SET_ADV_BAL: "set_bal", STL: "stl", Pensioner: "pensioner",
    },
  },
  RecordOnStatement_NJB: statement({
    WDeptCode: "wdept", WShift: "wshift", Work_HR: "work_hr", Holiday_HR: "hol_hr", STL_HR: "stl_hr", STL_Amt: "stl_amt", ROff: "roff",
    NetPayable: "net",
  }),
  WorkerDailyPaySheet_NJB: {
    isDetail: has("ename"),
    ints: ["SL"],
    fields: {
      ...worker, SL: "sl", Grade: "grade", OcpCode: "ocp", Rate: "rate", TotalHrs: "hrs", NetPay: "net", "?Shift": (_row, run) => run.extra || "ALL",
    },
  },
  DeptWiseList_OT_NJB: statement({
    Dept_Code: before("k_dept", " - "), Dept_Name: after("k_dept", " - "), Work_HR: "work_hr", Work_Day: "work_day", PFGross: "pf_gross",
    OtherEarn: "other", TotalEarn: "total", Advance: "advance", ROff: "roff", NetPay: "net",
  }),

  PFLoanRegisterFortnight_NJB: { isDetail: has("k_emp", "date"), fields: { ...LOAN, ...LOAN_INTEREST, "@F_Employee": "k_emp", DocDate: "date" } },
  PFNRLoanRegisterSummary_NJB: { isDetail: has("sanction"), fields: { ...LOAN, LoanSanction: "sanction", LoanDate: "ld" } },
  PFNRLoanRegisterWorker_NJB: {
    isDetail: has("k_emp", "date"),
    fields: { ...LOAN, "@F_Employee": "k_emp", DocDate: "date", "?ECode": (_row, run) => run.extra },
  },
  AdvanceRegisterSummary_NJB: { isDetail: has("ecode", "emp"), fields: LOAN },
  AdvanceRegisterFortnight_NJB: { isDetail: has("k_emp", "date"), fields: { ...LOAN, "@F_Employee": "k_emp", DocDate: "date" } },
  SpecialAdvanceList_NJB: statement({ SpAdvGiven: "given", SpAdvTaken: "taken", SpAdvBal: "bal" }),
  WagesAdvanceList_NJB: statement({ WgAdvGiven: "given", WgAdvTaken: "taken", WgAdvBal: "bal" }),
  PFLoanRegisterSummary_NJB_2: {
    isDetail: has("sanction"),
    fields: {
      OpLoan: "op_loan", Loan: "loan", RepayLoan: "repay_loan", DedLoan: "ded_loan", BalLoan: "bal_loan", ...LOAN_INTEREST, "@F_Employee": "emp",
      LoanSanction: "sanction", LoanDate: "loan_date",
    },
  },

  SalarySlip_Clerk2_NJB: {
    isDetail: has("EName"),
    fields: {
      ...employee, ...wageMonth, "@Grade_SubGroup": "grp", "@SlipNo": (row) => `Slip No :${text(row, "slip")}`, CardNo: "CardNo", ESINo: "ESINo",
      UAN: "UAN", PMode: "PMode", SubGroup: "SubGroup", AccNo: "AccNo", IFSC: "IFSC", OFBasic: "of_basic", ODA_Rate: "oda_rate",
      "@PayableDays": "payable_days", STLDays: "stl_days", PLDays: "pl_days", PLBal: "pl_bal", Fes_HR: "fes_hr", NS_HR: "ns_hr", OT_HR: "ot_hr",
      FBasic_Amt: "basic", DA_Amt: "da", NS_Amt: "ns_amt", OT_Amt: "ot_amt", HRA_Amt: "hra", PFEarnAdj: "pf_adj", MiscEarn: "misc_earn",
      NPFEarnAdj: "npf_adj", Wages_Gross: "gross", PFEmployee: "pf", ESI_Amt: "esi", PTax_Amt: "ptax", LWF_Amt: "lwf", LIP: "lip",
      HRDeduction: "hrd", PFLoanInt: "pf_int", PFLoanCap: "pf_loan", OtherDeduction: "other_ded", STLAdv: "stl_adv", PujaAdv: "puja_adv",
      Advance: "advance", TotalDeduction: "total_ded", YTD_BNSGrs: "ytd_bns", YTD_PFGross: "ytd_pf_gross", YTD_PFEmployee: "ytd_pfc",
      YTD_Days: "ytd_days", PFLoanBal: "pf_loan_bal", PFIntBal: "pf_int_bal", CPnc: "c_pnc", CumCC: "cum_cc", NetPayable: "net",
    },
    hideObject: (row) => !text(row, "AccNo"),
  },
  SalarySlip_Staff_NJB: {
    isDetail: has("EName"),
    fields: {
      ...wageMonth, "@Grade_SubGroup": grade, "@SlipNo": (row) => `Slip No :${text(row, "slip")}`, CompAdd: none, PPFNo: none, AmtInWords: "words",
    },
  },
  LeaveBalStatement_NJB: { isDetail: has("EName"), fields: { "@GrpGradeSubGroup": grade } },
  SalarySummaryDept_NJB: {
    isDetail: has("SubGroup"),
    ints: ["Hands"],
    fields: { ...SUMMARY, ...wageMonth, "@DeptSubGrpPF": (row) => `${text(row, "dept")}/${text(row, "sub")}`, DeptCode: "DeptCode", DeptName: "DeptName" },
  },
  SalarySummaryGrand_NJB: {
    isDetail: has("SubGroup"),
    ints: ["Hands", "PFMember", "PNMember", "ESIMember"],
    totalOnOwnPage: true,
    fields: {
      ...SUMMARY, ...wageMonth, "@DeptSubGrpPF": "sub", "@HeaderParameter": none, PFMember: "pf_members", PFGross: "pf_member_gross",
      PFCont: "pf_cont", PNMember: "pn_members", PNGross: "pn_gross", PNCont: "pn_cont", COCCont: "coc_cont", ESIMember: "esi_members",
      ESIGross: "esi_gross", ESICont: "esi_cont",
    },
  },
  IncomeTaxStatement_NJB: { isDetail: has("EName"), fields: { ...wageMonth, "@GrpGradeSubGroup": grade, ITaxAmt: "amt" } },
  LIPRecoStatement_NJB: { isDetail: has("EName"), fields: { ...wageMonth, "@GrpGradeSubGroup": grade, LIP: "amt" } },
  LWFStatement_FormD_NJB: {
    isDetail: has("ECode"),
    ints: ["@EmpCount"],
    fields: {
      ...wageMonth, LWF_Amt: "lwf", "?From_Admin": none, "?Address": none, "@CodeNo": () => "ONI303433", "@ForMM": (_row, run) => run.toDate,
      "@EmpCount": (_row, run) => run.rows.length, "@LWFAmt": (_row, run) => run.rows.reduce((s, r) => s + num(r, "lwf"), 0),
      // employer's share: Rs. 15 per employee
      "@LWFAmt2": (_row, run) => run.rows.length * 15,
      "@LWFTotal": (_row, run) => run.rows.reduce((s, r) => s + num(r, "lwf") + 15, 0),
      "@TotAmt": (_row, run) => run.rows.reduce((s, r) => s + num(r, "lwf") + 15, 0), "@TotAmtWd": "words", "@Place": () => "Champdany",
      "@Dated": none,
    },
  },
  PFC_Adv_Statement_NJB: {
    isDetail: has("EName"),
    ints: ["PNMember"],
    fields: { ...PF_STATEMENT, "@GrpGradeSubGroup": (row) => `     ${grade(row)} / ${text(row, "EGroup")}` },
  },
  PFC_LoanBal_Statement_NJB: {
    isDetail: has("EName"),
    ints: ["PNMember"],
    fields: { ...PF_STATEMENT, "@GrpGradeSubGroup": (row) => `     ${grade(row)}` },
  },
  PTaxRegister_NJB: {
    isDetail: has("r1"),
    ints: ["Worker_H", "Monthly_H", "Officer_H", "HO_H", "Total_H"],
    fields: {
      ...wageMonth, R1: "r1", R2: "r2", Rate: "rate",
      ...Object.fromEntries(
        ["Worker", "Monthly", "Officer", "HO", "Total"].flatMap((g) => ["H", "A"].map((m) => [`${g}_${m}`, `${g}_${m}`.toLowerCase()])),
      ),
    },
  },
  BonusSlip_Staff_NJB: { isDetail: has("ECode"), fields: {} },

  PayOPWG_NJB: {
    isDetail: has("ename"),
    ints: ["SlNo"],
    fields: {
      ...worker, Rate: "rate", PaidAmt: "paid", Work_HR: "work_hr", Designation: "desig", SlNo: "slno", WShift: after("k_shift", ":"),
      DeptName: (row) => text(row, "k_dept").replace(/\s*\[[^\]]*\]$/, ""), "@G3": "k_shift", "@G1": "k_dept", "@G2": "desig",
    },
  },
  OutSiderPaymentDtl_NJB: {
    isDetail: has("ename"),
    fields: {
      ...worker, Designation: "desig", work_hr: "work_hr", Paid_Amt: "paid", EffDate: isoDate("wdate"), "@Department": "k_dept",
      "@HeaderParameter": (_row, run) => (run.extra ? `Dept - ${run.extra}` : ""),
    },
  },
  NonWorkingList_NJB: statement({ EGroup: "egroup", LWFN: "lwfn", Work_Day: "work_day", FDate: (_row, run) => `01/01/${run.toDate.slice(6)}` }),

  PayPFTranDTL_NBJCL: {
    isDetail: has("k_pf", "month"),
    fields: { MName: "month", "@HeaderParam": none, "@IntRate": none },
    hideObject: (row) => !text(row, "DoJ"),
  },
  PF_EmpWiseMonthWise_NBJCL: {
    isDetail: has("k_pf", "TType"),
    ints: ["SlNo"],
    fields: { "@TType": "grp", "@Emp": "PF_Emp", "@Comp": "PF_Comp", Remarks: none },
    boldRow: (row) => row.P === 1 || row.P === 3,
    // section 6 is the full line (B/F, months, sub total), 7 the net line (C/B, interest, C/F), 9 the rule under
    // everything but a month
    hideSection: (index, row) => (index === 6 ? num(row, "P") > 3 : index === 7 ? num(row, "P") < 4 : index === 9 && num(row, "P") === 2),
  },
  PF_EmpWiseStatementSumm_NBJCL: {
    isDetail: has("PFNo", "lbl"),
    ints: ["SlNo"],
    fields: { Lbl: "lbl", OWN: "own", COMP: "comp", VOL: "vol", Total: "total", "@IntRate": "IntRate" },
    boldRow: (row) => /^[17]\./.test(text(row, "lbl")),
  },
};
