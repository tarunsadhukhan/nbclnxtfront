export const DAYS_OF_WEEK = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"] as const;
export type DayOff = (typeof DAYS_OF_WEEK)[number] | "";

export const MAX_LEAVE_DAYS = 366;

export interface LeaveSpan {
  toDate: string;
  restDays: number;
  holidays: number;
}

/** ISO date moved by whole days, in UTC; "" when either date is not a valid one. */
export function addDays(date: string, days: number): string {
  const time = Date.parse(`${date}T00:00:00Z`);
  if (Number.isNaN(time) || new Date(time).toISOString().slice(0, 10) !== date) return "";
  const moved = new Date(time + days * 86_400_000);
  return moved.getUTCFullYear() > 9999 ? "" : moved.toISOString().slice(0, 10);
}

/**
 * Rest days and holidays of a saved leave, which keeps only their total: the
 * holidays between its dates, and the remaining days as rest days.
 */
export function splitNonWorkingDays(
  from: string,
  to: string,
  nonWorkingDays: number,
  holidays: readonly string[],
): Pick<LeaveSpan, "restDays" | "holidays"> {
  const between = new Set(holidays.map((h) => h.slice(0, 10)).filter((h) => h >= from && h <= to));
  const holidayCount = Math.min(between.size, nonWorkingDays);
  return { restDays: nonWorkingDays - holidayCount, holidays: holidayCount };
}

/**
 * End of a leave of `days` working days from `from`:
 * the day off and holidays are not counted, and holidays right after the last
 * leave day are added, so the employee does not join on a holiday. A holiday on
 * the day off counts as a rest day only. Null for an invalid date or days.
 */
export function computeLeaveSpan(
  from: string,
  days: number,
  dayOff: DayOff,
  holidays: readonly string[],
): LeaveSpan | null {
  if (!Number.isInteger(days) || days < 1 || days > MAX_LEAVE_DAYS || !addDays(from, 0)) return null;
  const holidaySet = new Set(holidays.map((h) => h.slice(0, 10)));
  const isRest = (date: string) =>
    DAYS_OF_WEEK[new Date(`${date}T00:00:00Z`).getUTCDay()] === dayOff;

  const span: LeaveSpan = { toDate: "", restDays: 0, holidays: 0 };
  let worked = 0;
  for (let date = from; worked < days || holidaySet.has(date); date = addDays(date, 1)) {
    if (!date) return null;
    if (isRest(date)) span.restDays += 1;
    else if (holidaySet.has(date)) span.holidays += 1;
    else worked += 1;
    span.toDate = date;
  }
  return span;
}
