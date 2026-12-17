import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import StaffDialog from "./StaffDialog";
import { ATTN_FORM, RATE_FORM, calc, monthEnd } from "./staffForms";
import type { StaffDocRow, StaffForm } from "./staffForms";

const fetchWithCookie = vi.hoisted(() => vi.fn());
vi.mock("@/utils/apiClient2", () => ({ fetchWithCookie }));
vi.mock("@/components/reports/reportDates", () => ({ todayIso: () => "2026-12-16" }));

const setup = {
  groups: [{ value: "PERMANENT|STAFF", label: "PERMANENT / STAFF (45)" }],
  periods: ["2026-10-31", "2026-11-30", "2026-12-31"].map((v) => ({ value: v, label: v })),
};
const rate = (ecode: string, BasicAmt: number) => ({ ecode, ename: `N${ecode}`, BasicAmt, DAAmt: 0, PF: "Y", TDS: "N" });
const docRow = {
  id: "x", edate: "2026-11-30", egroup: "PERMANENT", sub_group: "STAFF", line_count: 1, editable: true,
} as StaffDocRow;

let doc: Record<string, unknown>;
const posted = () => fetchWithCookie.mock.calls.filter((c) => c[1] === "POST").map((c) => c[2]);
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

const open = async (form: StaffForm, row?: StaffDocRow) => {
  const onSaved = vi.fn();
  render(<StaffDialog form={form} open branchId={110} doc={row} onClose={vi.fn()} onSaved={onSaved} />);
  const group = await screen.findByLabelText(/Sub Group/);
  if (!row) {
    fireEvent.mouseDown(group);
    fireEvent.click(await screen.findByRole("option", { name: "PERMANENT / STAFF (45)" }));
    await waitFor(() => expect((screen.getByRole("button", { name: "Fill" }) as HTMLButtonElement).disabled).toBe(false));
  }
  return onSaved;
};

describe("winsome staff entries", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchWithCookie.mockImplementation(async (url: string, method: string) => {
      if (method === "POST") return { data: { message: "Data Saved Successfully" }, error: null };
      return { data: { data: url.includes("setup") ? setup : doc }, error: null };
    });
  });

  it("enters a rate for one employee, starting from the rate in force", async () => {
    doc = { lines: [], staff: [rate("100", 5000), rate("200", 6000)], editable: true };
    const onSaved = await open(RATE_FORM);
    expect(screen.getByDisplayValue("2026-12-31")).toBeTruthy();
    fireEvent.mouseDown(screen.getByLabelText("Add Employee"));
    fireEvent.click(await screen.findByRole("option", { name: "200 - N200" }));
    fireEvent.change(screen.getByLabelText("Line 1 Basic"), { target: { value: "6500.5" } });
    fireEvent.click(screen.getByLabelText("Line 1 TDS"));
    click("Save");
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(posted()[0]).toMatchObject({
      edate: "2026-12-31", egroup: "PERMANENT", sub_group: "STAFF", edit: false,
      lines: [{ ecode: "200", BasicAmt: 6500.5, DAAmt: 0, PF: "Y", TDS: "Y", ESI: "N" }],
    });
    expect(posted()[0].lines).toHaveLength(1);
  });

  it("refuses a rate without basic", async () => {
    doc = { lines: [], staff: [rate("100", 0)], editable: true };
    await open(RATE_FORM);
    click("Fill");
    click("Save");
    expect(await screen.findByText("Line 1: please enter the Basic Amount")).toBeTruthy();
    expect(posted()).toEqual([]);
  });

  it("fills attendance for the last finished month and works out absent and payable days", async () => {
    doc = { lines: [], staff: [{ ecode: "100", ename: "A", TDSAmt: 50 }], editable: true, days: 30 };
    const onSaved = await open(ATTN_FORM);
    expect(screen.getByDisplayValue("2026-11-30")).toBeTruthy();
    click("Fill");
    expect((screen.getByLabelText("Line 1 Present") as HTMLInputElement).value).toBe("30");
    fireEvent.change(screen.getByLabelText("Line 1 CL"), { target: { value: "2" } });
    click("Save");
    expect(await screen.findByText(/can't be more than the 30 days/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Line 1 Present"), { target: { value: "25" } });
    click("Save");
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(posted()).toHaveLength(1);
    expect(posted()[0]).toMatchObject({ cal_days: 30, lines: [{ PresentDay: 25, CLDay: 2, TDSAmt: 50 }] });
    expect(posted()[0].lines[0]).not.toHaveProperty("AbsentDay");
  });

  it("opens a saved entry with its key fixed, and a closed one as view only", async () => {
    doc = { lines: [{ ecode: "100", ename: "A", PresentDay: 20, CalculativeDay: 26 }], staff: [], editable: true, days: 30 };
    const onSaved = await open(ATTN_FORM, docRow);
    expect(await screen.findByText("Edit Staff Attendance")).toBeTruthy();
    expect((screen.getByLabelText(/Sub Group/) as HTMLInputElement).disabled).toBe(true);
    click("Save");
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(posted()[0]).toMatchObject({ edit: true, cal_days: 26 });

    doc = { ...doc, editable: false };
    await open(ATTN_FORM, { ...docRow, editable: false, id: "y" });
    expect(await screen.findByText("View Staff Attendance")).toBeTruthy();
  });

  it("calculates days and month ends", () => {
    const v = { PresentDay: "25.5", RestDay: "2", CLDay: "1", AdjDay: "1" };
    expect([calc("AbsentDay", v, 31), calc("PayableDay", v, 31)]).toEqual([2.5, 29.5]);
    expect([monthEnd("2028-02-10"), monthEnd("2026-12-16"), monthEnd("2026-11-01")]).toEqual(["2028-02-29", "2026-12-31", "2026-11-30"]);
  });
});
