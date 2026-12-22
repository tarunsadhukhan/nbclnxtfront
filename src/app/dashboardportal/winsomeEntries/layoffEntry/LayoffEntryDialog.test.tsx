import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LayoffEntryDialog from "./LayoffEntryDialog";
import type { LayoffDocRow } from "./types";

const fetchWithCookie = vi.hoisted(() => vi.fn());
vi.mock("@/utils/apiClient2", () => ({ fetchWithCookie }));
vi.mock("@/components/reports/reportDates", () => ({ todayIso: () => "2026-11-20" }));

const setup = {
  shifts: [{ value: "A", label: "A (8 hrs)" }],
  depts: [{ value: "11", label: "11 - Batching" }, { value: "12", label: "12 - Carding" }],
  ocps: [
    { dept_code: "11", value: "01", label: "01 - Feeder" },
    { dept_code: "12", value: "02", label: "02 - Carder" },
  ],
};
const worker = (ecode: string, work_hr: number) => ({
  entry_id: `E${ecode}`, ecode, ename: `NAME ${ecode}`, grade: "G", work_type: "W", work_hr,
});
const key = { wdate: "2026-11-20", wshift: "A", dept_code: "11", ocp_code: "01" };
const docRow = {
  ...key, id: "x", dept_name: "Batching", ocp_name: "Feeder", line_count: 1, layoff_hr: 2, editable: true,
} as LayoffDocRow;

let doc: { data: unknown[]; editable: boolean };
let workers: unknown[];
const posted = () => fetchWithCookie.mock.calls.filter((c) => c[1] === "POST").map((c) => c[2]);

const open = async (row?: LayoffDocRow) => {
  const onSaved = vi.fn();
  render(<LayoffEntryDialog open branchId={110} doc={row} onClose={vi.fn()} onSaved={onSaved} />);
  await screen.findByLabelText(/Department/);
  return onSaved;
};
const pick = async (label: RegExp, option: string) => {
  fireEvent.mouseDown(screen.getByLabelText(label));
  fireEvent.click(await screen.findByRole("option", { name: option }));
};
const pickKey = async () => {
  await pick(/W. Shift/, "A (8 hrs)");
  await pick(/Department/, "11 - Batching");
  await pick(/Occupation/, "01 - Feeder");
};
const fill = async (hours: string) => {
  fireEvent.change(screen.getByLabelText("LOF Hr"), { target: { value: hours } });
  const button = screen.getByRole("button", { name: "Fill" }) as HTMLButtonElement;
  await waitFor(() => expect(button.disabled).toBe(false));
  fireEvent.click(button);
};
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

describe("layoff entry", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    doc = { data: [], editable: true };
    workers = [worker("100", 8), worker("200", 1.5), worker("300", 8)];
    fetchWithCookie.mockImplementation(async (url: string, method: string) => {
      if (method === "POST") return { data: { message: "Data Saved Successfully" }, error: null };
      if (url.includes("setup")) return { data: { data: setup }, error: null };
      return { data: url.includes("fill") ? { data: workers } : doc, error: null };
    });
  });

  it("fills workers capped at their hours, lets hours be changed and lines removed, and saves", async () => {
    const onSaved = await open();
    await pickKey();
    await fill("2");
    const second = (await screen.findByLabelText("Line 2 LOF Hr")) as HTMLInputElement;
    expect(second.value).toBe("1.5");
    fireEvent.change(screen.getByLabelText("Line 1 LOF Hr"), { target: { value: "3" } });
    click("Remove line 3");
    click("Save");
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(posted()).toEqual([{
      branch_id: 110, ...key, edit: false, lines: [{ ecode: "100", layoff_hr: 3 }, { ecode: "200", layoff_hr: 1.5 }],
    }]);
  });

  it("refuses more layoff than hours worked and sends nothing", async () => {
    await open();
    await pickKey();
    await fill("2");
    fireEvent.change(await screen.findByLabelText("Line 1 LOF Hr"), { target: { value: "9" } });
    click("Save");
    expect(await screen.findByText(/Line 1: LOF Hr of 100 must be between 0 and the 8/)).toBeTruthy();
    expect(posted()).toEqual([]);
  });

  it("clears the lines and occupation when the department changes", async () => {
    await open();
    await pickKey();
    await fill("2");
    await screen.findByLabelText("Line 1 LOF Hr");
    await pick(/Department/, "12 - Carding");
    expect(screen.queryByLabelText("Line 1 LOF Hr")).toBeNull();
    expect((screen.getByLabelText(/Occupation/) as HTMLInputElement).value).toBe("");
  });

  it("says so when the attendance is not processed", async () => {
    workers = [];
    await open();
    await pickKey();
    await fill("2");
    expect(await screen.findByText(/No approved daily attendance/)).toBeTruthy();
  });

  it("opens an entry that already exists, with its key fixed", async () => {
    doc = { data: [{ ...worker("100", 8), layoff_hr: 2 }], editable: true };
    const onSaved = await open();
    await pickKey();
    expect(await screen.findByText("Edit Layoff Entry")).toBeTruthy();
    expect((screen.getByLabelText(/Department/) as HTMLInputElement).disabled).toBe(true);
    click("Save");
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(posted()[0]).toMatchObject({ edit: true, lines: [{ ecode: "100", layoff_hr: 2 }] });
  });

  it("shows a locked period as view only", async () => {
    doc = { data: [{ ...worker("100", 8), layoff_hr: 2 }], editable: false };
    await open({ ...docRow, editable: false });
    expect(await screen.findByText("View Layoff Entry")).toBeTruthy();
    for (const name of ["Save", "Fill", "Delete Entry"]) expect(screen.queryByRole("button", { name })).toBeNull();
  });
});
