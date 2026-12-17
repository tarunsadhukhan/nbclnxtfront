import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import WagesAdjustmentDialog from "./WagesAdjustmentDialog";
import type { AdjDocRow } from "./types";

const fetchWithCookie = vi.hoisted(() => vi.fn());
vi.mock("@/utils/apiClient2", () => ({ fetchWithCookie }));
vi.mock("@/components/reports/reportDates", () => ({ todayIso: () => "2026-12-16" }));

const setup = {
  last_fne: "2026-08-31",
  periods: [{ value: "2026-12-31", label: "31-12-2026 (DEC/26/02)" }, { value: "2026-12-15", label: "15-12-2026 (DEC/26/01)" }],
  depts: [{ value: "11", label: "11 - Batching" }],
  shifts: [{ value: "A", label: "A (8 hrs)" }],
  employees: [{ value: "096647", label: "096647 - NAND LAL RAI" }, { value: "096657", label: "096657 - SUDHIR THAKUR" }],
};
const saved = { ecode: "096999", ename: "LEFT WORKER", adj_hr: 0, adj_amt: 0, npf_amt: 19.07, pf_amt: 190.73 };
const docRow = {
  id: "x", fne_date: "2026-12-15", dept_code: "11", dept_name: "Batching", wshift: "A", line_count: 1,
  adj_hr: 0, adj_amt: 0, npf_amt: 19.07, pf_amt: 190.73, editable: true,
} as AdjDocRow;

let doc: { data: unknown[]; editable: boolean };
const posted = () => fetchWithCookie.mock.calls.filter((c) => c[1] === "POST").map((c) => c[2]);

const open = async (row?: AdjDocRow) => {
  const onSaved = vi.fn();
  render(<WagesAdjustmentDialog open branchId={110} doc={row} onClose={vi.fn()} onSaved={onSaved} />);
  await screen.findByLabelText(/Department/);
  return onSaved;
};
const pick = async (input: HTMLElement, option: string) => {
  fireEvent.mouseDown(input);
  fireEvent.click(await screen.findByRole("option", { name: option }));
};
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("wages adjustment entry", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    doc = { data: [], editable: true };
    fetchWithCookie.mockImplementation(async (url: string, method: string) => {
      if (method === "POST") return { data: { message: "Data Saved Successfully" }, error: null };
      return { data: url.includes("setup") ? { data: setup } : doc, error: null };
    });
  });

  it("creates an entry for the last completed fortnight", async () => {
    const onSaved = await open();
    expect(screen.getByDisplayValue("15-12-2026 (DEC/26/01)")).toBeTruthy();
    await pick(screen.getByLabelText(/Department/), "11 - Batching");
    await pick(screen.getByLabelText(/Shift/), "A (8 hrs)");
    await pick(screen.getByPlaceholderText("E. Code / name"), "096647 - NAND LAL RAI");
    fireEvent.change(screen.getByLabelText("Line 1 PF Amt"), { target: { value: "190.73" } });
    click("Save");
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(posted()).toEqual([{
      branch_id: 110, fne_date: "2026-12-15", dept_code: "11", wshift: "A", orig: null,
      lines: [{ ecode: "096647", adj_hr: 0, adj_amt: 0, npf_amt: 0, pf_amt: 190.73 }],
    }]);
  });

  it("refuses to save without a department and sends nothing", async () => {
    await open();
    click("Save");
    expect(await screen.findByText("Department can't be blank")).toBeTruthy();
    expect(posted()).toEqual([]);
  });

  it("opens an entry that already exists instead of starting a second one", async () => {
    doc = { data: [saved], editable: true };
    await open();
    await pick(screen.getByLabelText(/Department/), "11 - Batching");
    await pick(screen.getByLabelText(/Shift/), "A (8 hrs)");
    expect(await screen.findByText("Edit Wages Adjustment")).toBeTruthy();
    expect(screen.getByDisplayValue("190.73")).toBeTruthy();
  });

  it("edits an entry, keeping a worker who has left, and sends its original key", async () => {
    doc = { data: [saved], editable: true };
    const onSaved = await open(docRow);
    fireEvent.change(screen.getByLabelText("Line 1 NPF Amt"), { target: { value: "0" } });
    click("Save");
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(posted()[0]).toMatchObject({
      orig: { fne_date: "2026-12-15", dept_code: "11", wshift: "A" },
      lines: [{ ecode: "096999", npf_amt: 0, pf_amt: 190.73 }],
    });
  });

  it("shows a closed fortnight as view only", async () => {
    doc = { data: [saved], editable: false };
    await open({ ...docRow, fne_date: "2024-08-31", editable: false });
    expect(screen.getByText("View Wages Adjustment")).toBeTruthy();
    expect(screen.getByDisplayValue("31-08-2024")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Delete Entry" })).toBeNull();
  });
});
