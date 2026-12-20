"use client";

import DocPage from "../_components/DocPage";
import { WORK_TYPE } from "../_components/screens";

/** NBJCL Master Data > Work Type Master (legacy Smart-Eye Northbrook FrmWorkTypeMst). */
export default function WorkTypeMasterPage() {
  return <DocPage form={WORK_TYPE} />;
}
