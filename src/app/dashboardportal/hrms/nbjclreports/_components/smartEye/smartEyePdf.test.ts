import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { jsPDF } from "jspdf";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CROSS_TABS } from "./smartEyeCrossTab";
import { drawSmartEye, formatNumber, type Row, type RunInfo, type SmartEyeLayout, type SmartEyeSpec } from "./smartEyeEngine";
import { ATTENDANCE_LAYOUTS, FORTNIGHT_LAYOUTS, REPORT_LAYOUTS } from "./smartEyeLayouts";
import { buildSmartEyePdf } from "./smartEyePdf";
import { SMART_EYE_SPECS } from "./smartEyeSpecs";

const files = readdirSync(join(__dirname, "layouts")).map((f) => f.replace(/\.json$/, ""));

const cell = (f: string, x: number) => ({ x, y: 0, w: 100, h: 10, s: 8, p: [[{ f }]] });
const layout: SmartEyeLayout = {
  paper: [400, 200],
  margins: [10, 10, 10, 10],
  groups: ["Dept"],
  sections: [
    { b: "PH", h: 20, o: [{ x: 0, y: 0, w: 100, h: 10, s: 8, p: [["HEAD"]] }] },
    { b: "D", h: 10, o: [cell("Name", 0), cell("Amt", 150)] },
    { b: "GF", g: 0, h: 10, o: [cell("sum:Amt", 150)] },
    { b: "RF", h: 10, o: [cell("sum:Amt", 250)] },
    { b: "PF", h: 10, o: [{ x: 0, y: 0, w: 100, h: 10, s: 8, p: [[{ f: "$page" }]] }] },
  ],
};
const spec: SmartEyeSpec = { fields: { Dept: "dept", Name: "name", Amt: "amt" }, isDetail: () => true };
const rows: Row[] = [
  { dept: "A", name: "ONE", amt: 1 },
  { dept: "A", name: "TWO", amt: 2 },
  { dept: "B", name: "THREE", amt: 4 },
];
const run: RunInfo = { title: "T", company: "C", fromDate: "01/11/2026", toDate: "15/11/2026", extra: "", rows };

/** Texts drawn, in order, with the page and height they are at. */
const draw = (l: SmartEyeLayout, s = spec, r = run) => {
  const doc = new jsPDF({ unit: "pt", format: [400, 200], orientation: "landscape" });
  const drawn: { text: string; y: number; page: number }[] = [];
  const text = doc.text.bind(doc);
  vi.spyOn(doc, "text").mockImplementation((t, x, y, o) => {
    drawn.push({ text: String(t), y, page: doc.getCurrentPageInfo().pageNumber });
    return text(t, x, y, o);
  });
  drawSmartEye(doc, [l], s, r);
  return drawn;
};
const withSection = (index: number, change: Partial<SmartEyeLayout["sections"][number]>): SmartEyeLayout => ({
  ...layout,
  sections: layout.sections.map((s, i) => (i === index ? { ...s, ...change } : s)),
});

afterEach(() => vi.restoreAllMocks());

describe("SmartEye layouts", () => {
  it("every report has a layout file with a spec, and every layout file is used", () => {
    const used = new Set([...Object.values(ATTENDANCE_LAYOUTS), ...Object.values(REPORT_LAYOUTS)]);
    expect([...used].sort()).toEqual([...files].sort());
    for (const name of files) expect(SMART_EYE_SPECS[name] ?? CROSS_TABS[name], name).toBeDefined();
    for (const name of FORTNIGHT_LAYOUTS) expect(files).toContain(name);
  });

  it("sections and line ends of every layout file exist", () => {
    for (const name of files) {
      const l = JSON.parse(readFileSync(join(__dirname, "layouts", `${name}.json`), "utf8")) as SmartEyeLayout;
      for (const s of l.sections) for (const o of s.o) if (o.e !== undefined) expect(l.sections[o.e], name).toBeDefined();
    }
  });
});

describe("drawSmartEye", () => {
  it("adds up groups and the report, and numbers the pages", () => {
    expect(draw(layout).map((d) => d.text)).toEqual(
      ["HEAD", "ONE", "1.00", "TWO", "2.00", "3.00", "THREE", "4.00", "4.00", "7.00", "Page 1 of 1"],
    );
  });

  it("starts a new page after a group, but not after the last one", () => {
    const drawn = draw(withSection(2, { after: 1 }));
    expect(drawn.find((d) => d.text === "THREE")?.page).toBe(2);
    expect(drawn.find((d) => d.text === "7.00")?.page).toBe(2);
    expect(drawn.filter((d) => d.text === "HEAD").map((d) => d.page)).toEqual([1, 2]);
  });

  it("prints the next section over an underlaid one", () => {
    const head = draw(withSection(0, { under: 1 }));
    expect(head.find((d) => d.text === "ONE")?.y).toBe(head.find((d) => d.text === "HEAD")?.y);
  });

  it("moves the page heading to page 2 when the report heading fills page 1", () => {
    const drawn = draw({ ...layout, sections: [{ b: "RH", h: 165, o: [] }, ...layout.sections] });
    expect(drawn.find((d) => d.text === "HEAD")?.page).toBe(2);
  });
});

it("formats numbers as SmartEye does", () => {
  expect(formatNumber(1234567.5, { th: 1 })).toBe("1,234,567.50");
  expect(formatNumber(0, { z: "-" })).toBe("-");
  expect(formatNumber(0, { z: "" })).toBe("");
  expect(formatNumber(-0.001, {})).toBe("0.00");
  expect(formatNumber(-2, { d: 0 })).toBe("-2");
});

it("PF card: a month prints once, on its full line", async () => {
  const line = (P: number, grp: string) => ({ k_pf: "k", PFNo: "1", EName: "A", SlNo: 1, TType: grp, grp, P, PF_Emp: 10 });
  const doc = await buildSmartEyePdf({
    layout: "PF_EmpWiseMonthWise_NBJCL", title: "PF Card", company: "C", extra: "", fromDate: "2025-04-01", toDate: "2026-03-31",
    rows: [line(1, "B/F"), line(2, "April"), line(6, "C/F")],
  });
  expect(doc.getNumberOfPages()).toBe(1);
  const hide = SMART_EYE_SPECS.PF_EmpWiseMonthWise_NBJCL.hideSection;
  const shown = (P: number) => [6, 7, 9].filter((i) => !hide?.(i, { P }, run));
  expect([1, 2, 3, 4, 5, 6].map(shown)).toEqual([[6, 9], [6], [6, 9], [7, 9], [7, 9], [7, 9]]);
});
