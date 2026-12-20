"use client";

import DocPage from "../_components/DocPage";
import { PTAX_RATE } from "../_components/screens";

/** NBJCL Master Data > PTAX Rate Setup (legacy Smart-Eye Northbrook FrmPTaxRate). */
export default function PtaxRateSetupPage() {
  return <DocPage form={PTAX_RATE} />;
}
