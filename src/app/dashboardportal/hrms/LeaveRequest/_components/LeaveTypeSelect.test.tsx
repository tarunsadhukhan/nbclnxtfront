import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import LeaveTypeSelect from "./LeaveTypeSelect";

const options = [
  { leave_type_id: 53, leave_type_code: "STL", leave_type_description: "STL LEAVE" },
  { leave_type_id: 54, leave_type_code: "ML", leave_type_description: "MATERNITY" },
];

it("finds a leave type by typing and clears back to all", async () => {
  const onChange = vi.fn();
  const { rerender } = render(<LeaveTypeSelect options={options} value="" onChange={onChange} />);
  const input = screen.getByLabelText("Leave Type");
  input.focus();
  fireEvent.change(input, { target: { value: "mat" } });
  expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["MATERNITY"]);
  fireEvent.click(screen.getByRole("option"));
  expect(onChange).toHaveBeenLastCalledWith("54");

  rerender(<LeaveTypeSelect options={options} value="54" onChange={onChange} />);
  expect(screen.getByDisplayValue("MATERNITY")).toBeTruthy();
  fireEvent.click(screen.getByLabelText("Clear"));
  expect(onChange).toHaveBeenLastCalledWith("");
});
