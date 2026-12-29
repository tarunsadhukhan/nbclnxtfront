"use client";

import React from "react";
import { Autocomplete, createFilterOptions, TextField } from "@mui/material";
import type { LeaveEmployee } from "../types/leaveRequestTypes";

interface EmployeeCodeSelectProps {
  employees: LeaveEmployee[];
  /** Employee code as typed or chosen. */
  value: string;
  /** The code is being typed. */
  onType: (code: string) => void;
  /** An employee is chosen from the list, or a code is entered with Enter. */
  onSelect: (code: string) => void;
  onBlur: () => void;
  /** Has the focus, with its list open, when the page opens. */
  autoFocus?: boolean;
  disabled?: boolean;
}

// A branch has thousands of employees: only the first matches are drawn.
const filterOptions = createFilterOptions<LeaveEmployee>({
  limit: 100,
  trim: true,
  stringify: (e) => `${e.eb_no} - ${e.worker_name}`,
});

/** Employee code, typed in full or found by part of the code or name. */
export default function EmployeeCodeSelect({
  employees, value, onType, onSelect, onBlur, autoFocus, disabled,
}: EmployeeCodeSelectProps) {
  return (
    <Autocomplete<LeaveEmployee, false, false, true>
      freeSolo
      forcePopupIcon
      openOnFocus
      autoHighlight
      size="small"
      options={employees}
      filterOptions={filterOptions}
      value={null}
      inputValue={value}
      onInputChange={(_e, text, reason) => {
        if (reason === "input" || reason === "clear") onType(text);
      }}
      onChange={(_e, chosen) => {
        if (chosen) onSelect(typeof chosen === "string" ? chosen : chosen.eb_no);
      }}
      onBlur={onBlur}
      getOptionLabel={(e) => (typeof e === "string" ? e : `${e.eb_no} - ${e.worker_name}`)}
      getOptionKey={(e) => (typeof e === "string" ? e : e.eb_id)}
      disabled={disabled}
      slotProps={{
        listbox: {
          sx: { maxHeight: 260, "& .MuiAutocomplete-option": { fontSize: 13, minHeight: 28, py: 0.25 } },
        },
      }}
      renderInput={(params) => <TextField {...params} label="Employee Code" required autoFocus={autoFocus} />}
    />
  );
}
