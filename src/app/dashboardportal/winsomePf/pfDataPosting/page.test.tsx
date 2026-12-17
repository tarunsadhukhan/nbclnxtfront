import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PfDataPostingPage from "./page";

const fetchWithCookie = vi.hoisted(() => vi.fn());
vi.mock("@/utils/apiClient2", () => ({ fetchWithCookie }));
vi.mock("@/components/dashboard/sidebarContext", () => ({ useSidebarContext: () => ({ selectedBranches }) }));
const selectedBranches = vi.hoisted(() => [110]);

const month = (label: string, value: string, over = {}) => ({
  label, value, wages_dates: [], wages_pf: 0, salary_pf: null, wages: null, salary: null, nrloan: null, pfloan: null, ...over,
});
const status = {
  fyear: "2026-27", settlement: { entered: 46, entered_amt: 500, rows: 40, amt: 400, at: "2026-11-30T12:31:36" },
  months: [
    month("Oct 2026", "2026-10-31", {
      wages_dates: ["2026-10-15", "2026-10-31"], wages_pf: 100, salary_pf: 50, wages: { rows: 3230, pf: 100, at: "2026-11-12T01:00:00" },
    }),
    month("Nov 2026", "2026-11-30", { wages_dates: ["2026-11-15"], wages_pf: 70 }),
    month("Dec 2026", "2026-12-31"),
  ],
};
const posted = () => fetchWithCookie.mock.calls.filter((c) => c[1] === "POST").map((c) => c[2]);

describe("winsome pf data posting", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchWithCookie.mockImplementation(async (_u: string, m: string) =>
      ({ data: m === "POST" ? { message: "posted" } : { data: status }, error: null }));
  });

  it("warns about a half processed month and posts only after a yes", async () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<PfDataPostingPage />);
    const nov = await screen.findByRole("button", { name: "Post Wages Nov 2026" });
    expect(screen.queryByText("Dec 2026")).toBeNull();
    expect((screen.getByRole("button", { name: "Post Salary Nov 2026" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(nov);
    expect(confirm.mock.calls[0][0]).toContain("Only the fortnight 15-11-2026");
    expect(posted()).toEqual([]);
    confirm.mockReturnValue(true);
    fireEvent.click(screen.getByRole("button", { name: "Post Wages Oct 2026" }));
    expect(confirm.mock.calls[1][0]).toContain("will be replaced");
    await waitFor(() => expect(posted()).toEqual([{ branch_id: 110, type: "WAGES", month: "2026-10-31" }]));
    const settle = screen.getByRole("button", { name: "Post Settlement year" }) as HTMLButtonElement;
    await waitFor(() => expect(settle.disabled).toBe(false));
    fireEvent.click(settle);
    await waitFor(() => expect(posted()[1]).toEqual({ branch_id: 110, type: "SETTLEMENT", month: undefined }));
  });
});
