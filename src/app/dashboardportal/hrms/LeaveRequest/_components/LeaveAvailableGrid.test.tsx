import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import LeaveAvailableGrid from "./LeaveAvailableGrid";

const row = (eb_no: string, worker_name: string, years: Record<string, number>, total: number) => ({
  id: eb_no, eb_no, worker_name, department: "BATCHING", leave_type: "PAID LEAVE", years, total,
});

// vitest cannot load the grid's css; the stub shows the columns and rows it is given.
vi.mock("@mui/x-data-grid", () => ({
  DataGrid: ({ rows, columns }: { rows: { id: string }[]; columns: { headerName: string }[] }) => (
    <div data-testid="grid">
      {columns.map((c) => c.headerName).join("|")} / {rows.map((r) => r.id).join("|")}
    </div>
  ),
}));
vi.mock("@/utils/hrmsService", () => ({
  fetchLeaveAvailableList: vi.fn(async () => ({
    data: { data: [row("010135", "MOHINDER PASWAN", { "2025": 12 }, 12), row("010136", "ANIL PASWAN", { "2024": 3, "2025": 10 }, 13)] },
  })),
}));

it("totals the available leave and filters by employee", async () => {
  render(<LeaveAvailableGrid branchId="87" />);
  expect(await screen.findByText("2 employees, 25 days available")).toBeTruthy();
  expect(screen.getByTestId("grid").textContent).toContain("2024|2025|Available / 010135|010136");
  fireEvent.change(screen.getByLabelText(/Search/), { target: { value: "010135" } });
  expect(screen.getByText("1 employees, 12 days available")).toBeTruthy();
});
