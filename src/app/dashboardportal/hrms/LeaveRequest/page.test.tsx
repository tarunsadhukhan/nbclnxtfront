/**
 * @vitest-environment jsdom
 */
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";

const { listMock, exportMock, sidebar } = vi.hoisted(() => ({
  listMock: vi.fn(),
  exportMock: vi.fn(),
  sidebar: {
    selectedCompany: { co_id: 7, co_name: "Mill", branches: [{ branch_id: 9, branch_name: "Main" }] },
    selectedBranches: [9],
    hasMenuAccess: () => true,
  },
}));
vi.mock("@/utils/hrmsService", () => ({
  fetchLeaveRequestList: listMock,
  fetchLeaveListPeriods: async () => ({ data: { data: [] }, error: null }),
  fetchLeaveTypeOptions: async () => ({ data: { data: [] }, error: null }),
}));
vi.mock("@/hooks/use-selected-company-coid", () => ({ useSelectedCompanyCoId: () => ({ coId: "7" }) }));
vi.mock("@/components/reports/exportExcel", () => ({ exportRowsToExcel: exportMock }));
vi.mock("@/components/dashboard/sidebarContext", () => ({
  useSidebarContext: () => sidebar,
  useSidebarContextSafe: () => sidebar,
}));
vi.mock("@mui/x-data-grid", () => ({ DataGrid: () => null }));
vi.mock("@/components/ui/muiDataGrid", () => ({ default: () => null }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboardportal/hrms/LeaveRequest",
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("./_components/LeaveAvailableGrid", () => ({ default: () => null }));
vi.mock("./_components/LeaveCancellation", () => ({ default: () => null }));
vi.mock("./_components/LeaveProcess", () => ({ default: () => null }));

import LeaveRequestPage from "./page";

describe("LeaveRequestPage filter and export", { timeout: 15000 }, () => {
  afterEach(cleanup);

  it("sends the submitted filters, exports all rows as shown, and keeps the filters", async () => {
    listMock.mockResolvedValue({
      data: {
        data: [{
          leave_transaction_id: 1, eb_no: "081141", leave_from_date: "2026-11-02", leave_to_date: "2026-11-05",
          non_working_days: 1, status: 3,
        }],
        total: 1,
      },
      error: null,
    });
    const page = render(<LeaveRequestPage />);
    await waitFor(() => expect(listMock).toHaveBeenCalled());

    fireEvent.click(screen.getAllByText("Filter")[0]);
    fireEvent.change(await screen.findByLabelText("From Date"), { target: { value: "2026-11-01" } });
    fireEvent.change(screen.getByLabelText("Worker Name"), { target: { value: "das" } });
    fireEvent.click(screen.getByText("Submit"));
    const wanted = { from_date: "2026-11-01", worker_name: "das" };
    await waitFor(() =>
      expect(listMock).toHaveBeenLastCalledWith("9", expect.objectContaining({ ...wanted, page: 1, page_size: 20 })));

    fireEvent.click(screen.getByText("Export Excel"));
    await waitFor(() => expect(exportMock).toHaveBeenCalledTimes(1));
    expect(listMock).toHaveBeenLastCalledWith("9", expect.objectContaining({ ...wanted, page: 1, page_size: 1000000 }));
    expect(exportMock.mock.calls[0][1]).toEqual([expect.objectContaining({
      leave_from_date: "02-11-2026", leave_to_date: "05-11-2026", leave_days: 3, status: "Approved",
    })]);

    page.unmount();
    render(<LeaveRequestPage />);
    await waitFor(() => expect(listMock).toHaveBeenLastCalledWith("9", expect.objectContaining(wanted)));
  });
});
