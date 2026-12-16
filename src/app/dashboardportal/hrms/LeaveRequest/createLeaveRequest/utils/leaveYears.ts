import type { LeaveYearBalance } from "../../types/leaveRequestTypes";

/**
 * Splits leave days over the leave years, oldest first (`years` comes sorted).
 * Mirrors allocate_days in the backend, which has the final say on save.
 */
export function allocateLeaveYears(years: LeaveYearBalance[], days: number) {
  let left = Math.max(days, 0);
  const split = years.map((y) => {
    const taken = Math.min(left, Math.max(y.balance, 0));
    left -= taken;
    return { ...y, taken };
  });
  const available = years.reduce((sum, y) => sum + Math.max(y.balance, 0), 0);
  return { years: split, available, exceeded: left > 0 };
}
