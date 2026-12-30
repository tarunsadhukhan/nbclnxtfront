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
 * must be stable. Loads on opening, with another `fetchRows` and after a successful `submit`.
 */
export function useLeaveRows(params: {
  branchId: string;
  fetchRows: (branchId: string) => Promise<ApiResult<LeaveRowsResponse>>;
  tickAll: boolean;
}) {
  const { branchId, fetchRows, tickAll } = params;
  const [reloads, setReloads] = useState(0);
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
      const { data, error } = await fetchRows(branchId);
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
  }, [branchId, reloads, fetchRows, tickAll]);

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
      setReloads((n) => n + 1);
    },
    [showError],
  );

  return { rows, periods, ticked, onTick, loading, saving, message, showError, clearMessage, submit };
}
