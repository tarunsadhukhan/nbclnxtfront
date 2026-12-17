"use client";

import StaffPage from "../_components/StaffPage";
import { RATE_FORM } from "../_components/staffForms";

/** Staff > Salary Rate Setup (legacy Smart-Eye Winsome FrmPayOSAL_WIL). */
export default function SalaryRateSetupPage() {
  return <StaffPage form={RATE_FORM} />;
}
