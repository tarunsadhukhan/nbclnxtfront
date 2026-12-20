"use client";

import DocPage from "../_components/DocPage";
import { DA_UPDATE } from "../_components/screens";

/** NBJCL Master Data > DA Rate Update (legacy Smart-Eye Northbrook FrmDAUpdate). */
export default function DaRateUpdatePage() {
  return <DocPage form={DA_UPDATE} />;
}
