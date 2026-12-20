"use client";

import DocPage from "../_components/DocPage";
import { DA_SETUP } from "../_components/screens";

/** NBJCL Master Data > DA Rate Setup (legacy Smart-Eye Northbrook FrmDARate). */
export default function DaRateSetupPage() {
  return <DocPage form={DA_SETUP} />;
}
