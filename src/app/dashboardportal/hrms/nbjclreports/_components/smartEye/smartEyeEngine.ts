/**
 * Prints a SmartEye (Crystal Reports) page layout with jsPDF. A layout is a JSON file converted once from the
 * legacy .rpt (see layouts/): page size, margins, sections in print order and the texts, fields, lines and boxes
 * of each section, in points. This engine does what Crystal does with it: groups the detail rows, adds up the
 * group and grand totals, breaks pages, repeats the page heading and closes frames at the end of each page.
 * What a field of the layout means in a portal row is told by a `SmartEyeSpec` (smartEyeSpecs.ts).
 */
import type { jsPDF } from "jspdf";
import { printedAt } from "../nbjclAbsentingListPdf";

export type Row = Record<string, unknown>;
export type Value = string | number | null | undefined;

/** A field inside a text: name, decimals, thousands separator and what a zero prints as. */
export interface FieldPart {
  f: string;
  d?: number;
  th?: number;
  z?: string;
}

/** A text / field ("p": its lines of parts), a line ("k": "l") or a box ("k": "b"). */
export interface LayoutObject {
  k?: string;
  x: number;
  y: number;
  /** Text: size of its frame. */
  w?: number;
  h?: number;
  p?: (string | FieldPart)[][];
  a?: string;
  s?: number;
  bold?: number;
  i?: number;
  u?: number;
  /** Font: none Verdana, 1 Arial Narrow, 2 Times New Roman, 3 Arial. */
  n?: number;
  /** Font style depends on the row (SmartEyeSpec.boldRow). */
  fc?: number;
  /** Shown depending on the row (SmartEyeSpec.hideObject). */
  cond?: number;
  /** Frame lines: left, right, top, bottom (1 single, 2 double, 3 dashed, 4 dotted). */
  bd?: number[];
  bg?: number[];
  c?: number[];
  /** Line / box: end point, in the section number `e` (the same section when absent). */
  x2?: number;
  y2?: number;
  e?: number;
  lw?: number;
  dash?: number;
}

export interface LayoutSection {
  /** RH / PH report and page header, GH / GF group header and footer, D detail, RF / PF footers. */
  b: string;
  h: number;
  /** Group level, 0 = outermost. */
  g?: number;
  off?: number;
  /** New page before / after. */
  before?: number;
  after?: number;
  /** Underlay: the next section prints over this one, which takes no height of its own. */
  under?: number;
  /** Shown depending on the row (SmartEyeSpec.hideSection). */
  cond?: number;
  o: LayoutObject[];
}

export interface SmartEyeLayout {
  paper: number[];
  /** Left, right, top, bottom. */
  margins: number[];
  groups: string[];
  sections: LayoutSection[];
}

/** What the page knows about the run. */
export interface RunInfo {
  title: string;
  company: string;
  /** dd/mm/yyyy */
  fromDate: string;
  toDate: string;
  /** Value of the report's own filter (shift, department, employee ...). */
  extra: string;
  /** All detail rows. */
  rows: Row[];
}

type FieldSource = string | ((row: Row, run: RunInfo) => Value);

export interface SmartEyeSpec {
  /** Field / formula / parameter of the layout -> key of the portal row, or how to work it out. */
  fields: Record<string, FieldSource>;
  /** Grid rows that are details (not a group heading or total). */
  isDetail: (row: Row) => boolean;
  /** Fields that hold whole numbers. */
  ints?: string[];
  hideObject?: (row: Row, run: RunInfo) => boolean;
  /** Is section number `index` left out for this row? (only asked for sections with a condition) */
  hideSection?: (index: number, row: Row, run: RunInfo) => boolean;
  boldRow?: (row: Row) => boolean;
  /** The report total has a page of its own, without the page heading. */
  totalOnOwnPage?: boolean;
}

/** SmartEye's screen fonts print at this share of their design size. */
const PRINT_SCALE = 0.825;
/** jsPDF has no Verdana: Helvetica of this size is as wide. */
const VERDANA = 1.13;
const ARIAL_NARROW = 0.82;
const LINE_HEIGHT = 1.215;
/** Text wider than its frame is squeezed up to this much, then cut. */
const MIN_SQUEEZE = 0.68;

export const formatNumber = (n: number, part: Pick<FieldPart, "d" | "th" | "z">): string => {
  const decimals = part.d ?? 2;
  const text = Math.abs(n).toFixed(decimals);
  if (part.z !== undefined && Number(text) === 0) return part.z;
  const [whole, fraction] = text.split(".");
  const grouped = part.th ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : whole;
  return `${n < 0 && Number(text) !== 0 ? "-" : ""}${grouped}${fraction ? `.${fraction}` : ""}`;
};

/** Standard jsPDF fonts only know Latin-1. */
const printable = (s: string) => s.replace(/[\u2018\u2019]/g, "'").replace(/[\u2013\u2014]/g, "-").replace(/[^\n\x20-\xff]/g, " ");

interface OpenLine {
  o: LayoutObject;
  top: number;
  /** Section it starts in. */
  from: LayoutSection;
  /** Repeated on the next page: false for lines of the page heading, which is printed again itself. */
  carry: boolean;
}

/**
 * Draws the detail rows in the layout into `doc` (a blank document of the layout's paper). A cross-tab too wide
 * for a page comes as several layouts, one per set of columns, printed one after the other.
 */
export function drawSmartEye(doc: jsPDF, layouts: SmartEyeLayout[], spec: SmartEyeSpec, run: RunInfo): void {
  const stamps = layouts.map((layout, i) => {
    if (i) doc.addPage();
    return drawLayout(doc, layout, spec, run);
  });
  const pages = doc.getNumberOfPages();
  for (const stamp of stamps) stamp(pages);
  doc.setPage(pages);
}

/** Prints one layout from the current (last, blank) page on; returns the function that adds "Page n of m". */
function drawLayout(doc: jsPDF, layout: SmartEyeLayout, spec: SmartEyeSpec, run: RunInfo): (pages: number) => void {
  const paperHeight = layout.paper[1];
  const [left, , top, bottom] = layout.margins;
  const sections = layout.sections.map((s, index) => ({ ...s, index }));
  const band = (b: string, g?: number) => sections.filter((s) => s.b === b && !s.off && (g === undefined || s.g === g));
  const levels = layout.groups.length;
  const pageHead = band("PH");
  const pageFoot = band("PF");
  /** Height a section moves the print position by. */
  const advance = (s: LayoutSection) => (s.under ? 0 : s.h);
  const footTop = paperHeight - bottom - pageFoot.reduce((h, s) => h + s.h, 0);
  const { rows } = run;
  const [date, time] = printedAt(new Date());
  const ints = new Set(["$rec", ...(spec.ints ?? [])]);

  const source = (name: string, row: Row): Value => {
    const from = spec.fields[name];
    if (typeof from === "function") return from(row, run);
    const value = row[from ?? name];
    return typeof value === "string" || typeof value === "number" ? value : null;
  };
  const builtIn: Record<string, string> = {
    "?CompName": run.company.toUpperCase().replace(/LIMITED$/, "LTD"),
    "?CompName ": run.company.toUpperCase().replace(/LIMITED$/, "LTD"),
    CompName: run.company.toUpperCase().replace(/LIMITED$/, "LTD"),
    "?ReportHeader": run.title,
    "?FromDate": run.fromDate,
    "?ToDate": run.toDate,
    $date: date,
    $time: time,
    "Data Date": date,
    "Data Time": ` ${time}`,
  };

  /** Rows [from, to) a section speaks about, and the row its own fields come from. */
  interface Scope {
    row: Row;
    from: number;
    to: number;
    record: number;
  }

  const sums = new Map<string, number>();
  const valueOf = (name: string, scope: Scope): Value => {
    if (name === "$rec" && !(name in spec.fields)) return scope.record;
    if (name.startsWith("#")) return source(layout.groups[Number(name.slice(1)) - 1], scope.row);
    const total = /^(sum|count|max):(.*)$/.exec(name);
    if (total) {
      const key = `${name}|${scope.from}|${scope.to}`;
      const known = sums.get(key);
      if (known !== undefined) return known;
      let n = 0;
      for (let i = scope.from; i < scope.to; i += 1) {
        const v = Number(source(total[2], rows[i]) ?? 0) || 0;
        n = total[1] === "sum" ? n + v : total[1] === "count" ? n + 1 : Math.max(n, v);
      }
      sums.set(key, n);
      return n;
    }
    if (!(name in spec.fields) && name in builtIn) return builtIn[name];
    return source(name, scope.row);
  };
  const textOf = (parts: (string | FieldPart)[], scope: Scope): string =>
    parts
      .map((part) => {
        if (typeof part === "string") return part;
        if (part.f === "$page" || part.f === "$pageNo") return part.f;
        const v = valueOf(part.f, scope);
        if (typeof v !== "number") return v ?? "";
        const whole = ints.has(part.f.replace(/^(sum|max):/, "")) || part.f.startsWith("count:");
        return formatNumber(v, whole ? { ...part, d: 0 } : part);
      })
      .join("");

  let page = doc.getNumberOfPages();
  let y = top;
  let used = false;
  let open: OpenLine[] = [];
  /** Where each section last started on the current page. */
  let lastTop = new Map<number, number>();
  const pageNumbers: { o: LayoutObject; page: number; top: number; text: string }[] = [];

  const setFont = (o: LayoutObject, bold: boolean): number => {
    const face = o.n === 2 ? "times" : "helvetica";
    const style = `${bold ? "bold" : ""}${o.i ? "italic" : ""}` || "normal";
    const size = (o.s ?? 8) * PRINT_SCALE * (o.n ? 1 : VERDANA);
    doc.setFont(face, style).setFontSize(size);
    return size;
  };

  const drawLine = (o: LayoutObject, startTop: number, endY: number) => {
    const x1 = left + o.x;
    const x2 = left + (o.x2 ?? o.x);
    const y1 = startTop + o.y;
    const [r, g, b] = o.c ?? [0, 0, 0];
    doc.setDrawColor(r, g, b).setLineWidth(o.lw ?? 0.5);
    doc.setLineDashPattern(o.dash ? [1, 1] : [], 0);
    if (o.k === "b") doc.rect(x1, y1, x2 - x1, Math.max(endY - y1, 0));
    else doc.line(x1, y1, x2, Math.abs(x2 - x1) < 1 ? Math.max(endY, y1) : endY);
    doc.setLineDashPattern([], 0);
  };

  const drawText = (o: LayoutObject, sectionTop: number, lines: string[], bold: boolean) => {
    const boxWidth = o.w ?? 0;
    const boxHeight = o.h ?? 0;
    const x = left + o.x;
    const boxTop = sectionTop + o.y;
    if (o.bg) {
      const [r, g, b] = o.bg;
      doc.setFillColor(r, g, b).rect(x, boxTop, boxWidth, boxHeight, "F");
    }
    if (o.bd) {
      const [l, r, t, b] = o.bd;
      doc.setDrawColor(0).setLineWidth(0.25);
      const edge = (style: number, x1: number, y1: number, x2: number, y2: number) => {
        if (!style) return;
        doc.setLineDashPattern(style > 2 ? [1, 1] : [], 0);
        doc.line(x1, y1, x2, y2);
      };
      edge(l, x, boxTop, x, boxTop + boxHeight);
      edge(r, x + boxWidth, boxTop, x + boxWidth, boxTop + boxHeight);
      edge(t, x, boxTop, x + boxWidth, boxTop);
      edge(b, x, boxTop + boxHeight, x + boxWidth, boxTop + boxHeight);
      doc.setLineDashPattern([], 0);
    }
    setFont(o, bold);
    const narrow = o.n === 1 ? ARIAL_NARROW : 1;
    const pitch = (o.s ?? 8) * LINE_HEIGHT;
    const room = Math.max(1, Math.round((boxHeight + 1) / pitch));
    // long texts run on to the next line where the frame has one
    const wrapped = lines.flatMap((line): string[] =>
      lines.length < room && doc.getTextWidth(line) * narrow > boxWidth
        ? (doc.splitTextToSize(line, boxWidth / narrow) as string[])
        : [line],
    );
    const [r, g, b] = o.c ?? [0, 0, 0];
    doc.setTextColor(r, g, b);
    wrapped.slice(0, Math.max(room, lines.length)).forEach((line, i) => {
      let shown = printable(line);
      if (!shown.trim()) return;
      let width = doc.getTextWidth(shown) * narrow;
      const squeeze = width > boxWidth && boxWidth > 0 ? Math.max(boxWidth / width, MIN_SQUEEZE) : 1;
      while (width * squeeze > boxWidth + 0.5 && shown.length > 1) {
        shown = shown.slice(0, -1);
        width = doc.getTextWidth(shown) * narrow;
      }
      width *= squeeze;
      const at = o.a === "r" ? x + boxWidth - width : o.a === "c" ? x + (boxWidth - width) / 2 : x;
      const baseline = boxTop + (o.s ?? 8) + i * pitch;
      doc.text(shown, at, baseline, { horizontalScale: narrow * squeeze });
      if (o.u) doc.setDrawColor(r, g, b).setLineWidth(0.4).line(at, baseline + 1, at + width, baseline + 1);
    });
  };

  const drawSection = (s: (typeof sections)[number], scope: Scope, at: number) => {
    lastTop.set(s.index, at);
    // lines that end here; one from a heading down to the details runs on to the last of them
    open = open.filter((l) => {
      const ends =
        l.o.e === s.index &&
        (s.b === "PH" || s.b === "RH" || s.b === "GH" || l.from.b === "D" || (l.from.b === "GH" && s.b === "GF" && s.g === l.from.g));
      if (!ends) return true;
      drawLine(l.o, l.top, at + (l.o.y2 ?? 0));
      return false;
    });
    for (const o of s.o) {
      if (o.cond && spec.hideObject?.(scope.row, run)) continue;
      if (o.k) {
        if (o.e === undefined) drawLine(o, at, at + (o.y2 ?? 0));
        else open.push({ o, from: s, top: at, carry: s.b !== "PH" && s.b !== "RH" });
        continue;
      }
      const bold = Boolean(o.bold) || Boolean(o.fc && spec.boldRow?.(scope.row));
      const parts = o.p ?? [];
      if (parts.some((line) => line.some((q) => typeof q !== "string" && q.f.startsWith("$page")))) {
        pageNumbers.push({ o, page, top: at, text: textOf(parts[0], scope) });
        continue;
      }
      const lines = parts.flatMap((line) => textOf(line, scope).split(/\r?\n|\r/));
      // numbers are right-aligned unless the layout says otherwise
      const only = parts.length === 1 && parts[0].length === 1 ? parts[0][0] : null;
      const numeric = only && typeof only !== "string" && !o.a && typeof valueOf(only.f, scope) === "number";
      drawText(numeric ? { ...o, a: "r" } : o, at, lines, bold);
    }
  };

  /** Close the lines of a group's heading: before its footer those that end in the details, after it the rest. */
  const endGroupLines = (g: number, rest: boolean) => {
    open = open.filter((l) => {
      if (l.from.b !== "GH" || l.from.g !== g) return true;
      const end = l.o.e === undefined ? undefined : sections[l.o.e];
      const inDetails = end?.b === "D" || (end?.b === "GF" && (end.g ?? 0) > g);
      if (!rest && !inDetails) return true;
      const at = end && lastTop.get(end.index);
      drawLine(l.o, l.top, at === undefined ? y : at + (l.o.y2 ?? 0));
      return false;
    });
  };

  const everything = (row: Row): Scope => ({ row, from: 0, to: rows.length, record: 0 });
  const closePage = (scope: Scope, last: boolean) => {
    for (const l of open) {
      const end = l.o.e === undefined ? undefined : lastTop.get(l.o.e);
      const isFoot = l.o.e !== undefined && sections[l.o.e]?.b === "PF";
      if (isFoot) drawLine(l.o, l.top, footTop + (l.o.y2 ?? 0));
      else if (last) drawLine(l.o, l.top, end === undefined ? y : end + (l.o.y2 ?? 0));
      else drawLine(l.o, l.top, footTop);
    }
    open = last ? [] : open.filter((l) => l.carry);
    let at = footTop;
    for (const s of pageFoot) {
      drawSection(s, scope, at);
      at += s.h;
    }
    open = open.filter((l) => l.carry);
  };
  const printHead = (scope: Scope) => {
    for (const s of pageHead) {
      if (s.cond && spec.hideSection?.(s.index, scope.row, run)) continue;
      drawSection(s, everything(scope.row), y);
      y += advance(s);
    }
  };
  const newPage = (scope: Scope, withHead = true) => {
    closePage(scope, false);
    doc.addPage();
    page += 1;
    y = top;
    lastTop = new Map();
    if (withHead) printHead(scope);
    used = false;
    // frames of a group that goes on start again under the heading
    open = open.map((l) => ({ ...l, top: y - l.o.y }));
  };
  const print = (group: typeof sections, scope: Scope) => {
    const shown = group.filter((s) => !s.off && !(s.cond && spec.hideSection?.(s.index, scope.row, run)));
    if (!shown.length) return;
    const height = shown.reduce((h, s) => h + advance(s), 0);
    if (used && (y + height > footTop + 0.5 || shown[0].before)) newPage(scope);
    for (const s of shown) {
      if (used && y + advance(s) > footTop + 0.5) newPage(scope);
      drawSection(s, scope, y);
      y += advance(s);
      if (s.h > 0) used = true;
    }
  };

  const first = rows[0] ?? {};
  for (const s of band("RH")) {
    drawSection(s, everything(first), y);
    y += s.h;
    if (s.after) {
      closePage(everything(first), false);
      doc.addPage();
      page += 1;
      y = top;
    }
  }
  // under a report heading that fills the page there is no room for the page heading
  if (y > top && y + pageHead.reduce((h, s) => h + advance(s), 0) > footTop + 0.5) newPage(everything(first));
  else printHead(everything(first));

  // group keys per row; a change in one level also ends the levels inside it
  const keys = rows.map((row) => {
    const own = layout.groups.map((g) => String(source(g, row) ?? ""));
    return own.map((_, i) => own.slice(0, i + 1).join("\u0001"));
  });
  const groupEnd = (from: number, level: number) => {
    let to = from + 1;
    while (to < rows.length && keys[to][level] === keys[from][level]) to += 1;
    return to;
  };
  const starts: number[] = Array.from({ length: levels }, () => 0);
  const ends: number[] = Array.from({ length: levels }, () => 0);
  const heads = layout.groups.map((_, g) => band("GH", g));
  const feet = layout.groups.map((_, g) => band("GF", g));
  const details = band("D");
  const detailHeight = details.reduce((h, s) => h + s.h, 0);
  let afterFooter = false;
  rows.forEach((row, i) => {
    let headed = 0;
    for (let g = 0; g < levels; g += 1) {
      if (i !== ends[g] && i !== 0) continue;
      starts[g] = i;
      ends[g] = groupEnd(i, g);
      headed += heads[g].reduce((h, s) => h + advance(s), 0);
    }
    if (afterFooter) newPage({ row, from: i, to: i + 1, record: i + 1 });
    afterFooter = false;
    // a group heading stays with its first row
    if (headed && used && y + headed + Math.min(detailHeight, footTop - top) > footTop + 0.5) {
      newPage({ row, from: i, to: i + 1, record: i + 1 });
    }
    for (let g = 0; g < levels; g += 1) {
      if (starts[g] === i) print(heads[g], { row, from: i, to: ends[g], record: i + 1 });
    }
    print(details, { row, from: i, to: i + 1, record: i + 1 });
    for (let g = levels - 1; g >= 0; g -= 1) {
      if (ends[g] !== i + 1) continue;
      endGroupLines(g, false);
      print(feet[g], { row, from: starts[g], to: ends[g], record: i + 1 });
      endGroupLines(g, true);
      if (feet[g].some((s) => s.after) && i + 1 < rows.length) afterFooter = true;
    }
  });

  const lastRow = everything(rows[rows.length - 1] ?? {});
  if (rows.length) {
    if (spec.totalOnOwnPage) newPage(lastRow, false);
    print(band("RF"), lastRow);
  }
  closePage(lastRow, true);

  return (pages) => {
    for (const n of pageNumbers) {
      doc.setPage(n.page);
      const text = n.text.replace("$pageNo", String(n.page)).replace("$page", `Page ${n.page} of ${pages}`);
      drawText(n.o, n.top, [text], Boolean(n.o.bold));
    }
  };
}
