"use client";

import StaffPage from "../_components/StaffPage";
import { ATTN_FORM } from "../_components/staffForms";

/** Staff > Staff Attendance (legacy Smart-Eye Winsome FrmPayMAtten_WIL). */
export default function StaffAttendancePage() {
  return <StaffPage form={ATTN_FORM} />;
}
