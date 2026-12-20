"use client";

import DocPage from "../_components/DocPage";
import { DEPT_VOUCHER } from "../_components/screens";

/** NBJCL Master Data > Dept. Voucher Rate (legacy Smart-Eye Northbrook FrmDptVchRate_NBJCL). */
export default function DeptVoucherRatePage() {
  return <DocPage form={DEPT_VOUCHER} />;
}
