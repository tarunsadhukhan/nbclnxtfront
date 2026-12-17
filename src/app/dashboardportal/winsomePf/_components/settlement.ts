/** Types and arithmetic of the Winsome PF settlement (backend: src/hrms/winsomePf.py). */

/** "settle" = PF Settlement page, "pay" = PF Settlement - Payment page. */
export type Mode = "settle" | "pay";

export interface Option {
  value: string;
  label: string;
}
export interface SettleSetup {
  banks: Option[];
  authorisers: Option[];
  wages_upto: string | null;
  salary_upto: string | null;
}
export interface PfLine {
  particulars: string;
  emp: number;
  comp: number;
  vpf: number;
}
/** What the server works out for an employee and date. */
export interface Calc {
  ecode: string;
  ename: string;
  pf_no: string;
  lines: PfLine[];
  loan: number;
  remarks: string;
}
export interface SettlementDoc extends Calc {
  doc_entry: number;
  sett_no: string;
  sett_date: string;
  status: string;
  editable: boolean;
  unreal_loan: number;
  emp_int: number;
  vpf_int: number;
  comp_int: number;
  other_earn: number;
  loan_int: number;
  other_ded: number;
  gross: number;
  ded: number;
  net_pay: number;
  remarks2: string;
  cheque_no: string;
  cheque_date: string;
  ifsc: string;
  bank: string;
  auth_code: string;
  auth_name: string;
}
export interface SettlementRow {
  id: number;
  sett_no: string;
  sett_date: string;
  pf_no: string;
  ecode: string;
  ename: string;
  gross: number;
  ded: number;
  net: number;
  status: string;
  cheque_no: string;
}

export const AMOUNT_KEYS = ["emp_int", "vpf_int", "comp_int", "other_earn", "loan_int", "other_ded"] as const;
export type AmountKey = (typeof AMOUNT_KEYS)[number];
export type Amounts = Record<AmountKey, string>;
export const NO_AMOUNTS: Amounts = {
  emp_int: "", vpf_int: "", comp_int: "", other_earn: "", loan_int: "", other_ded: "",
};

const paise = (n: number | string | undefined) => Math.round(Number(n || 0) * 100);

/** Totals as the server works them out; summed in paise so the rounding to a rupee can't drift. */
export function totals(lines: PfLine[], loan: number, unreal: number, a: Amounts) {
  const sum = (k: "emp" | "comp" | "vpf") => lines.reduce((t, l) => t + paise(l[k]), 0);
  const emp = sum("emp"), comp = sum("comp"), vpf = sum("vpf");
  const balance = emp + comp + vpf;
  const gross = balance + paise(a.emp_int) + paise(a.vpf_int) + paise(a.comp_int) + paise(a.other_earn);
  const ded = paise(loan) + paise(unreal) + paise(a.loan_int) + paise(a.other_ded);
  const payable = gross - ded;
  const net = Math.round(payable / 100);
  return {
    emp: emp / 100, comp: comp / 100, vpf: vpf / 100, balance: balance / 100, gross: gross / 100, ded: ded / 100,
    payable: payable / 100, net, roff: (net * 100 - payable) / 100,
  };
}

export const money = (n: number) =>
  n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const dmy = (iso?: string | null) => (iso ? iso.slice(0, 10).split("-").reverse().join("-") : "-");
