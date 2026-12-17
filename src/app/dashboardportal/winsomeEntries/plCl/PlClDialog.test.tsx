import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PlClDialog from "./PlClDialog";
import { blankRow, payOf } from "./gridRows";
import type { PlClDocRow, Worker } from "./types";

const fetchWithCookie = vi.hoisted(() => vi.fn());
vi.mock("@/utils/apiClient2", () => ({ fetchWithCookie }));
vi.mock("@/components/reports/reportDates", () => ({ todayIso: () => "2026-12-10" }));

const periods = [
  { value: "2026-11-30", from: "2026-11-16", label: "30-11-2026 (NOV/26/02)" },
  { value: "2026-12-15", from: "2026-12-01", label: "15-12-2026 (DEC/26/01)" },
];
const worker = (ecode: string, over: Partial<Worker> = {}): Worker => ({
  ecode, ename: `NAME ${ecode}`, egroup: "PERMANENT", dept_name: "Batching", pl: 5, cl: 2,
  basic: 78.35, basic_hr: 48, inc: 12.5, inc_hr: 48, da: 12102.2, da_hr: 208, ...over,
});
const line = {
  ecode: "100", ename: "NAME 100", egroup: "PERMANENT", dept_name: "Batching", op_pl: 5, op_cl: 2,
  from_date: "2026-11-20", to_date: "2026-11-21", leave: "PL", days: 2, rate: 78.35, earn: 900, ded: 97, net: 803,
};
const row = { id: 819, doc_entry: 819, fne_date: "2026-11-30", editable: true } as PlClDocRow;

let editable: boolean;
const posted = () => fetchWithCookie.mock.calls.filter((c) => c[1] === "POST").map((c) => c[2]);
const open = async (doc?: PlClDocRow) => {
  const onSaved = vi.fn();
  render(<PlClDialog open branchId={110} doc={doc} onClose={vi.fn()} onSaved={onSaved} />);
  await screen.findByLabelText(/Entry Date/);
  if (!doc || editable) {
    await waitFor(() => expect((screen.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(false));
  }
  return onSaved;
};
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const choose = async (input: HTMLElement, option: string) => {
  fireEvent.mouseDown(input);
  fireEvent.click(await screen.findByRole("option", { name: option }));
};
const pickWorker = async (code: string) => {
  const inputs = screen.getAllByPlaceholderText("E. Code / name");
  await choose(inputs[inputs.length - 1], `${code} - NAME ${code}`);
};
const addLine = async (no: number, code: string, from: string, to: string, leave: string) => {
  await pickWorker(code);
  type(`Line ${no} From Date`, from);
  type(`Line ${no} To Date`, to);
  await choose(screen.getByLabelText(`Line ${no} PL / CL`), leave);
};
const save = () => fireEvent.click(screen.getByRole("button", { name: "Save" }));

describe("PL / CL entry", { timeout: 20_000 }, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    editable = true;
    fetchWithCookie.mockImplementation(async (url: string, method: string) => {
      if (method === "POST") return { data: { message: "Data Saved Successfully" }, error: null };
      if (url.includes("setup")) return { data: { data: { periods } }, error: null };
      if (url.includes("workers")) return { data: { data: [worker("100"), worker("200")] }, error: null };
      return {
        data: { data: { ...row, pname: "NOV/26/02", doc_date: "2026-11-21", editable, lines: [line] } }, error: null,
      };
    });
  });

  it.each([
    [9, 78.35, "PERMANENT", 4325.5, 465, 3861],
    [2, 600.15, "RETIRE", 1135.16, 9, 1126],
    [14, 3120.75, "X", 13827.49, 1487, 12340],
  ])("shows the pay the backend works out: %i days at %d (%s)", (days, rate, egroup, earn, ded, net) => {
    const r = {
      ...blankRow(), ecode: "100", from_date: "2026-12-01", to_date: `2026-12-${String(days).padStart(2, "0")}`,
      leave: "PL" as const, rate: String(rate),
    };
    expect(payOf(r, worker("100", { egroup }))).toEqual({ earn, ded, net });
  });

  it("starts at the running fortnight, warns it closes the earlier one, and saves typed lines", async () => {
    const onSaved = await open();
    expect((screen.getByLabelText(/F\/N E. Date/) as HTMLInputElement).value).toBe(periods[1].label);
    expect(screen.getByText(/ending 30-11-2026/)).toBeTruthy();
    await addLine(1, "100", "2026-12-02", "2026-12-04", "PL");
    expect((screen.getByLabelText("Line 1 Basic Rate") as HTMLInputElement).value).toBe("78.35");
    type("Line 1 Basic Rate", "80");
    await addLine(2, "200", "2026-12-05", "2026-12-05", "CL");
    expect(screen.getByText("PL 3 / CL 1")).toBeTruthy();
    save();
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(posted()).toEqual([{
      branch_id: 110, doc_entry: null, fne_date: "2026-12-15", doc_date: "2026-12-10",
      lines: [
        { ecode: "100", from_date: "2026-12-02", to_date: "2026-12-04", leave: "PL", rate: 80 },
        { ecode: "200", from_date: "2026-12-05", to_date: "2026-12-05", leave: "CL", rate: 78.35 },
      ],
    }]);
  });

  it.each([
    ["2026-12-01", "2026-12-06", "PL", /6 day\(s\) PL taken by 100, balance PL is 5/],
    ["2026-11-30", "2026-12-01", "PL", /dates must be from 01-12-2026 to 15-12-2026/],
    ["2026-12-03", "2026-12-02", "CL", /To Date can't be earlier/],
  ])("refuses %s to %s %s and sends nothing", async (from, to, leave, message) => {
    await open();
    await addLine(1, "100", from, to, leave);
    save();
    expect(await screen.findByText(message)).toBeTruthy();
    expect(posted()).toEqual([]);
  });

  it("keeps the saved pay of an unchanged line and works it out again once changed", async () => {
    await open(row);
    expect(screen.getByText("Edit PL / CL - Entry 819")).toBeTruthy();
    expect((screen.getByLabelText(/F\/N E. Date/) as HTMLInputElement).disabled).toBe(true);
    const first = screen.getByLabelText("Line 1 Basic Rate").closest("tr") as HTMLElement;
    expect(within(first).getByText("803.00")).toBeTruthy();
    type("Line 1 Basic Rate", "90");
    expect(within(first).queryByText("803.00")).toBeNull();
    save();
    await waitFor(() => expect(posted()[0]).toMatchObject({ doc_entry: 819, lines: [{ ecode: "100", rate: 90 }] }));
  });

  it("shows a closed fortnight as view only", async () => {
    editable = false;
    await open({ ...row, editable: false });
    expect(await screen.findByText("View PL / CL - Entry 819")).toBeTruthy();
    for (const name of ["Save", "Delete Entry"]) expect(screen.queryByRole("button", { name })).toBeNull();
  });
});
