import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ReportPanel from "./ReportPanel";
import { exportRowsToExcel } from "./exportExcel";
import { exportRowsToPdf } from "./exportPdf";

vi.mock("next/navigation", () => ({ usePathname: () => "/report" }));
vi.mock("@/components/dashboard/sidebarContext", () => ({
  useSidebarContext: () => ({ selectedCompany: { co_name: "Mill" } }),
}));
vi.mock("@/utils/reportMenuService", () => ({ resolveReportMenuId: async () => 1 }));
vi.mock("./ReportGrid", () => ({ default: () => null }));
vi.mock("./exportExcel", () => ({ exportRowsToExcel: vi.fn() }));
vi.mock("./exportPdf", () => ({ exportRowsToPdf: vi.fn() }));

const FILTERS = [
  { name: "dept", label: "Department", options: [{ value: "", label: "All" }, { value: "03", label: "03 - PREPARING" }] },
  { name: "ecode", label: "ECode" },
  { name: "wtype", label: "WType", options: [{ value: "", label: "All" }, { value: "VOUCHER", label: "VOUCHER" }] },
];

function setup(filters?: typeof FILTERS) {
  const fetcher = vi.fn().mockResolvedValue([{ id: 1 }]);
  render(
    <ReportPanel
      title="Report"
      branches={[{ branch_id: 87, branch_name: "MILL" }]}
      initialBranchId={87}
      initialDateFrom="2026-12-23"
      initialDateTo="2026-12-23"
      filters={filters}
      fetcher={fetcher}
      columns={[]}
      getRowId={(r: { id: number }) => r.id}
      exportName="report"
    />,
  );
  return fetcher;
}

const pick = (label: string, option: string) => {
  fireEvent.mouseDown(screen.getByRole("combobox", { name: label }));
  fireEvent.click(screen.getByRole("option", { name: option }));
};

describe("ReportPanel filters", () => {
  beforeEach(() => vi.clearAllMocks());

  it("sends the chosen filters on Submit and prints them in both export headings", async () => {
    const fetcher = setup(FILTERS);
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
    expect(fetcher.mock.calls[0][0].filters).toEqual({});

    pick("Department", "03 - PREPARING");
    pick("WType", "VOUCHER");
    fireEvent.change(screen.getByLabelText("ECode"), { target: { value: "0413" } });
    expect(fetcher).toHaveBeenCalledTimes(1);
    await waitFor(() => expect((screen.getByText("Submit") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByText("Submit"));
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
    expect(fetcher.mock.calls[1][0].filters).toEqual({ dept: "03", wtype: "VOUCHER", ecode: "0413" });

    const reportFor = "2026-12-23 To 2026-12-23, Department: 03 - PREPARING, ECode: 0413, WType: VOUCHER";
    await waitFor(() => expect((screen.getByText("Export to Excel") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByText("Export to Excel"));
    fireEvent.click(screen.getByText("Export to PDF"));
    await waitFor(() => expect(exportRowsToPdf).toHaveBeenCalled());
    expect(vi.mocked(exportRowsToExcel).mock.calls[0][3]).toMatchObject({ reportFor });
    expect(vi.mocked(exportRowsToPdf).mock.calls[0][3]).toMatchObject({ reportFor });
  });

  it("runs the report on Enter in a text filter", async () => {
    const fetcher = setup(FILTERS);
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
    fireEvent.keyDown(screen.getByLabelText("ECode"), { key: "Enter" });
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2));
  });

  it("shows no filter boxes for a report without filters", async () => {
    const fetcher = setup();
    await waitFor(() => expect(fetcher).toHaveBeenCalled());
    expect(screen.queryByLabelText("ECode")).toBeNull();
  });
});
