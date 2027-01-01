/**
 * @vitest-environment jsdom
 */
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";
import * as XLSX from "xlsx";

const { fetchMock, sidebar } = vi.hoisted(() => ({
  fetchMock: vi.fn(),
  sidebar: { selectedCompany: { co_id: 7 }, selectedBranches: [9] },
}));
vi.mock("@/utils/apiClient2", () => ({ fetchWithCookie: fetchMock }));
vi.mock("@/components/dashboard/sidebarContext", () => ({ useSidebarContext: () => sidebar }));

import CreateWeavingProductionPage from "./CreateWeavingProductionPage";
import { lpSheetName, readWeavingUpload } from "./weavingUpload";
import type { WeavingProdSetup } from "./types";

const worker = (value: string, emp_code: string | null) => ({ value, emp_code, label: `${emp_code ?? value} - X` });
const SETUP: WeavingProdSetup = {
  employees: [worker("1", "081168"), worker("2", "081176"), worker("3", "048114"), worker("4", "48114"), worker("99", null)],
  shifts: ["A", "B", "C"].map((s) => ({ value: s, label: s })),
  machines: [
    { value: "21", label: "S021", machine_type: "SACK" },
    { value: "22", label: "S022", machine_type: "SACK" },
    { value: "65", label: "H065", machine_type: "HESS" },
  ],
  qualities: [
    { value: "544", label: "0101 - H", quality_code: "0101", quality_rate: 0.003544, quality_type: "HESS" },
    { value: "388", label: "0101 - S", quality_code: "0101", quality_rate: 1, quality_type: "SACK" },
  ],
};
const HEAD = ["SL", "C.NO.", "NAME", "MC-1", "MC-2", "LINE NO.", "WK HRS", "PROD", "SHIFT"];

function book(rows: unknown[][], name = "LP301126"): ArrayBuffer {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["x"]]), "LP151126");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), name);
  return XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}
const parse = (rows: unknown[][], name?: string) => readWeavingUpload(book(rows, name), "2026-11-30", SETUP);

describe("readWeavingUpload", () => {
  it("names the sheet LP + DDMMYY", () => expect(lpSheetName("2026-11-30")).toBe("LP301126"));

  it("maps rows, restoring dropped zeros, and skips totals", async () => {
    const { rows, issues, summary } = await parse([
      ["NBJCL"], [], HEAD,
      [1, 81168, "X", "S021", "S-22", 2, 16, 8.123456, "A"],
      [2, "081176", "Y", "s21", "", 3, 8, 4, "B"],
      ["", "TOTAL", "", "", "", "", 24, 12.123456, ""],
    ]);
    expect(issues).toEqual([]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      eb_id: 1, machine_id: 21, machine_id2: 22, line_no: "2", quality_id: 388, wk_hrs: "16", prod: "8.123456", shift: "A",
    });
    expect(rows[1]).toMatchObject({ eb_id: 2, machine_id: 21, machine_id2: "", shift: "B" });
    expect(summary).toContain("2 rows loaded from LP301126: Wk Hrs 24, Prod 12.12");
  });

  it("reads the mill's LP columns", async () => {
    const { rows, issues } = await parse([
      ["CNO", "NAME", "UNIT", "CUTS", "HRS", "MCNO1", "MCNO2", "LINE_NO", "SHIFT"],
      [81168, "X", "1", 14.6, 32, "S021", "S022", 8, "B"],
    ]);
    expect(issues).toEqual([]);
    expect(rows).toMatchObject([
      { eb_id: 1, machine_id: 21, machine_id2: 22, line_no: "8", wk_hrs: "32", prod: "14.6", shift: "B", quality_id: 388 },
    ]);
  });

  it("leaves uncertain matches blank and reports the Excel row", async () => {
    const { rows, issues } = await parse([
      HEAD,
      [1, 48114, "", "S021", "S022", 1, 8, 4, "A"], // 048114 or 48114?
      [2, 99, "", "S021", "S999", 1, 8, 4, "A"], // 99 is an eb_id, not a code
      [3, "048114", "", "H065", "", 1, 8, 4, "A"],
      [4, 81168, "", "S021", "", 1, 8, 4, "Z"],
      [5, 81168, "", "S021", "", 1, 8, 0, "A"],
    ]);
    expect(rows.map((r) => r.eb_id)).toEqual(["", "", 3]);
    expect(rows[2].quality_id).toBe("");
    expect(issues).toHaveLength(6);
    expect(issues[0]).toMatch(/^Excel row 2: .*more than one worker/);
    expect(issues[2]).toContain('MC-2 "S999" not found');
  });

  it("explains a missing sheet or column", async () => {
    await expect(parse([HEAD], "LP311026")).rejects.toThrow("Sheet LP301126 not found. Sheets in this file: LP151126, LP311026");
    await expect(parse([["C.NO.", "MC-1", "QTY"], [81168, "S021", 4]])).rejects.toThrow("column CUTS not found");
  });
});

describe("Upload Excel in the Create dialog", { timeout: 20000 }, () => {
  const wait = () => new Promise((r) => setTimeout(r, 300));
  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockImplementation(async (url: string, _m: string, body?: { confirmed_existing: number }) => {
      if (url.includes("setup")) return { data: { data: SETUP }, error: null };
      await wait(); // let the spinner fade in
      return body?.confirmed_existing === 103
        ? { data: { removed: 103, weaving_prod_ids: [50, 51] }, error: null, status: 200 }
        : { data: null, error: "x", status: 409, payload: { detail: { message: "x", existing: 103 } } };
    });
  });
  afterEach(cleanup);

  const posts = () => fetchMock.mock.calls.filter(([, m]) => m === "POST");
  const openWithUpload = async (onSaved = vi.fn()) => {
    render(<CreateWeavingProductionPage open onClose={vi.fn()} onSaved={onSaved} />);
    fireEvent.change(screen.getByLabelText(/Production Date/), { target: { value: "2026-11-30" } });
    await waitFor(() => expect(screen.getByText("Upload Excel")).toBeEnabled());
    const bytes = book([HEAD, [1, 81168, "", "S021", "S022", 2, 16, 8, "A"], [2, 81176, "", "S021", "", 3, 8, 4, "B"]]);
    const file = new File([bytes], "LP FNE-30-11-2026.xlsx");
    Object.defineProperty(file, "arrayBuffer", { value: async () => bytes });
    fireEvent.change(screen.getByLabelText("Weaving production Excel file"), { target: { files: [file] } });
    await screen.findByText(/2 rows loaded from LP301126/);
  };

  it("replaces the date only after confirming, with a spinner and a saved message", async () => {
    const onSaved = vi.fn();
    await openWithUpload(onSaved);
    expect(posts()).toHaveLength(0);

    fireEvent.click(screen.getByText("Save All"));
    await waitFor(() => expect(screen.getByText("Saving...", { selector: "p" })).toBeVisible());
    await screen.findByText(/30\/11\/2026 already has 103/);
    expect(onSaved).not.toHaveBeenCalled();

    fireEvent.click(screen.getByText("Remove and save"));
    await screen.findByText("Saved successfully: 2 rows. 103 earlier entries for this date were removed.");
    expect(posts().map(([, , b]) => b.confirmed_existing)).toEqual([0, 103]);
    expect(posts()[1][2]).toMatchObject({
      branch_id: 9, prod_date: "2026-11-30",
      rows: [{ eb_id: 1, shift: "A", quality_id: 388 }, { eb_id: 2, shift: "B", quality_id: 388 }],
    });
    expect(screen.getAllByText("Saved")).toHaveLength(2);
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it("drops unsaved uploaded rows when the date changes", async () => {
    await openWithUpload();
    fireEvent.change(screen.getByLabelText(/Production Date/), { target: { value: "2026-12-15" } });
    expect(screen.getAllByLabelText(/^Row \d+ prod$/)).toHaveLength(1);
  });
});
