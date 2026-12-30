import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import CreateLeaveRequestPage from "./page";

const api = vi.hoisted(() => ({
  createLeaveRequest: vi.fn(),
  fetchLeaveLedgerByEb: vi.fn(),
  fetchLeavePeriods: vi.fn(),
  fetchLeaveEmployees: vi.fn(),
  fetchLeaveTypeOptions: vi.fn(),
  fetchWorkerByEbNo: vi.fn(),
  fetchLeaveRequestById: vi.fn(),
  updateLeaveRequest: vi.fn(),
}));
const router = vi.hoisted(() => ({ push: vi.fn() }));
const params = vi.hoisted(() => new URLSearchParams());

vi.mock("@/utils/hrmsService", () => ({
  ...api,
  approveLeaveRequest: vi.fn(),
  rejectLeaveRequest: vi.fn(),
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

// An open list carries the label of its field too, so a dropdown is found by its role.
const dropdown = (name: RegExp) => screen.getByRole("combobox", { name });
const createButton = () => screen.getByRole("button", { name: "Create" }) as HTMLButtonElement;
const valueOf = (label: RegExp) => (screen.getByLabelText(label) as HTMLInputElement).value;

const fill = async (days: string, period: string | null = "DEC/26/01") => {
  render(<CreateLeaveRequestPage />);
  const code = dropdown(/Employee Code/);
  fireEvent.change(code, { target: { value: "010135" } });
  fireEvent.blur(code);
  await screen.findByDisplayValue("MOHINDER PASWAN");
  // Leave Type has the focus since the page opened, so its list is already open
  fireEvent.click(await screen.findByRole("option", { name: "PAID LEAVE" }));
  if (period) {
    fireEvent.mouseDown(dropdown(/Period/));
    fireEvent.click(await screen.findByRole("option", { name: period }));
  }
  fireEvent.change(screen.getByLabelText(/From Date/), { target: { value: "2026-12-01" } });
  fireEvent.change(screen.getByLabelText(/No of Days Leave/), { target: { value: days } });
  fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: "x" } });
  fireEvent.click(screen.getByRole("button", { name: "Create" }));
};

// The first render is slow on a loaded machine.
describe("paid leave balance on the leave request form", { timeout: 15000 }, () => {
  beforeEach(() => {
    vi.clearAllMocks();
    params.delete("mode");
    params.delete("id");
    api.createLeaveRequest.mockResolvedValue({ data: {} });
    api.fetchLeaveEmployees.mockResolvedValue({
      data: { data: [{ eb_id: 1, eb_no: "010135", worker_name: "MOHINDER PASWAN" },
        { eb_id: 2, eb_no: "010136", worker_name: "ARUN DAS" }] },
    });
    api.fetchLeavePeriods.mockResolvedValue({
      data: { data: [{ pay_period_id: 161, name: "DEC/26/01", from_date: "2026-12-01", to_date: "2026-12-15" }] },
    });
    api.fetchLeaveTypeOptions.mockResolvedValue({
      data: { data: [{ leave_type_id: 53, leave_type_code: "L", leave_type_description: "PAID LEAVE" },
        { leave_type_id: 52, leave_type_code: "S", leave_type_description: "SICK LEAVE" }] },
    });
    api.fetchWorkerByEbNo.mockResolvedValue({
      data: { data: { eb_id: 1, eb_no: "010135", worker_name: "MOHINDER PASWAN", emp_status: 35 } },
    });
    api.fetchLeaveLedgerByEb.mockResolvedValue({
      data: { data: { ledgers: [], entitlements: [{ leave_type_id: 53, years: [{ leave_year: 2025, balance: 12 }] }],
        department: "BATCHING", last_working_date: "2026-11-30", holidays: ["2026-12-04"] } },
    });
  });

  it("shows the year balance and blocks a leave above it", async () => {
    await fill("13");
    expect(screen.getByRole("row", { name: "1 2025 12 12" })).toBeTruthy();
    expect(await screen.findByText(/Leave days \(13\) exceed the paid leave balance \(12\)/)).toBeTruthy();
    expect(api.createLeaveRequest).not.toHaveBeenCalled();
  });

  it("saves a leave within the balance", async () => {
    await fill("12");
    await waitFor(() => expect(api.createLeaveRequest).toHaveBeenCalledTimes(1));
    expect(api.createLeaveRequest.mock.calls[0][0]).toMatchObject({ pay_period_id: 161 });
  });

  it("needs a period and a leave that ends within it", async () => {
    await fill("16");
    expect(await screen.findByText(/cannot be after the end of the period/)).toBeTruthy();
    expect(api.createLeaveRequest).not.toHaveBeenCalled();
  });

  it("offers the period before an employee is chosen, and only keeps it for paid leave", async () => {
    render(<CreateLeaveRequestPage />);
    const period = await screen.findByRole("combobox", { name: /Period/ });
    period.focus();
    fireEvent.change(period, { target: { value: "nov" } });
    expect(await screen.findByText("No period found")).toBeTruthy();
    fireEvent.change(period, { target: { value: "26/01" } });
    fireEvent.click(await screen.findByRole("option", { name: "DEC/26/01" }));
    expect(screen.getByText("F/N ends 15/12/2026")).toBeTruthy();
    const code = dropdown(/Employee Code/);
    fireEvent.change(code, { target: { value: "010135" } });
    fireEvent.blur(code);
    await screen.findByDisplayValue("BATCHING");
    fireEvent.mouseDown(dropdown(/Leave Type/));
    fireEvent.click(await screen.findByRole("option", { name: "SICK LEAVE" }));
    expect(await screen.findByText("Only for paid leave")).toBeTruthy();
  });

  it("finds an employee by part of the name and loads the details on choosing", async () => {
    render(<CreateLeaveRequestPage />);
    const code = dropdown(/Employee Code/) as HTMLInputElement;
    await waitFor(() => expect(api.fetchLeaveEmployees).toHaveBeenCalledWith(87));
    code.focus();
    fireEvent.change(code, { target: { value: "mohin" } });
    const options = await screen.findAllByRole("option");
    expect(options.map((o) => o.textContent)).toEqual(["010135 - MOHINDER PASWAN"]);
    fireEvent.click(options[0]);
    await screen.findByDisplayValue("BATCHING");
    expect(code.value).toBe("010135");
    expect(screen.getByDisplayValue("MOHINDER PASWAN")).toBeTruthy();
    expect(document.activeElement).toBe(dropdown(/Leave Type/));
    expect(code.value).toBe("010135");
    expect(api.fetchWorkerByEbNo.mock.calls).toEqual([[87, "010135"]]);
  });

  it("opens with the focus in Leave Type and its list shown, then goes to Employee Code", async () => {
    render(<CreateLeaveRequestPage />);
    expect(document.activeElement).toBe(dropdown(/Leave Type/));
    fireEvent.click(await screen.findByRole("option", { name: "PAID LEAVE" }));
    await waitFor(() => expect(document.activeElement).toBe(dropdown(/Employee Code/)));
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "010135 - MOHINDER PASWAN", "010136 - ARUN DAS"]);
  });

  it("stays open after saving, blank but for the branch, leave type and period", async () => {
    await fill("5");
    await waitFor(() => expect(api.createLeaveRequest).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("Leave of MOHINDER PASWAN saved as Approved")).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
    const chosen = (name: RegExp) => (dropdown(name) as HTMLInputElement).value;
    expect([chosen(/Branch/), chosen(/Leave Type/), chosen(/Period/)]).toEqual(["MILL", "PAID LEAVE", "DEC/26/01"]);
    expect([chosen(/Employee Code/), chosen(/D\/Off/)]).toEqual(["", "None"]);
    expect([/Worker Name/, /From Date/, /No of Days Leave/, /To Date/, /Reason/].map(valueOf)).toEqual(["", "", "", "", ""]);
    expect(screen.queryByDisplayValue("BATCHING")).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(dropdown(/Employee Code/)));

    // the leave type and period are kept, so the next employee leads on to the dates
    fireEvent.click(await screen.findByRole("option", { name: "010136 - ARUN DAS" }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(/From Date/)));
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it("goes to the next field to fill in after a choice in a dropdown", async () => {
    render(<CreateLeaveRequestPage />);
    const choose = async (label: RegExp, option: string) => {
      // the list opens with the focus, without a click
      act(() => dropdown(label).focus());
      fireEvent.click(await screen.findByRole("option", { name: option }));
    };
    const expectFocus = (label: RegExp) =>
      waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText(label)));

    await choose(/Employee Code/, "010135 - MOHINDER PASWAN");
    await waitFor(() => expect(document.activeElement).toBe(dropdown(/Leave Type/)));
    await screen.findByDisplayValue("BATCHING");
    await choose(/Leave Type/, "PAID LEAVE");
    await waitFor(() => expect(document.activeElement).toBe(dropdown(/Period/)));
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["DEC/26/01"]);
    await choose(/Period/, "DEC/26/01");
    await expectFocus(/From Date/);
    // over the calculated fields and the check box
    await choose(/D\/Off/, "SUN");
    await expectFocus(/Reason/);
    // picking the day off already chosen goes on as well
    await choose(/D\/Off/, "SUN");
    await expectFocus(/Reason/);
    // Period cannot be filled in for an unpaid leave
    await choose(/Leave Type/, "SICK LEAVE");
    await expectFocus(/From Date/);
  });

  it("ignores a late answer for an employee code typed before", async () => {
    let answerOld: (value: unknown) => void = () => {};
    api.fetchWorkerByEbNo.mockReturnValueOnce(new Promise((resolve) => { answerOld = resolve; }));
    render(<CreateLeaveRequestPage />);
    const code = dropdown(/Employee Code/);
    fireEvent.change(code, { target: { value: "000001" } });
    fireEvent.blur(code);
    fireEvent.change(code, { target: { value: "010135" } });
    fireEvent.blur(code);
    await screen.findByDisplayValue("BATCHING");
    answerOld({ data: { data: { eb_id: 2, eb_no: "000001", worker_name: "OTHER", emp_status: 35 } } });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.getByDisplayValue("MOHINDER PASWAN")).toBeTruthy();
    expect(screen.queryByDisplayValue("OTHER")).toBeNull();
  });

  it("does not save when the balance and holidays cannot be loaded", async () => {
    api.fetchLeaveLedgerByEb.mockResolvedValue({ data: null, error: "Server busy" });
    render(<CreateLeaveRequestPage />);
    const code = dropdown(/Employee Code/);
    fireEvent.change(code, { target: { value: "010135" } });
    fireEvent.blur(code);
    expect(await screen.findByText("Server busy")).toBeTruthy();
    expect(createButton().disabled).toBe(true);
    expect(api.createLeaveRequest).not.toHaveBeenCalled();
  });

  it("does not save without a period", async () => {
    await fill("5", null);
    expect(createButton().disabled).toBe(true);
    fireEvent.mouseDown(dropdown(/Period/));
    fireEvent.click(await screen.findByRole("option", { name: "DEC/26/01" }));
    expect(createButton().disabled).toBe(false);
    expect(api.createLeaveRequest).not.toHaveBeenCalled();
  });

  it("calculates To Date, non working days and Join Date from the days", async () => {
    await fill("5");
    expect(valueOf(/To Date/)).toBe("2026-12-06");
    expect(valueOf(/Join Date/)).toBe("2026-12-07");
    expect(valueOf(/Rest Day/)).toBe("0");
    expect(valueOf(/Holiday/)).toBe("1");
    expect(screen.getByDisplayValue("BATCHING")).toBeTruthy();
    expect(screen.getByDisplayValue("30/11/2026")).toBeTruthy();
    await waitFor(() => expect(api.createLeaveRequest).toHaveBeenCalledTimes(1));
    expect(api.createLeaveRequest.mock.calls[0][0]).toMatchObject({
      leave_from_date: "2026-12-01", leave_to_date: "2026-12-06", non_working_days: 1, continue_leave: false,
    });
  });

  it("calculates To Date before an employee or leave type is chosen, over the day off", async () => {
    render(<CreateLeaveRequestPage />);
    fireEvent.change(screen.getByLabelText(/From Date/), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText(/No of Days Leave/), { target: { value: "7" } });
    expect(valueOf(/To Date/)).toBe("2026-12-07");
    fireEvent.mouseDown(dropdown(/D\/Off/));
    fireEvent.click(await screen.findByRole("option", { name: "SUN" }));
    expect(valueOf(/Rest Day/)).toBe("1");
    expect(valueOf(/To Date/)).toBe("2026-12-08");
  });

  it("can be saved only once all required fields are filled", async () => {
    await fill("5");
    await waitFor(() => expect(api.createLeaveRequest).toHaveBeenCalledTimes(1));
    // blank again after the save
    await waitFor(() => expect(createButton().disabled).toBe(true));
    fireEvent.change(dropdown(/Employee Code/), { target: { value: "010135" } });
    fireEvent.blur(dropdown(/Employee Code/));
    await screen.findByDisplayValue("BATCHING");
    fireEvent.change(screen.getByLabelText(/From Date/), { target: { value: "2026-12-07" } });
    fireEvent.change(screen.getByLabelText(/No of Days Leave/), { target: { value: "2" } });
    expect(createButton().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: " " } });
    expect(createButton().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: "home" } });
    expect(createButton().disabled).toBe(false);
  });

  it("lets the days be cleared while typing, but not saved", async () => {
    await fill("");
    expect(valueOf(/No of Days Leave/)).toBe("");
    expect(valueOf(/To Date/)).toBe("");
    expect(createButton().disabled).toBe(true);
    expect(api.createLeaveRequest).not.toHaveBeenCalled();
  });

  it("keeps the saved dates of a leave until an input changes", async () => {
    params.set("mode", "edit");
    params.set("id", "7");
    api.updateLeaveRequest.mockResolvedValue({ data: {} });
    api.fetchLeaveRequestById.mockResolvedValue({
      data: { data: {
        header: {
          branch_id: 87, eb_no: "010135", eb_id: 1, leave_type_id: 53, leave_from_date: "2026-12-10",
          leave_to_date: "2026-12-18", non_working_days: 2, leave_purpose: "x", status: 1, worker_name: "M",
        },
        lines: [],
        pay_period: { pay_period_id: 161, name: "DEC/26/01", from_date: "2026-12-01", to_date: "2026-12-15" },
      } },
    });
    render(<CreateLeaveRequestPage />);
    await screen.findByLabelText(/Join Date/);
    expect(valueOf(/To Date/)).toBe("2026-12-18");
    expect(valueOf(/No of Days Leave/)).toBe("7");
    expect(valueOf(/Rest Day/)).toBe("2");
    expect(valueOf(/Holiday/)).toBe("0");
    expect(screen.queryByLabelText(/Non Working Days/)).toBeNull();
    expect(screen.getByText(/Saved with 2 rest day/)).toBeTruthy();
    expect((screen.getByLabelText("Allow Continue Leave") as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Update" }));
    await waitFor(() => expect(api.updateLeaveRequest).toHaveBeenCalledTimes(1));
    expect(api.updateLeaveRequest.mock.calls[0][1]).toMatchObject({
      leave_to_date: "2026-12-18", non_working_days: 2, continue_leave: true,
    });
    fireEvent.change(screen.getByLabelText(/From Date/), { target: { value: "2026-12-11" } });
    expect(valueOf(/No of Days Leave/)).toBe("7");
    expect(valueOf(/To Date/)).toBe("2026-12-17");
    expect(screen.getByText(/Saved with 2 rest day/)).toBeTruthy();
    fireEvent.mouseDown(dropdown(/D\/Off/));
    fireEvent.click(await screen.findByRole("option", { name: "SUN" }));
    expect(valueOf(/To Date/)).toBe("2026-12-18");
    expect(screen.queryByText(/Saved with/)).toBeNull();
  });

  it("loads the saved day off for a change and saves it again", async () => {
    params.set("mode", "edit");
    params.set("id", "7");
    api.updateLeaveRequest.mockResolvedValue({ data: {} });
    api.fetchLeaveRequestById.mockResolvedValue({
      data: { data: {
        header: {
          branch_id: 87, eb_no: "010135", eb_id: 1, leave_type_id: 53, leave_from_date: "2026-12-07",
          leave_to_date: "2026-12-14", non_working_days: 1, day_off: "SUN", leave_purpose: "x", status: 1, worker_name: "M",
        },
        lines: [],
        pay_period: { pay_period_id: 161, name: "DEC/26/01", from_date: "2026-12-01", to_date: "2026-12-15" },
      } },
    });
    render(<CreateLeaveRequestPage />);
    await screen.findByLabelText(/Join Date/);
    expect((dropdown(/D\/Off/) as HTMLInputElement).value).toBe("SUN");
    expect(screen.queryByText(/Saved with/)).toBeNull();
    fireEvent.change(screen.getByLabelText(/No of Days Leave/), { target: { value: "6" } });
    expect(valueOf(/To Date/)).toBe("2026-12-12");
    fireEvent.change(screen.getByLabelText(/No of Days Leave/), { target: { value: "8" } });
    expect(valueOf(/To Date/)).toBe("2026-12-15");
    fireEvent.click(screen.getByRole("button", { name: "Update" }));
    await waitFor(() => expect(api.updateLeaveRequest).toHaveBeenCalledTimes(1));
    expect(api.updateLeaveRequest.mock.calls[0][1]).toMatchObject({
      leave_to_date: "2026-12-15", non_working_days: 1, day_off: "SUN",
    });
  });
});
