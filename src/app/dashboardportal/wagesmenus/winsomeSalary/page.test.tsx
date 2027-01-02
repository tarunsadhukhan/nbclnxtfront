import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import WinsomeSalaryPage from "./page";

const fetchWithCookie = vi.hoisted(() => vi.fn());
vi.mock("@/utils/apiClient2", () => ({ fetchWithCookie }));
vi.mock("@mui/x-data-grid", () => ({ DataGrid: () => null })); // imports CSS node cannot load
const sidebar = vi.hoisted(() => ({ selectedBranches: [110] }));
vi.mock("@/components/dashboard/sidebarContext", () => ({ useSidebarContext: () => sidebar }));

const period = (code: string, name: string, locked: boolean, attendance: Record<string, number>) => ({
  code, name, from_date: "2026-12-01", to_date: "2026-12-31", locked, attendance, processed: { STAFF: 7 },
});
const setup = {
  sub_groups: ["STAFF", "SUB-STAFF"],
  periods: [period("S20261202", "DEC/26/02", false, { STAFF: 7 }), period("S20261102", "NOV/26/02", true, { STAFF: 31 })],
};
const summary = {
  period_name: "DEC/26/02", sub_group: "STAFF", employees: 7, gross: 250000, total_deduction: 7930, net_pay: 242070, no_rate: 1,
};
const posted = () => fetchWithCookie.mock.calls.filter((c) => c[1] === "POST").map((c) => c[2]);

const pick = async (label: RegExp, option: string) => {
  fireEvent.mouseDown(await screen.findByLabelText(label));
  fireEvent.click(await screen.findByRole("option", { name: option }));
};

describe("Winsome Salary", () => {
  beforeEach(() => {
    fetchWithCookie.mockReset();
    fetchWithCookie.mockImplementation(async (url: string) => {
      if (url.includes("salary_setup")) return { data: { data: setup }, error: null };
      if (url.includes("salary_run")) return { data: { message: "Staff Salary Processed ..", data: summary }, error: null };
      return { data: { data: [] }, error: null };
    });
  });

  it("asks for the sub group and period before processing", async () => {
    render(<WinsomeSalaryPage />);
    await waitFor(() => expect(fetchWithCookie).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Process" }));
    expect(await screen.findByText("Period Cannot Be left Blank.")).toBeTruthy();
    expect(posted()).toEqual([]);
  });

  it("processes the chosen month and sub group after the question", async () => {
    render(<WinsomeSalaryPage />);
    await waitFor(() => expect(fetchWithCookie).toHaveBeenCalled());
    await pick(/SubGroup/, "STAFF");
    await pick(/Period/, "DEC/26/02 (S20261202)");
    expect(screen.getByDisplayValue("31/12/2026")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Process" }));
    expect(await screen.findByText(/7 rows already processed are replaced/)).toBeTruthy();
    expect(posted()).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Yes" }));
    expect(await screen.findByText(/Net Pay 2,42,070.00/)).toBeTruthy();
    expect(screen.getByText(/1 employee\(s\) have no basic/)).toBeTruthy();
    expect(posted()).toEqual([{ branch_id: 110, pcode: "S20261202", sub_group: "STAFF" }]);
  });

  it("does not process a locked month or one without attendance", async () => {
    render(<WinsomeSalaryPage />);
    await waitFor(() => expect(fetchWithCookie).toHaveBeenCalled());
    await pick(/SubGroup/, "STAFF");
    await pick(/Period/, "NOV/26/02 (S20261102) - Locked");
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Process" }).disabled).toBe(true);
    await pick(/Period/, "DEC/26/02 (S20261202)");
    await pick(/SubGroup/, "SUB-STAFF");
    expect(await screen.findByText(/No Staff Attendance with payable days/)).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Process" }).disabled).toBe(true);
  });
});
