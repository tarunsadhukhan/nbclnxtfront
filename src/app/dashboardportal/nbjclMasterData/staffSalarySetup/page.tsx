"use client";

import DocPage from "../_components/DocPage";
import { STAFF_SALARY } from "../_components/screens";

/** NBJCL Master Data > Staff Salary Setup (legacy Smart-Eye Northbrook FrmPayOSAL_NJB). */
export default function StaffSalarySetupPage() {
  return <DocPage form={STAFF_SALARY} />;
}
