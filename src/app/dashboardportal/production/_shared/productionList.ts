import { useEffect, useMemo, useState } from "react";
import type { ListFilterField, ListFilterOption, ListFilterValues } from "@/components/ui/ListFilter";
import { fetchWithCookie } from "@/utils/apiClient2";

/** `limit` that brings every row of a production list in one page, for the export. */
export const ALL_ROWS = 1_000_000;

/** Scope and filters of a list; the same ones are used for the grid and for its export. */
export interface ProductionListQuery {
  coId?: number;
  branchId?: number;
  search: string;
  filters: ListFilterValues;
}

/** One page of a production list. */
export async function fetchProductionList<T>(
  url: string,
  { coId, branchId, search, filters }: ProductionListQuery,
  page: number,
  limit: number,
): Promise<{ rows: T[]; total: number }> {
  const params = new URLSearchParams({ ...filters, page: String(page), limit: String(limit) });
  if (coId != null) params.set("co_id", String(coId));
  if (branchId != null) params.set("branch_id", String(branchId));
  if (search) params.set("search", search);
  const { data, error } = await fetchWithCookie<{ data: T[]; total: number }>(`${url}?${params}`, "GET");
  if (error || !data) throw new Error(error || "Failed to fetch the list");
  return { rows: data.data || [], total: data.total || 0 };
}

/** Dropdown lists of a production entry page that its Filter popup offers as well. */
interface SetupLists {
  shifts?: ListFilterOption[];
  machines?: ListFilterOption[];
  qualities?: ListFilterOption[];
}

const NO_OPTIONS: readonly ListFilterOption[] = Object.freeze([]);

/** Shift, machine and quality options, read from the setup endpoint when the popup first opens. */
export function useFilterOptions(setupUrl: string, coId?: number, branchId?: number, wanted = false) {
  const scope = `${coId}|${branchId}`;
  const [loaded, setLoaded] = useState<{ scope: string; lists: SetupLists } | null>(null);
  const missing = wanted && coId != null && loaded?.scope !== scope;

  useEffect(() => {
    if (!missing) return;
    let cancelled = false;
    (async () => {
      const params = new URLSearchParams({ co_id: String(coId) });
      if (branchId != null) params.set("branch_id", String(branchId));
      const { data } = await fetchWithCookie<{ data: SetupLists }>(`${setupUrl}?${params}`, "GET");
      if (!cancelled && data?.data) setLoaded({ scope, lists: data.data });
    })();
    return () => {
      cancelled = true;
    };
  }, [missing, setupUrl, coId, branchId, scope]);

  return useMemo(() => {
    const lists = loaded?.scope === scope ? loaded.lists : {};
    return {
      shifts: lists.shifts ?? NO_OPTIONS,
      machines: lists.machines ?? NO_OPTIONS,
      qualities: lists.qualities ?? NO_OPTIONS,
    };
  }, [loaded, scope]);
}

/** Date range fields that every production list starts with. */
export const DATE_FIELDS: readonly ListFilterField[] = Object.freeze([
  { key: "from_date", label: "From Date", type: "date" },
  { key: "to_date", label: "To Date", type: "date" },
]);
