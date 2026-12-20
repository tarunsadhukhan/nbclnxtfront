"use client";

import DocPage from "../_components/DocPage";
import { EMP_VOUCHER } from "../_components/screens";

/** NBJCL Master Data > Emp. Voucher Rate - Dept/Occp/Shift Wise (legacy Smart-Eye Northbrook FrmEmpVchRate_Dept_Ocp). */
export default function EmpVoucherRatePage() {
  return <DocPage form={EMP_VOUCHER} />;
}
