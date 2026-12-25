"use client";
import React, { Suspense } from "react";
import { useParams } from "next/navigation";
import { Box, CircularProgress } from "@mui/material";
import ReportsHubLanding from "@/components/reports/ReportsHubLanding";
import NbjclReportView from "../../nbjclreports/_components/NbjclReportView";
import {
  fetchWinsomeReport,
  fetchWinsomeReportInputs,
  fetchWinsomeReportsSetup,
  saveWinsomeReportInputs,
} from "@/utils/nbjclReportService";

/**
 * Winsome Reports (ports of the legacy Winsome Smart-Eye reports): /hrms/winsomereports/<group>/<report>
 * is the backend registry key "<group>/<report>"; anything else shows the hub landing.
 */
/** "Export to PDF" of these reports prints a legacy layout: the Crystal wages pay sheets, slips and department summaries, and the staff salary slip. */
const SLIP_LAYOUTS = {
  "wages/wagesPaysheet": "paysheet",
  "wages/wagesPaysheetOt": "paysheetOt",
  "wages/wagesPayslip": "wages",
  "wages/wagesPayslipOt": "ot",
  "wages/departmentWiseWagesSummary": "deptSummary",
  "wages/departmentWiseWagesSummaryOt": "deptSummaryOt",
  "staffCheckList/salarySlip": "staff",
} as const;

function Content() {
  const { slug } = useParams<{ slug?: string[] }>();
  if (!slug || slug.length !== 2) return <ReportsHubLanding title="Winsome Reports" />;
  return (
    <NbjclReportView
      reportKey={slug.join("/")}
      loadSetup={fetchWinsomeReportsSetup}
      loadReport={fetchWinsomeReport}
      hubTitle="Winsome Reports"
      slipLayouts={SLIP_LAYOUTS}
      loadInputs={fetchWinsomeReportInputs}
      saveInputs={saveWinsomeReportInputs}
    />
  );
}

export default function WinsomeReportsPage() {
  return (
    <Suspense
      fallback={
        <Box sx={{ display: "flex", justifyContent: "center", p: 4 }}>
          <CircularProgress />
        </Box>
      }
    >
      <Content />
    </Suspense>
  );
}
