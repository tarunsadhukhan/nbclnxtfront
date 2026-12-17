import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SettlementDialog from "./SettlementDialog";
import { NO_AMOUNTS, totals } from "./settlement";
import type { Mode } from "./settlement";

const fetchWithCookie = vi.hoisted(() => vi.fn());
vi.mock("@/utils/apiClient2", () => ({ fetchWithCookie }));
vi.mock("@/components/reports/reportDates", () => ({ todayIso: () => "2026-12-16" }));

const setup = {
  banks: [{ value: "IDIB", label: "INDIAN BANK - IDIB" }], authorisers: [{ value: "742102", label: "742102 - A SHARMA" }],
  wages_upto: "2026-11-15", salary_upto: "2026-10-31",
};
const calc = {
  ecode: "100", ename: "KUMAR", pf_no: "2001/02", loan: 0, remarks: "PAID TO KUMAR",
  lines: [{ particulars: "OPENING", emp: 134838.6, comp: 61429.6, vpf: 0 }, { particulars: "CONTRIBUTION", emp: 12000, comp: 2000, vpf: 0 }],
};
const saved = {
  ...calc, doc_entry: 813, sett_no: "2026-27/00046", sett_date: "2026-12-01", status: "DRAFT", editable: true, unreal_loan: 0,
  emp_int: 7416, vpf_int: 0, comp_int: 3378.6, other_earn: 0, loan_int: 0, other_ded: 0, gross: 221062.8, ded: 0, net_pay: 221063,
  remarks2: "RETIRED", cheque_no: "", cheque_date: "2026-12-12", ifsc: "", bank: "", auth_code: "", auth_name: "",
};
let doc: typeof saved;
const posted = () => fetchWithCookie.mock.calls.filter((c) => c[1] === "POST").map((c) => [c[0].split("/").pop(), c[2]]);
const click = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
const choose = async (label: RegExp, option: string) => {
  fireEvent.mouseDown(screen.getByRole("combobox", { name: label }));
  fireEvent.click(await screen.findByRole("option", { name: option }));
};
const open = (mode: Mode, docEntry?: number) => {
  const onSaved = vi.fn();
  render(<SettlementDialog mode={mode} open branchId={110} docEntry={docEntry} onClose={vi.fn()} onSaved={onSaved} />);
  return onSaved;
};

describe("winsome pf settlement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    doc = saved;
    fetchWithCookie.mockImplementation(async (url: string, method: string) => {
      if (method === "POST") return { data: { message: "ok" }, error: null };
      const part = url.split("?")[0];
      const data = part.endsWith("setup") ? setup : part.endsWith("doc") ? doc : part.endsWith("calc") ? calc
        : [{ value: "100", label: "100 - KUMAR (PF No 2001/02)" }];
      return { data: { data }, error: null };
    });
  });

  it("rounds like the server", () => {
    const t = totals(calc.lines, 0, 0, { ...NO_AMOUNTS, emp_int: "7416", comp_int: "3378.6" });
    expect(t).toMatchObject({ balance: 210268.2, gross: 221062.8, payable: 221062.8, net: 221063, roff: 0.2 });
    expect(totals([{ particulars: "", emp: 0.5, comp: 2, vpf: 0 }], 0, 0, NO_AMOUNTS).net).toBe(3);
  });

  it("creates a settlement from the calculated balance", async () => {
    const onSaved = open("settle");
    await screen.findByText(/wages 15-11-2026/);
    await choose(/Employee/, "100 - KUMAR (PF No 2001/02)");
    await screen.findByText("OPENING");
    fireEvent.change(screen.getByLabelText("Employee PF Interest"), { target: { value: "100.4" } });
    click("Save");
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(posted()).toEqual([["settle_save", expect.objectContaining({
      doc_entry: 0, ecode: "100", sett_date: "2026-12-16", recalc: true, emp_int: 100.4, net_pay: 210369, remarks: "PAID TO KUMAR",
    })]]);
  });

  it("keeps a draft's figures, and asks for a recalculation when its date changes", async () => {
    const onSaved = open("settle", 813);
    await screen.findByText("Edit PF Settlement 2026-27/00046");
    const date = await screen.findByLabelText(/Settlement Date/);
    fireEvent.change(date, { target: { value: "2026-11-30" } });
    click("Save");
    expect(await screen.findByText(/Press Recalculate first/)).toBeTruthy();
    expect(posted()).toEqual([]);
    fireEvent.change(date, { target: { value: "2026-12-01" } });
    click("Save");
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(posted()[0][1]).toMatchObject({ doc_entry: 813, recalc: false, net_pay: 221063, comp_int: 3378.6 });
  });

  it("needs cheque, bank and authoriser to pay", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const onSaved = open("pay", 813);
    await screen.findByText("Pay PF Settlement 2026-27/00046");
    const cheque = await screen.findByLabelText(/Cheque No/);
    expect((screen.getByLabelText("Employee PF Interest") as HTMLInputElement).disabled).toBe(true);
    click("Save Payment");
    expect(await screen.findByText("Cheque No. can't be blank")).toBeTruthy();
    fireEvent.change(cheque, { target: { value: "584716" } });
    await choose(/Bank Details/, "INDIAN BANK - IDIB");
    await choose(/Authorised By/, "742102 - A SHARMA");
    click("Save Payment");
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(posted()).toEqual([["settle_pay", expect.objectContaining({
      doc_entry: 813, cheque_no: "584716", cheque_date: "2026-12-16", ifsc: "IDIB", auth_code: "742102",
    })]]);
  });

  it("shows a paid settlement view only", async () => {
    doc = { ...saved, status: "APPROVED", editable: false, cheque_no: "1", ifsc: "OLD", bank: "OLD BANK" };
    open("settle", 813);
    expect(await screen.findByText(/this settlement is paid/)).toBeTruthy();
    expect(screen.getByDisplayValue("OLD BANK - OLD")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  });
});
