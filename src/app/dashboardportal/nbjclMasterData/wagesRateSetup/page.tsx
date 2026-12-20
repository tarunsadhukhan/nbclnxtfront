"use client";

import DocPage from "../_components/DocPage";
import { WAGES_RATE } from "../_components/screens";

/** NBJCL Master Data > Wages Rate Setup (legacy Smart-Eye Northbrook FrmWagesRate). */
export default function WagesRateSetupPage() {
  return <DocPage form={WAGES_RATE} />;
}
