/**
 * Report PDFs in the page design of SmartEye (the legacy desktop application): picks the report's converted
 * Crystal layout, draws the loaded rows of the portal report in it and saves the file.
 */
import type { ReportColumnGroup } from "@/components/reports/columnGroups";
import { dmy } from "../winsomePayslipPdf";
import { CROSS_TABS, crossTabLayouts, crossTabSpec, type DateColumn } from "./smartEyeCrossTab";
import { drawSmartEye, type Row, type RunInfo, type SmartEyeLayout } from "./smartEyeEngine";
import { SMART_EYE_SPECS } from "./smartEyeSpecs";

export interface SmartEyeJob {
  /** Name of the .rpt / layout file. */
  layout: string;
  title: string;
  rows: Row[];
  /** Period (YYYY-MM-DD). */
  fromDate: string;
  toDate: string;
  company: string;
  /** Value of the report's own filter. */
  extra: string;
  /** Merged headings of the grid (dates of the outsider cross-tab). */
  columnGroups?: ReportColumnGroup[];
}

const dayAfter = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

function dateColumns(job: SmartEyeJob): DateColumn[] {
  if (job.layout === "OutSiderPaymentSummary2_NJB") {
    return (job.columnGroups ?? [])
      .filter((g) => !g.fields.some((f) => f.endsWith("_total")))
      .map((g) => ({ heading: g.headerName, keys: g.fields }));
  }
  const first = job.rows.find((r) => r.d0 !== undefined) ?? {};
  const short = job.layout.startsWith("AttendanceReportFN");
  return Object.keys(first)
    .filter((k) => /^d\d+$/.test(k))
    .map((k) => {
      const [year, month, day] = dayAfter(job.fromDate, Number(k.slice(1))).split("-");
      return { heading: `${day}/${month}/${short ? year.slice(2) : year}`, keys: [k] };
    });
}

/** The report as a jsPDF document. */
export async function buildSmartEyePdf(job: SmartEyeJob) {
  const [{ jsPDF }, loaded] = await Promise.all([import("jspdf"), import(`./layouts/${job.layout}.json`)]);
  const base = loaded.default as SmartEyeLayout;
  const tab = CROSS_TABS[job.layout];
  const spec = tab ? crossTabSpec(tab) : SMART_EYE_SPECS[job.layout];
  const run: RunInfo = {
    title: job.title,
    company: job.company,
    fromDate: dmy(job.fromDate || job.toDate),
    toDate: dmy(job.toDate),
    extra: job.extra,
    rows: job.rows.filter(spec.isDetail),
  };
  const [width, height] = base.paper;
  const doc = new jsPDF({ orientation: width > height ? "landscape" : "portrait", unit: "pt", format: [width, height], compress: true });
  drawSmartEye(doc, tab ? crossTabLayouts(tab, base, dateColumns(job)) : [base], spec, run);
  return doc;
}

export async function saveSmartEyePdf(job: SmartEyeJob): Promise<void> {
  const doc = await buildSmartEyePdf(job);
  doc.save(`${job.layout}_${job.toDate}.pdf`);
}
