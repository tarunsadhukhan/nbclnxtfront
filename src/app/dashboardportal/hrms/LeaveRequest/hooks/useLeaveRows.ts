"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { GridRowSelectionModel } from "@mui/x-data-grid";
import type { LeavePeriod, LeaveProcessRow } from "../types/leaveRequestTypes";

interface ApiResult<T> {
  data: T | null;
  error: string | null;
}

interface LeaveRowsResponse {
  data: LeaveProcessRow[];
  periods?: LeavePeriod[];
}

/**
 * Leaves of a branch with their ticks, and the action run on them. `fetchRows`
 * must be stable. Loads on opening, on `fill` and after a successful `submit`.
 */
export function useLeaveRows<F extends object>(params: {
  branchId: string;
  fetchRows: (branchId: string, filters: F) => Promise<ApiResult<LeaveRowsResponse>>;
  initialFilters: F;
  tickAll: boolean;
}) {
  const { branchId, fetchRows, initialFilters, tickAll } = params;
  const [applied, setApplied] = useState(initialFilters);
  const [rows, setRows] = useState<LeaveProcessRow[]>([]);
  const [periods, setPeriods] = useState<LeavePeriod[]>([]);
  const [tickedIds, setTickedIds] = useState<ReadonlySet<number>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; severity: "success" | "error" } | null>(null);

  useEffect(() => {
    if (!branchId) return;
    let active = true;
    setLoading(true);
    setRows([]);
    (async () => {
      const { data, error } = await fetchRows(branchId, applied);
      if (!active) return;
      const loaded = data?.data ?? [];
      if (error || !data) {
        setMessage({ text: error || "Failed to load the leaves", severity: "error" });
      }
      setRows(loaded);
      setPeriods(data?.periods ?? []);
      setTickedIds(new Set(tickAll ? loaded.map((r) => r.id) : []));
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [branchId, applied, fetchRows, tickAll]);

  const ticked = useMemo(() => rows.filter((r) => tickedIds.has(r.id)), [rows, tickedIds]);

  const onTick = useCallback(
    (model: GridRowSelectionModel) =>
      setTickedIds(
        new Set(
          rows
            .map((r) => r.id)
            .filter((id) => model.ids.has(id) === (model.type === "include")),
        ),
      ),
    [rows],
  );

  const fill = useCallback((filters: F) => {
    setMessage(null);
    setApplied({ ...filters });
  }, []);

  const showError = useCallback((text: string) => setMessage({ text, severity: "error" }), []);
  const clearMessage = useCallback(() => setMessage(null), []);

  const submit = useCallback(
    async (call: () => Promise<ApiResult<{ message: string }>>) => {
      setSaving(true);
      const { data, error } = await call();
      setSaving(false);
      if (error) {
        showError(error);
        return;
      }
      setMessage({ text: data?.message || "Saved", severity: "success" });
      setApplied((prev) => ({ ...prev }));
    },
    [showError],
  );

  return { rows, periods, ticked, onTick, loading, saving, message, showError, clearMessage, fill, submit };
}
