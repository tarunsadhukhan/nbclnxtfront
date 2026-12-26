"use client";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Box, Button, CircularProgress, TextField, Typography } from "@mui/material";
import { GridColDef } from "@mui/x-data-grid";
import ReportPanel, { type ReportFilters } from "@/components/reports/ReportPanel";
import ReportsHubLanding from "@/components/reports/ReportsHubLanding";
import { numCol } from "@/components/reports/ReportGrid";
import { useReportBranches } from "@/components/reports/useReportBranches";
import { yesterdayIso } from "@/components/reports/reportDates";
import type { ReportColumnGroup } from "@/components/reports/columnGroups";
import { useSidebarContext } from "@/components/dashboard/sidebarContext";
import { FORTNIGHT_MAX_DAYS, periodDays } from "./nbjclFortnightMergePdf";
import { FORTNIGHT_LAYOUTS } from "./smartEye/smartEyeLayouts";
import type { PayslipLayout } from "./winsomePayslipPdf";
import type {
  NbjclReportColumn,
  NbjclReportDownload,
  NbjclReportMeta,
  NbjclReportResult,
  NbjclReportRow,
} from "@/utils/nbjclReportService";

/** Above this many rows the report pages instead of rendering one long table. */
const SCROLL_ROW_LIMIT = 2500;

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Default period: the last ended fortnight (1-15 / 16-end), the last ended month, the
 * current / last ended financial year (April-March), or yesterday. */
function defaultPeriod(span: NbjclReportMeta["span"]): { from: string; to: string } {
  const now = new Date();
  if (span === "thisYear" || span === "lastYear") {
    const start = now.getFullYear() - (now.getMonth() < 3 ? 1 : 0) - (span === "lastYear" ? 1 : 0);
    return { from: `${start}-04-01`, to: `${start + 1}-03-31` };
  }
  if (span === "month") {
    return { from: iso(new Date(now.getFullYear(), now.getMonth() - 1, 1)), to: iso(new Date(now.getFullYear(), now.getMonth(), 0)) };
  }
  if (span === "fortnight") {
    if (now.getDate() > 15) {
      return { from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to: iso(new Date(now.getFullYear(), now.getMonth(), 15)) };
    }
    return { from: iso(new Date(now.getFullYear(), now.getMonth() - 1, 16)), to: iso(new Date(now.getFullYear(), now.getMonth(), 0)) };
  }
  const y = yesterdayIso();
  return { from: y, to: y };
}

const toGridColumns = (cols: NbjclReportColumn[]): GridColDef<NbjclReportRow>[] =>
  cols.map((c) => {
    const col: GridColDef<NbjclReportRow> =
      c.type === "number"
        ? numCol<NbjclReportRow>(c.field, c.headerName, c.width, c.decimals ?? 2)
        : { field: c.field, headerName: c.headerName, width: c.width, sortable: false };
    return c.align ? { ...col, align: c.align, headerAlign: c.align } : col;
  });

/** Saved / used figures -> the text of the input boxes (empty for none). */
const toInputText = (v: Record<string, number | null>): Record<string, string> =>
  Object.fromEntries(Object.entries(v).map(([k, n]) => [k, n == null ? "" : String(n)]));

/** Adjacent columns sharing a `group` -> one merged heading above them. */
const toColumnGroups = (cols: NbjclReportColumn[]): ReportColumnGroup[] => {
  const groups: ReportColumnGroup[] = [];
  let prev: string | undefined;
  for (const c of cols) {
    if (c.group && c.group === prev) groups[groups.length - 1].fields.push(c.field);
    else if (c.group) groups.push({ headerName: c.group, fields: [c.field] });
    prev = c.group;
  }
  return groups;
};

interface NbjclReportViewProps {
  /** Report key the setup is keyed by (attendance: "<report>", other groups: "<group>/<report>"). */
  reportKey: string;
  loadSetup: (branchId: number) => Promise<Record<string, NbjclReportMeta>>;
  loadReport: (p: {
    report: string;
    branchId: number;
    dateFrom: string;
    dateTo: string;
    extra: string;
    inputs?: Record<string, string>;
    filters?: Record<string, string>;
  }) => Promise<NbjclReportResult>;
  /** Heading of the hub landing shown for an unknown key. */
  hubTitle?: string;
  /** Report key -> legacy print layout: "Export to PDF" draws that layout instead of the grid. */
  slipLayouts?: Record<string, PayslipLayout | "staff" | "paysheet" | "paysheetOt" | "deptSummary" | "deptSummaryOt" | "wagesRegister" | "absentingList" | "fortnightMerge" | "leaveRegister" | "loanPfStatement" | "pfLoanWorker" | "wagesDeptSummary" | "ptaxStatement" | "stlChecklist" | "stlPaymentChecklist" | "pfLoanSummary" | "advanceWorker" | "advanceStaff" | "outsiderSummary">;
  /** Report key -> SmartEye page layout (smartEye/layouts) its PDF is drawn in. */
  smartEyeLayouts?: Record<string, string>;
  /** Saved figures of a report's typed inputs for a date, to fill the boxes when the date changes. */
  loadInputs?: (report: string, branchId: number, dateTo: string) => Promise<Record<string, number | null>>;
  /** Saves the typed figures of a date (the "Save figures" button). */
  saveInputs?: (
    report: string,
    branchId: number,
    dateTo: string,
    inputs: Record<string, string>,
  ) => Promise<{ data: Record<string, number | null>; message: string }>;
}

/**
 * One page for every ported NBJCL report: the backend describes each report's dates and filter and returns
 * rows already laid out with group headers and totals (and, for pay slips, a text file to download).
 * An unknown key shows the reports hub.
 */
export default function NbjclReportView({
  reportKey,
  loadSetup,
  loadReport,
  hubTitle = "NBJCL Reports",
  slipLayouts,
  smartEyeLayouts,
  loadInputs,
  saveInputs,
}: NbjclReportViewProps) {
  const { branches, initialBranchId } = useReportBranches();
  const { selectedCompany } = useSidebarContext();
  // last loaded filters + rows, for the pay slip PDF
  const [loaded, setLoaded] = useState<{ f: ReportFilters; rows: NbjclReportRow[] } | null>(null);
  const [setup, setSetup] = useState<Record<string, NbjclReportMeta> | null>(null);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [columns, setColumns] = useState<GridColDef<NbjclReportRow>[]>([]);
  const [columnGroups, setColumnGroups] = useState<ReportColumnGroup[]>([]);
  const [rowCount, setRowCount] = useState(0);
  const [download, setDownload] = useState<NbjclReportDownload | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // Numbers typed on the page for reports that declare `inputs` (sent on Submit; a ref so that typing
  // does not change the fetcher).
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const inputsRef = useRef(inputs);
  inputsRef.current = inputs;
  // Branch and date the boxes belong to (the panel's current filters) and the last save's outcome.
  const [inputsFor, setInputsFor] = useState<{ branchId: number; dateTo: string } | null>(null);
  const [saveState, setSaveState] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  // Bumped after a save, so the panel runs the report with the saved figures (as Submit would).
  const [runSignal, setRunSignal] = useState(0);

  useEffect(() => {
    if (initialBranchId == null) return;
    loadSetup(initialBranchId)
      .then(setSetup)
      .catch((e: unknown) => setSetupError(e instanceof Error ? e.message : "Failed to load the report list"));
  }, [initialBranchId, loadSetup]);

  const fetcher = useCallback(
    async (f: ReportFilters) => {
      setDownload(null);
      const res = await loadReport({
        report: reportKey,
        branchId: f.branchId,
        dateFrom: f.dateFrom,
        dateTo: f.dateTo,
        extra: f.extra,
        inputs: inputsRef.current,
        filters: f.filters,
      });
      setColumns(toGridColumns(res.columns));
      setColumnGroups(toColumnGroups(res.columns));
      setRowCount(res.data.length);
      setDownload(res.download ?? null);
      if (res.inputs) setInputs(toInputText(res.inputs));
      setLoaded({ f, rows: res.data });
      return res.data;
    },
    [reportKey, loadReport],
  );

  // The boxes show the figures saved for the chosen date (blank when none are saved).
  const hasInputs = Boolean(setup?.[reportKey]?.inputs?.length);
  const onDateChange = useCallback(
    (branchId: number | null, dateTo: string) => {
      if (!hasInputs || !loadInputs || branchId == null || !dateTo) return;
      setInputsFor({ branchId, dateTo });
      setSaveState(null);
      loadInputs(reportKey, branchId, dateTo)
        .then((saved) => setInputs(toInputText(saved)))
        .catch(() => setInputs({}));
    },
    [hasInputs, loadInputs, reportKey],
  );

  const saveFigures = async () => {
    if (!saveInputs || !inputsFor) return;
    setSaving(true);
    try {
      const res = await saveInputs(reportKey, inputsFor.branchId, inputsFor.dateTo, inputs);
      setInputs(toInputText(res.data));
      setSaveState({ ok: true, text: res.message });
      setRunSignal((n) => n + 1);
    } catch (e: unknown) {
      setSaveState({ ok: false, text: e instanceof Error ? e.message : "Failed to save the figures" });
    } finally {
      setSaving(false);
    }
  };

  const saveDownload = () => {
    if (!download) return;
    const blob = download.base64
      ? new Blob([Uint8Array.from(atob(download.base64), (c) => c.charCodeAt(0))], {
          type: download.mime ?? "application/octet-stream",
        })
      : new Blob([download.text ?? ""], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = download.filename;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Winsome pay slips: "Export to PDF" draws the loaded rows in the legacy Crystal slip layout
  // (jspdf loaded on demand). Legacy prints the From / To typed on its form, so do we.
  // The fortnight form has 16 day columns, so a longer period prints as the grid.
  const fitsLayout =
    slipLayouts?.[reportKey] !== "fortnightMerge" ||
    !loaded ||
    periodDays(loaded.f.dateFrom, loaded.f.dateTo) <= FORTNIGHT_MAX_DAYS;
  const slipLayout = fitsLayout ? slipLayouts?.[reportKey] : undefined;
  // Every other report prints in SmartEye's page design; a period longer than the design's day columns
  // prints as the grid.
  const smartEyeLayout = smartEyeLayouts?.[reportKey];
  const fitsSmartEye =
    !smartEyeLayout ||
    !loaded ||
    !FORTNIGHT_LAYOUTS.includes(smartEyeLayout) ||
    periodDays(loaded.f.dateFrom, loaded.f.dateTo) <= FORTNIGHT_MAX_DAYS;
  const exportSmartEyePdf = async () => {
    if (!smartEyeLayout || !loaded) return;
    const { saveSmartEyePdf } = await import("./smartEye/smartEyePdf");
    await saveSmartEyePdf({
      layout: smartEyeLayout,
      title: setup?.[reportKey]?.title ?? "",
      rows: loaded.rows,
      fromDate: loaded.f.dateFrom,
      toDate: loaded.f.dateTo,
      company: selectedCompany?.co_name ?? "",
      extra: loaded.f.extra,
      columnGroups,
    });
  };
  const exportSlipsPdf = async () => {
    if (!slipLayout || !loaded) return;
    if (slipLayout === "staff") {
      const { saveWinsomeStaffSlipPdf } = await import("./winsomeStaffSlipPdf");
      await saveWinsomeStaffSlipPdf(
        loaded.rows,
        selectedCompany?.co_name ?? "",
        `StaffSalarySlip_${loaded.f.dateTo.slice(0, 7)}.pdf`,
      );
      return;
    }
    if (slipLayout === "paysheet" || slipLayout === "paysheetOt") {
      const ot = slipLayout === "paysheetOt";
      const { saveWinsomePaysheetPdf } = await import("./winsomePaysheetPdf");
      await saveWinsomePaysheetPdf({
        layout: ot ? "ot" : "wages",
        filename: `${ot ? "WagesPaySheet_OT_WIL" : "WagesPaySheet_WIL"}_${loaded.f.dateTo}.pdf`,
        rows: loaded.rows,
        toDate: loaded.f.dateTo,
        company: selectedCompany?.co_name ?? "",
      });
      return;
    }
    if (slipLayout === "deptSummary" || slipLayout === "deptSummaryOt") {
      const ot = slipLayout === "deptSummaryOt";
      const { saveWinsomeDeptSummaryPdf } = await import("./winsomeDeptSummaryPdf");
      await saveWinsomeDeptSummaryPdf({
        layout: ot ? "ot" : "wages",
        filename: `DepartmentWiseWagesSummary_${ot ? "OT_" : ""}WIL_${loaded.f.dateTo}.pdf`,
        rows: loaded.rows,
        toDate: loaded.f.dateTo,
        company: selectedCompany?.co_name ?? "",
      });
      return;
    }
    if (slipLayout === "wagesRegister") {
      const { saveNbjclWagesRegisterPdf } = await import("./nbjclWagesRegisterPdf");
      await saveNbjclWagesRegisterPdf({
        filename: `WagesRegister_NJB_${loaded.f.dateTo}.pdf`,
        rows: loaded.rows,
        toDate: loaded.f.dateTo,
        company: selectedCompany?.co_name ?? "",
      });
      return;
    }
    if (slipLayout === "absentingList") {
      const { saveNbjclAbsentingListPdf } = await import("./nbjclAbsentingListPdf");
      await saveNbjclAbsentingListPdf({
        filename: `AbsentingList_NJB_${loaded.f.dateTo}.pdf`,
        rows: loaded.rows,
        fromDate: loaded.f.dateFrom,
        toDate: loaded.f.dateTo,
        company: selectedCompany?.co_name ?? "",
      });
      return;
    }
    if (slipLayout === "stlChecklist" || slipLayout === "stlPaymentChecklist") {
      const paid = slipLayout === "stlPaymentChecklist";
      const { saveNbjclStlChecklistPdf } = await import("./nbjclStlChecklistPdf");
      await saveNbjclStlChecklistPdf({
        filename: `${paid ? "STLPaymentCheckList" : "STLChecklist"}_NJB_${loaded.f.dateTo}.pdf`,
        title: paid ? "STL Payment Checklist" : "STL Checklist",
        rows: loaded.rows,
        date: loaded.f.dateTo,
        company: selectedCompany?.co_name ?? "",
      });
      return;
    }
    if (slipLayout === "advanceWorker" || slipLayout === "advanceStaff") {
      const staff = slipLayout === "advanceStaff";
      const { saveNbjclAdvanceStatementPdf } = await import("./nbjclAdvanceStatementPdf");
      await saveNbjclAdvanceStatementPdf({
        filename: `AdvanceStatement_${staff ? "Staff" : "Worker"}_NJB_${loaded.f.dateTo}.pdf`,
        staff,
        rows: loaded.rows,
        date: loaded.f.dateTo,
        company: selectedCompany?.co_name ?? "",
      });
      return;
    }
    if (slipLayout === "outsiderSummary") {
      const { saveNbjclOutsiderSummaryPdf } = await import("./nbjclOutsiderSummaryPdf");
      await saveNbjclOutsiderSummaryPdf({
        filename: `OutsiderPaymentSummary_NJB_${loaded.f.dateTo}.pdf`,
        rows: loaded.rows,
        fromDate: loaded.f.dateFrom,
        toDate: loaded.f.dateTo,
        company: selectedCompany?.co_name ?? "",
      });
      return;
    }
    if (slipLayout === "pfLoanSummary") {
      const { saveNbjclPfLoanSummaryPdf } = await import("./nbjclPfLoanSummaryPdf");
      await saveNbjclPfLoanSummaryPdf({
        filename: `PFLoanRegisterSummary_NJB_${loaded.f.dateTo}.pdf`,
        rows: loaded.rows,
        fromDate: loaded.f.dateFrom,
        toDate: loaded.f.dateTo,
        company: selectedCompany?.co_name ?? "",
      });
      return;
    }
    if (slipLayout === "ptaxStatement") {
      const { saveNbjclPtaxStatementPdf } = await import("./nbjclPtaxStatementPdf");
      await saveNbjclPtaxStatementPdf({
        filename: `PTaxStatement_NJB_${loaded.f.dateTo.slice(0, 7)}.pdf`,
        rows: loaded.rows,
        company: selectedCompany?.co_name ?? "",
      });
      return;
    }
    if (slipLayout === "wagesDeptSummary") {
      const { saveNbjclWagesDeptSummaryPdf } = await import("./nbjclWagesDeptSummaryPdf");
      await saveNbjclWagesDeptSummaryPdf({
        filename: `WagesDepartmentWiseSummary_NJB_${loaded.f.dateTo}.pdf`,
        rows: loaded.rows,
        toDate: loaded.f.dateTo,
        company: selectedCompany?.co_name ?? "",
      });
      return;
    }
    if (slipLayout === "loanPfStatement") {
      const { saveNbjclLoanPfStatementPdf } = await import("./nbjclLoanPfStatementPdf");
      await saveNbjclLoanPfStatementPdf({
        filename: `LoanPFStatement_NJB_${loaded.f.dateTo}.pdf`,
        rows: loaded.rows,
        fromDate: loaded.f.dateFrom,
        toDate: loaded.f.dateTo,
        company: selectedCompany?.co_name ?? "",
      });
      return;
    }
    if (slipLayout === "pfLoanWorker") {
      const { saveNbjclPfLoanWorkerPdf } = await import("./nbjclPfLoanWorkerPdf");
      await saveNbjclPfLoanWorkerPdf({
        filename: `PFLoanRegisterWorkerWise_NJB_${loaded.f.dateTo}.pdf`,
        rows: loaded.rows,
        fromDate: loaded.f.dateFrom,
        toDate: loaded.f.dateTo,
        company: selectedCompany?.co_name ?? "",
        employee: loaded.f.extra,
      });
      return;
    }
    if (slipLayout === "leaveRegister") {
      const { saveNbjclLeaveRegisterPdf } = await import("./nbjclLeaveRegisterPdf");
      await saveNbjclLeaveRegisterPdf({
        filename: `LeaveRegister_NJB_${loaded.f.dateTo}.pdf`,
        rows: loaded.rows,
        fromDate: loaded.f.dateFrom,
        toDate: loaded.f.dateTo,
        company: selectedCompany?.co_name ?? "",
      });
      return;
    }
    if (slipLayout === "fortnightMerge") {
      const { saveNbjclFortnightMergePdf } = await import("./nbjclFortnightMergePdf");
      await saveNbjclFortnightMergePdf({
        filename: `AttendanceFortNightWiseMERGE_NJB_${loaded.f.dateTo}.pdf`,
        rows: loaded.rows,
        fromDate: loaded.f.dateFrom,
        toDate: loaded.f.dateTo,
        shift: loaded.f.extra,
        dept: loaded.f.filters.dept ?? "",
      });
      return;
    }
    const { saveWinsomePayslipPdf } = await import("./winsomePayslipPdf");
    const { f, rows } = loaded;
    await saveWinsomePayslipPdf({
      layout: slipLayout,
      filename: `${slipLayout === "ot" ? "WagesPaySlip_OT_WIL" : "WagesPaySlip_WIL"}_${f.dateTo}.pdf`,
      slips: rows,
      fromDate: f.dateFrom,
      toDate: f.dateTo,
      company: selectedCompany?.co_name ?? "",
    });
  };

  if (setupError) return <Alert severity="error" sx={{ m: 3 }}>{setupError}</Alert>;
  // The sidebar branch is restored from localStorage only in the browser, so show the spinner until
  // after hydration; otherwise the server (no branch) and the first client render (branch) differ.
  if (!mounted) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", p: 4 }}>
        <CircularProgress />
      </Box>
    );
  }
  if (initialBranchId == null) return <Alert severity="info" sx={{ m: 3 }}>Select a company and branch in the sidebar.</Alert>;
  if (!setup) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", p: 4 }}>
        <CircularProgress />
      </Box>
    );
  }
  const meta = setup[reportKey];
  if (!meta) return <ReportsHubLanding title={hubTitle} />;

  const period = defaultPeriod(meta.span);
  return (
    <>
      {meta.inputs && meta.inputs.length > 0 && (
        <Typography variant="subtitle2" sx={{ px: 3, pt: 2 }}>
          Figures for {inputsFor ? inputsFor.dateTo.split("-").reverse().join("/") : "the selected date"} (Save
          figures keeps them for later downloads and runs the report; Submit does the same)
        </Typography>
      )}
      {meta.inputs && meta.inputs.length > 0 && (
        <Box sx={{ px: 3, pt: 1.5, display: "flex", flexWrap: "wrap", gap: 1.5, alignItems: "center" }}>
          {meta.inputs.map((i) => (
            <TextField
              key={i.name}
              label={i.label}
              size="small"
              type="number"
              value={inputs[i.name] ?? ""}
              onChange={(e) => setInputs((v) => ({ ...v, [i.name]: e.target.value }))}
              sx={{ width: 190 }}
            />
          ))}
          {saveInputs && (
            <Button variant="contained" onClick={saveFigures} disabled={saving || !inputsFor}>
              {saving ? "Saving..." : "Save figures"}
            </Button>
          )}
          {saveState && (
            <Alert severity={saveState.ok ? "success" : "error"} sx={{ py: 0 }}>
              {saveState.text}
            </Alert>
          )}
        </Box>
      )}
      {download && (
        <Box sx={{ px: 3, pt: 2 }}>
          <Button variant="outlined" onClick={saveDownload}>Download {download.filename}</Button>
        </Box>
      )}
      <ReportPanel<NbjclReportRow>
        key={reportKey}
        title={meta.title}
        branches={branches}
        initialBranchId={initialBranchId}
        dates={meta.dates}
        initialDateFrom={period.from}
        initialDateTo={meta.dates === "single" && meta.span === "day" ? yesterdayIso() : period.to}
        extra={meta.extra ?? undefined}
        initialExtra=""
        filters={meta.filters}
        fetcher={fetcher}
        columns={columns}
        getRowId={(r) => r.id}
        exportName={reportKey.replace("/", "-")}
        scroll={rowCount <= SCROLL_ROW_LIMIT}
        onExportPdf={slipLayout ? exportSlipsPdf : smartEyeLayout && fitsSmartEye ? exportSmartEyePdf : undefined}
        columnGroups={columnGroups}
        excelOptions={meta.fill_page ? { fillPage: true } : undefined}
        onDateChange={meta.inputs?.length ? onDateChange : undefined}
        runSignal={runSignal}
      />
    </>
  );
}
