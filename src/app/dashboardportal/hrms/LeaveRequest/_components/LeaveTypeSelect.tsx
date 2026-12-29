"use client";

import React from "react";
import type { LeaveTypeOption } from "../types/leaveRequestTypes";
import SearchSelect, { type SearchSelectFieldProps } from "./SearchSelect";

interface LeaveTypeSelectProps extends SearchSelectFieldProps {
  options: LeaveTypeOption[];
  /** leave_type_id; "" when none is chosen. */
  value: string;
  onChange: (leaveTypeId: string) => void;
}

/** Leave type, found by typing part of its name or code. */
export default function LeaveTypeSelect({ options, value, onChange, ...field }: LeaveTypeSelectProps) {
  return (
    <SearchSelect
      {...field}
      label="Leave Type"
      options={options}
      value={options.find((o) => String(o.leave_type_id) === value) ?? null}
      onChange={(option) => onChange(option ? String(option.leave_type_id) : "")}
      getKey={(o) => o.leave_type_id}
      getLabel={(o) => o.leave_type_description || o.leave_type_code}
      getSearchText={(o) => `${o.leave_type_description} ${o.leave_type_code}`}
      noOptionsText="No leave type found"
    />
  );
}
