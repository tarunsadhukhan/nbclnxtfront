import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import type { GridRowSelectionModel } from "@mui/x-data-grid";
import type { LeaveProcessRow } from "../types/leaveRequestTypes";
import { filterLeaves } from "../utils/leaveProcess";
import LeaveCancellation from "./LeaveCancellation";
import LeaveProcess from "./LeaveProcess";

interface StubProps {
  rows: LeaveProcessRow[];
  rowSelectionModel: GridRowSelectionModel;
  onRowSelectionModelChange: (model: GridRowSelectionModel) => void;
}

// vitest cannot load the grid's css; the stub is a tick box per row.
vi.mock("@mui/x-data-grid", () => ({
  DataGrid: ({ rows, rowSelectionModel, onRowSelectionModelChange }: StubProps) => (
    <div>
      {rows.map((r) => (
        <input
          key={r.id}
          type="checkbox"
          aria-label={r.eb_no}
          checked={rowSelectionModel.ids.has(r.id)}
          onChange={() => {
            const ids = new Set(rowSelectionModel.ids);
            if (!ids.delete(r.id)) ids.add(r.id);
            onRowSelectionModelChange({ type: "include", ids });
          }}
        />
      ))}
    </div>
  ),
}));

const api = vi.hoisted(() => ({
  fetchLeaveCancelList: vi.fn(),
  cancelLeaves: vi.fn(),
  fetchLeaveProcessList: vi.fn(),
  processLeaves: vi.fn(),
}));
vi.mock("@/utils/hrmsService", () => api);

const row = (id: number, extra: Partial<LeaveProcessRow> = {}): LeaveProcessRow => ({
  id, doc_no: id, eb_no: `EB${id}`, worker_name: "W", department: "D",
  leave_from_date: "2026-12-01", leave_to_date: "2026-12-05", leave_days: 5,
  period_name: "DEC/26/01", fn_end_date: "2026-12-15", processed_period: null, wages_run: false, already_paid: false, ...extra,
});
const periods = [{ pay_period_id: 161, name: "DEC/26/01", from_date: "2026-12-01", to_date: "2026-12-15", wages_run: true }];
const tick = (id: number) => fireEvent.click(screen.getByLabelText(`EB${id}`));
const isTicked = (id: number) => (screen.getByLabelText(`EB${id}`) as HTMLInputElement).checked;

beforeEach(() => {
  vi.clearAllMocks();
  api.fetchLeaveProcessList.mockResolvedValue({
    data: { data: [row(1), row(2), row(3, { fn_end_date: "2026-11-30" })], periods },
    error: null,
  });
  api.fetchLeaveCancelList.mockResolvedValue({
    data: { data: [row(1), row(2, { processed_period: "DEC/26/01", wages_run: true })] },
    error: null,
  });
  api.processLeaves.mockResolvedValue({ data: { message: "2 leaves processed", count: 2 }, error: null });
  api.cancelLeaves.mockResolvedValue({ data: { message: "1 leave cancelled", count: 1 }, error: null });
});

it("processes the ticked leaves in the chosen period, and not without one", async () => {
  render(<LeaveProcess branchId="87" branchName="MILL" />);
  fireEvent.click(await screen.findByRole("button", { name: "Process (3)" }));
  expect(await screen.findByText(/Select the period/)).toBeTruthy();
  expect(screen.queryByRole("dialog")).toBeNull();

  fireEvent.mouseDown(screen.getByRole("combobox", { name: /Period/ }));
  fireEvent.click(await screen.findByRole("option", { name: "DEC/26/01" }));
  tick(1);
  fireEvent.click(screen.getByRole("button", { name: "Process (2)", hidden: true }));
  expect(await screen.findByText(/2 leaves \(10 days\) will be paid in DEC\/26\/01, F\/N ending 15\/12\/2026/)).toBeTruthy();
  expect(screen.getByText(/already been run for DEC\/26\/01\. Run them again, or 2 leaves/)).toBeTruthy();
  expect(screen.getByText(/1 of them was entered in a different/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Yes, process" }));
  expect(await screen.findByText("2 leaves processed")).toBeTruthy();
  expect(api.processLeaves).toHaveBeenCalledWith({ branch_id: 87, pay_period_id: 161, leave_transaction_ids: [2, 3] });
  await waitFor(() => expect(api.fetchLeaveProcessList).toHaveBeenCalledTimes(2));
});

// The popup is slow to draw on a loaded machine.
it("processes only the leaves the filter shows", { timeout: 15000 }, async () => {
  api.fetchLeaveProcessList.mockResolvedValue({
    data: {
      data: [row(1, { worker_name: "ARUN DAS" }), row(2, { worker_name: "ARUN ROY", department: "SPINNING" }),
        row(3, { worker_name: "BIMAL DAS" })],
      periods,
    },
    error: null,
  });
  render(<LeaveProcess branchId="87" branchName="MILL" />);
  await screen.findByRole("button", { name: "Process (3)" });
  fireEvent.mouseDown(screen.getByRole("combobox", { name: /Period/ }));
  fireEvent.click(await screen.findByRole("option", { name: "DEC/26/01" }));

  fireEvent.click(screen.getByRole("button", { name: "Filter" }));
  fireEvent.change(await screen.findByLabelText("Worker Name"), { target: { value: "arun" } });
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Department" }));
  expect((await screen.findAllByRole("option")).map((o) => o.textContent)).toEqual(["D", "SPINNING"]);
  fireEvent.click(screen.getByRole("option", { name: "SPINNING" }));
  fireEvent.click(screen.getByRole("button", { name: "Submit" }));

  fireEvent.click(await screen.findByRole("button", { name: "Process (1)", hidden: true }));
  expect(screen.queryByLabelText("EB1")).toBeNull();
  fireEvent.click(await screen.findByRole("button", { name: "Yes, process" }));
  await waitFor(() => expect(api.processLeaves).toHaveBeenCalledWith(
    { branch_id: 87, pay_period_id: 161, leave_transaction_ids: [2] }));
  expect(await screen.findByText("2 leaves processed")).toBeTruthy();

  fireEvent.click(await screen.findByRole("button", { name: "Clear Filters", hidden: true }));
  expect(await screen.findByRole("button", { name: "Process (3)", hidden: true })).toBeTruthy();
});

it("filters leaves by dates, code, period and already paid", () => {
  const rows = [
    row(1), row(2, { leave_from_date: "2026-11-28T00:00:00", leave_to_date: "2026-12-02" }),
    row(3, { fn_end_date: "2026-11-30T00:00:00", period_name: "NOV/26/02", already_paid: true }),
  ];
  const ids = (filters: Record<string, string>) => filterLeaves(rows, filters).map((r) => r.id);
  expect(ids({})).toEqual([1, 2, 3]);
  expect(ids({ from_date: "2026-12-01" })).toEqual([1, 3]);
  expect(ids({ to_date: "2026-12-02" })).toEqual([2]);
  expect(ids({ eb_no: "eb2" })).toEqual([2]);
  expect(ids({ fn_end_date: "2026-11-30" })).toEqual([3]);
  expect(ids({ period_name: "DEC/26/01" })).toEqual([1, 2]);
  expect(ids({ already_paid: "N" })).toEqual([1, 2]);
});

it("cancels only the ticked leaves, after confirming", async () => {
  render(<LeaveCancellation branchId="87" branchName="MILL" />);
  await screen.findByLabelText("EB2");
  expect(isTicked(1) || isTicked(2)).toBe(false);
  tick(2);
  fireEvent.click(screen.getByRole("button", { name: "Cancel Leave (1)" }));
  expect(await screen.findByText(/1 leave \(5 days\) will be cancelled/)).toBeTruthy();
  expect(screen.getByText(/Run the wages again for that fortnight: DEC\/26\/01/)).toBeTruthy();
  expect(api.cancelLeaves).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Yes, cancel leave" }));
  expect(await screen.findByText("1 leave cancelled")).toBeTruthy();
  expect(api.cancelLeaves).toHaveBeenCalledWith({ branch_id: 87, leave_transaction_ids: [2] });
  await screen.findByLabelText("EB2");
  expect(isTicked(2)).toBe(false);
});

it("lists only the leaves the cancellation filter matches, and drops the ticks", { timeout: 15000 }, async () => {
  render(<LeaveCancellation branchId="87" branchName="MILL" />);
  await screen.findByLabelText("EB1");
  tick(1);
  fireEvent.click(screen.getByRole("button", { name: "Filter" }));
  fireEvent.mouseDown(await screen.findByRole("combobox", { name: "Processed In" }));
  expect((await screen.findAllByRole("option")).map((o) => o.textContent)).toEqual(["DEC/26/01"]);
  fireEvent.click(screen.getByRole("option", { name: "DEC/26/01" }));
  fireEvent.mouseDown(screen.getByRole("combobox", { name: "Wages Run" }));
  fireEvent.click(await screen.findByRole("option", { name: "Yes" }));
  fireEvent.click(screen.getByRole("button", { name: "Submit" }));

  await waitFor(() => expect(screen.queryByLabelText("EB1")).toBeNull());
  expect(await screen.findByLabelText("EB2")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Cancel Leave (0)", hidden: true })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Clear Filters", hidden: true }));
  expect(await screen.findByLabelText("EB1")).toBeTruthy();
  expect(isTicked(1) || isTicked(2)).toBe(false);
});

it("shows the reason of the backend and keeps the ticks", async () => {
  api.cancelLeaves.mockResolvedValue({ data: null, error: "Leave 1 is already cancelled" });
  render(<LeaveCancellation branchId="87" branchName="MILL" />);
  await screen.findByLabelText("EB1");
  tick(1);
  fireEvent.click(screen.getByRole("button", { name: "Cancel Leave (1)" }));
  fireEvent.click(await screen.findByRole("button", { name: "Yes, cancel leave" }));
  expect(await screen.findByText("Leave 1 is already cancelled")).toBeTruthy();
  expect(isTicked(1)).toBe(true);
});

it("ignores a late answer for the previous branch", async () => {
  let answerOld: (value: unknown) => void = () => {};
  api.fetchLeaveProcessList
    .mockReturnValueOnce(new Promise((resolve) => { answerOld = resolve; }))
    .mockResolvedValueOnce({ data: { data: [row(9)], periods }, error: null });
  const { rerender } = render(<LeaveProcess branchId="87" branchName="MILL" />);
  rerender(<LeaveProcess branchId="88" branchName="MILL" />);
  await screen.findByLabelText("EB9");
  answerOld({ data: { data: [row(1)], periods }, error: null });
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(screen.queryByLabelText("EB1")).toBeNull();
  expect(screen.getByRole("button", { name: "Process (1)" })).toBeTruthy();
});
