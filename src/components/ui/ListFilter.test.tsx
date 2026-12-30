/**
 * @vitest-environment jsdom
 */
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { ListFilterBar, ListFilterDialog, useListFilter, type ListFilterField } from "./ListFilter";

const FIELDS: ListFilterField[] = [
  { key: "from_date", label: "From Date", type: "date" },
  { key: "to_date", label: "To Date", type: "date" },
  { key: "emp_code", label: "ECODE", type: "text" },
  { key: "wk_hrs", label: "Wk Hrs", type: "number" },
];

function Harness({ onChange }: { onChange: () => void }) {
  const filter = useListFilter(onChange);
  return (
    <>
      <ListFilterBar filter={filter} />
      <ListFilterDialog filter={filter} title="Filter Test" fields={FIELDS} />
      <output data-testid="values">{JSON.stringify(filter.values)}</output>
    </>
  );
}

const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("ListFilter", () => {
  afterEach(cleanup);

  it("applies the filters on Submit only, without blanks", () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    expect(screen.getByText("All dates")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Filter"));
    type("From Date", "2026-12-01");
    type("To Date", "2026-12-15");
    type("ECODE", " 081141 ");
    expect(screen.getByTestId("values")).toHaveTextContent("{}");
    fireEvent.click(screen.getByText("Submit"));
    expect(JSON.parse(screen.getByTestId("values").textContent ?? "")).toEqual({
      from_date: "2026-12-01", to_date: "2026-12-15", emp_code: "081141",
    });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(screen.getByText("01-12-2026 to 15-12-2026 · 1 more filter")).toBeInTheDocument();
  });

  it("refuses dates the wrong way round and text in a number field", () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    fireEvent.click(screen.getByText("Filter"));
    type("From Date", "2026-12-15");
    type("To Date", "2026-12-01");
    type("Wk Hrs", "abc");
    fireEvent.click(screen.getByText("Submit"));
    expect(screen.getByText("From Date is after To Date")).toBeInTheDocument();
    expect(screen.getByText("Enter a number")).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });
});
