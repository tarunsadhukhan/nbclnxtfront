"use client";
import React, { Suspense } from "react";
import { useParams } from "next/navigation";
import { Box, CircularProgress } from "@mui/material";
import ReportsHubLanding from "@/components/reports/ReportsHubLanding";
import QueryManagerPage from "../_components/QueryManagerPage";

/**
 * NBJCL Query Manager hub and its queries, laid out like NBJCL Reports:
 * /hrms/hrmsreports/queryManager/<category>/<queryId> runs that saved query; anything else (the hub, a
 * category) shows the landing, since categories are menu groups.
 */
function Content() {
  const { slug } = useParams<{ slug?: string[] }>();
  if (!slug || slug.length !== 2 || !/^\d+$/.test(slug[1])) return <ReportsHubLanding title="NBJCL Query Manager" />;
  return <QueryManagerPage queryId={Number(slug[1])} />;
}

export default function NbjclQueryManagerRoute() {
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
