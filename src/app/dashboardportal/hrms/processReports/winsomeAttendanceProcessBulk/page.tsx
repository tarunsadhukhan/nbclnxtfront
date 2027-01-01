"use client";
import AttendanceProcessForm from "../_components/AttendanceProcessForm";

/** Winsome Attn_Process for a date range: rebuilds the ATTEN table from approved daily attendance. */
export default function WinsomeAttendanceProcessBulkPage() {
  return <AttendanceProcessForm bulk winsomeAtten />;
}
