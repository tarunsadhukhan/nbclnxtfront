import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CreateLeaveRequestPage from "./page";

const api = vi.hoisted(() => ({
  createLeaveRequest: vi.fn(),
  fetchLeaveLedgerByEb: vi.fn(),
  fetchLeaveTypeOptions: vi.fn(),
  fetchWorkerByEbNo: vi.fn(),
}));
const router = vi.hoisted(() => ({ push: vi.fn() }));
const params = vi.hoisted(() => new URLSearchParams());

vi.mock("@/utils/hrmsService", () => ({
  ...api,
  approveLeaveRequest: vi.fn(),
  rejectLeaveRequest: vi.fn(),
  updateLeaveRequest: vi.fn(),
  fetchLeaveRequestById: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => params,
}));
vi.mock("@/hooks/use-selected-company-coid", () => ({
  useSelectedCompanyCoId: () => ({ coId: "106" }),
}));
const sidebar = vi.hoisted(() => ({
  selectedCompany: { branches: [{ branch_id: 87, branch_name: "MILL" }] },
  selectedBranches: [87],
}));
vi.mock("@/components/dashboard/sidebarContext", () => ({
  useSidebarContext: () => sidebar,
}));

const fill = async (toDate: string, period: string | null = "DEC/26/01") => {
  render(<CreateLeaveRequestPage />);
  const code = screen.getByLabelText(/Employee Code/);
  fireEvent.change(code, { target: { value: "010135" } });
  fireEvent.blur(code);
  await screen.findByDisplayValue("MOHINDER PASWAN");
  fireEvent.mouseDown(screen.getByLabelText(/Leave Type/));
  fireEvent.click(await screen.findByRole("option", { name: "PAID LEAVE" }));
  if (period) {
    fireEvent.mouseDown(screen.getByLabelText(/Period/));
    fireEvent.click(await screen.findByRole("option", { name: period }));
  }
  fireEvent.change(screen.getByLabelText(/From Date/), { target: { value: "2026-12-01" } });
  fireEvent.change(screen.getByLabelText(/To Date/), { target: { value: toDate } });
  fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: "x" } });
  fireEvent.click(screen.getByRole("button", { name: "Create" }));
};

describe("paid leave balance on the leave request form", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api.createLeaveRequest.mockResolvedValue({ data: {} });
    api.fetchLeaveTypeOptions.mockResolvedValue({
      data: { data: [{ leave_type_id: 53, leave_type_code: "L", leave_type_description: "PAID LEAVE" }] },
    });
    api.fetchWorkerByEbNo.mockResolvedValue({
      data: { data: { eb_id: 1, eb_no: "010135", worker_name: "MOHINDER PASWAN", emp_status: 35 } },
    });
    api.fetchLeaveLedgerByEb.mockResolvedValue({
      data: { data: { ledgers: [], entitlements: [{ leave_type_id: 53, years: [{ leave_year: 2025, balance: 12 }] }],
        periods: [{ pay_period_id: 161, name: "DEC/26/01", from_date: "2026-12-01", to_date: "2026-12-15" }] } },
    });
  });

  it("shows the year balance and blocks a leave above it", async () => {
    await fill("2026-12-13");
    expect(screen.getByRole("row", { name: "1 2025 12 12" })).toBeTruthy();
    expect(await screen.findByText(/Leave days \(13\) exceed the paid leave balance \(12\)/)).toBeTruthy();
    expect(api.createLeaveRequest).not.toHaveBeenCalled();
  });

  it("saves a leave within the balance", async () => {
    await fill("2026-12-12");
    await waitFor(() => expect(api.createLeaveRequest).toHaveBeenCalledTimes(1));
    expect(api.createLeaveRequest.mock.calls[0][0]).toMatchObject({ pay_period_id: 161 });
  });

  it("needs a period and a leave that ends within it", async () => {
    await fill("2026-12-16");
    expect(await screen.findByText(/cannot be after the end of the period/)).toBeTruthy();
    expect(api.createLeaveRequest).not.toHaveBeenCalled();
  });

  it("does not save without a period", async () => {
    await fill("2026-12-05", null);
    expect(await screen.findByText("Period is required for a paid leave")).toBeTruthy();
    expect(api.createLeaveRequest).not.toHaveBeenCalled();
  });
});
