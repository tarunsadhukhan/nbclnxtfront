"use client";

import { useCallback, useMemo, useState } from "react";
import { useListFilter, type ListFilterField } from "@/components/ui/ListFilter";
import type { LeavePeriod, LeaveProcessRow } from "../types/leaveRequestTypes";
import { filterLeaves } from "../utils/leaveProcess";

interface LeaveListResult {
  data: { data: LeaveProcessRow[]; periods?: LeavePeriod[] } | null;
  error: string | null;
}

export const YES_NO_OPTIONS = Object.freeze([{ label: "Yes", value: "Y" }, { label: "No", value: "N" }]);

const noAction = () => {};

/** The different values, in the order given, as choices. */
export const toOptions = (values: (string | null)[]) =>
  [...new Set(values)].flatMap((v) => (v ? [{ label: v, value: v }] : []));

/**
 * Filter popup of the Leave Process and Leave Cancellation tabs. `fetchAll` must be stable.
 * `fetchRows` gives only the leaves that match, so a leave that is not shown cannot be ticked.
 */
export function useLeaveFilter(branchId: string, fetchAll: (branchId: string) => Promise<LeaveListResult>) {
  const filter = useListFilter(noAction);
  const filters = filter.values;
  /** Every leave of the branch, for the choices of the filter. */
  const [all, setAll] = useState<{ branchId: string; rows: LeaveProcessRow[] }>({ branchId: "", rows: [] });

  const fetchRows = useCallback(
    async (branch: string) => {
      const { data, error } = await fetchAll(branch);
      if (data) setAll({ branchId: branch, rows: data.data });
      return { data: data && { ...data, data: filterLeaves(data.data, filters) }, error };
    },
    [fetchAll, filters],
  );

  const allRows = useMemo(() => (all.branchId === branchId ? all.rows : []), [all, branchId]);
  const fields = useMemo<ListFilterField[]>(
    () => [
      { key: "from_date", label: "Leave From", type: "date" },
      { key: "to_date", label: "Leave To", type: "date" },
      { key: "eb_no", label: "Employee Code", type: "text" },
      { key: "worker_name", label: "Worker Name", type: "text" },
      {
        key: "department", label: "Department", type: "select",
        options: toOptions(allRows.map((r) => r.department).sort()),
      },
      {
        key: "period_name", label: "Entered in Period", type: "select",
        options: toOptions(
          [...allRows]
            .sort((a, b) => (a.fn_end_date ?? "").localeCompare(b.fn_end_date ?? ""))
            .map((r) => r.period_name),
        ),
      },
      { key: "fn_end_date", label: "F/N End Date", type: "date" },
    ],
    [allRows],
  );

  return { filter, fetchRows, allRows, fields };
}
