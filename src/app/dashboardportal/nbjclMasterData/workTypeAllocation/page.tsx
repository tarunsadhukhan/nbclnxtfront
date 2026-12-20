"use client";

import DocPage from "../_components/DocPage";
import { WORK_ALLOC } from "../_components/screens";

/** NBJCL Master Data > Work Type Allocation (legacy Smart-Eye Northbrook FrmWorkTypeAllocation). */
export default function WorkTypeAllocationPage() {
  return <DocPage form={WORK_ALLOC} />;
}
