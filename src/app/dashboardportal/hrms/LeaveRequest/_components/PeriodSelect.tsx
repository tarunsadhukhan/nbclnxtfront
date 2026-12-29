"use client";

import React from "react";
import type { LeavePeriod } from "../types/leaveRequestTypes";
import SearchSelect, { type SearchSelectFieldProps } from "./SearchSelect";

interface PeriodSelectProps extends SearchSelectFieldProps {
  periods: LeavePeriod[];
  /** pay_period_id; 0 when none is chosen. */
  value: number;
  onChange: (payPeriodId: number) => void;
}

/** Pay fortnight, found by typing part of its name. */
export default function PeriodSelect({ periods, value, onChange, ...field }: PeriodSelectProps) {
  return (
    <SearchSelect
      {...field}
      label="Period"
      options={periods}
      value={periods.find((p) => p.pay_period_id === value) ?? null}
      onChange={(period) => onChange(period?.pay_period_id ?? 0)}
      getKey={(p) => p.pay_period_id}
      getLabel={(p) => p.name}
      noOptionsText="No period found"
    />
  );
}
