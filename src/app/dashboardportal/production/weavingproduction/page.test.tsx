/**
 * @vitest-environment jsdom
 */
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import "@testing-library/jest-dom";

const { fetchMock, exportMock, sidebar } = vi.hoisted(() => ({
  fetchMock: vi.fn(),
  exportMock: vi.fn(),
  sidebar: {
    selectedCompany: { co_id: 7, co_name: "Mill", branches: [{ branch_id: 9, branch_name: "Main" }] },
    selectedBranches: [9],
    hasMenuAccess: () => true,
  },
}));
vi.mock("@/utils/apiClient2", () => ({ fetchWithCookie: fetchMock }));
vi.mock("@/components/reports/exportExcel", () => ({ exportRowsToExcel: exportMock }));
vi.mock("@/components/dashboard/sidebarContext", () => ({
  useSidebarContext: () => sidebar,
  useSidebarContextSafe: () => sidebar,
}));
vi.mock("@mui/x-data-grid", () => ({ DataGrid: () => null }));
vi.mock("@/components/ui/muiDataGrid", () => ({ default: () => null }));
vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboardportal/production/weavingproduction",
  useRouter: () => ({ push: vi.fn() }),
}));
vi.mock("./CreateWeavingProductionPage", () => ({ default: () => null }));

import WeavingProductionPage from "./page";

const ALL = Array.from({ length: 25 }, (_, i) => ({
  weaving_prod_id: i + 1, prod_date: "2026-12-15", shift: "A", emp_code: `08${i}`, rate: 1, prod_qty: 5,
}));

const listParams = () =>
  fetchMock.mock.calls
    .map(([url]) => new URL(String(url), "http://x"))
    .filter((u) => u.pathname.endsWith("get_weaving_prod_table"))
    .map((u) => Object.fromEntries(u.searchParams));

describe("WeavingProductionPage filter and export", { timeout: 15000 }, () => {
  beforeEach(() => {
    fetchMock.mockReset();
    exportMock.mockReset();
    fetchMock.mockImplementation(async (url: string) => {
      const p = new URL(url, "http://x").searchParams;
      const limit = Number(p.get("limit") ?? 10);
      return { data: { data: url.includes("setup") ? {} : ALL.slice(0, limit), total: ALL.length }, error: null };
    });
  });
  afterEach(cleanup);

  it("sends the submitted filters and exports every matching row", async () => {
    render(<WeavingProductionPage />);
    await waitFor(() => expect(listParams()).toHaveLength(1));
    expect(listParams()[0]).toEqual({ co_id: "7", branch_id: "9", page: "1", limit: "10" });

    fireEvent.click(screen.getAllByText("Filter")[0]);
    fireEvent.change(await screen.findByLabelText("From Date"), { target: { value: "2026-12-15" } });
    fireEvent.change(screen.getByLabelText("ECODE"), { target: { value: "08" } });
    fireEvent.click(screen.getByText("Submit"));
    await waitFor(() => expect(listParams()).toHaveLength(2));
    expect(listParams()[1]).toMatchObject({ from_date: "2026-12-15", emp_code: "08", page: "1", limit: "10" });

    fireEvent.click(screen.getByText("Export Excel"));
    await waitFor(() => expect(exportMock).toHaveBeenCalledTimes(1));
    expect(listParams()[2]).toMatchObject({ from_date: "2026-12-15", emp_code: "08", page: "1", limit: "1000000" });
    expect(exportMock.mock.calls[0][1]).toHaveLength(25);
  });
});
