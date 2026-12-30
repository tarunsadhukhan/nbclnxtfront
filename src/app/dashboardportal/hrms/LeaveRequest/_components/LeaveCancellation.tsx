"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Alert, Box, Paper, Typography } from "@mui/material";
import { Button } from "@/components/ui/button";
import { ListFilterBar, ListFilterDialog, type ListFilterField } from "@/components/ui/ListFilter";
import { cancelLeaves, fetchLeaveCancelList } from "@/utils/hrmsService";
import { toOptions, useLeaveFilter, YES_NO_OPTIONS } from "../hooks/useLeaveFilter";
import { useLeaveRows } from "../hooks/useLeaveRows";
import { describeLeaves, leaveCancelColumns, leaveCancelSchema } from "../utils/leaveProcess";
import LeaveConfirmDialog from "./LeaveConfirmDialog";
import LeaveTickGrid from "./LeaveTickGrid";

const NO_FILTERS = Object.freeze({ from_date: "", to_date: "", eb_no: "" });
const fetchAll = (branchId: string) => fetchLeaveCancelList(branchId, NO_FILTERS);

/** Cancels approved leaves and gives their days back to the balance. */
export default function LeaveCancellation({ branchId, branchName }: { branchId: string; branchName: string }) {
  const { filter, fetchRows, allRows, fields } = useLeaveFilter(branchId, fetchAll);
  const [confirming, setConfirming] = useState(false);
  const { rows, ticked, onTick, loading, saving, message, showError, clearMessage, submit } =
    useLeaveRows({
      branchId,
      fetchRows,
      tickAll: false,
    });

  useEffect(() => clearMessage(), [filter.values, clearMessage]);

  const filterFields = useMemo<ListFilterField[]>(
    () => [
      ...fields,
      {
        key: "processed_period", label: "Processed In", type: "select",
        options: toOptions(allRows.map((r) => r.processed_period)),
      },
      { key: "wages_run", label: "Wages Run", type: "select", options: YES_NO_OPTIONS },
    ],
    [fields, allRows],
  );

  const paid = ticked.filter((r) => r.wages_run);
  const paidPeriods = [...new Set(paid.map((r) => r.processed_period ?? r.period_name))].join(", ");

  const handleConfirm = async () => {
    const parsed = leaveCancelSchema.safeParse({
      branch_id: branchId,
      leave_transaction_ids: ticked.map((r) => r.id),
    });
    if (parsed.success) await submit(() => cancelLeaves(parsed.data));
    else showError(parsed.error.issues[0]?.message ?? "Validation failed");
    setConfirming(false);
  };

  return (
    <Paper className="p-4">
      <Typography variant="h5">Leave Cancellation - {branchName}</Typography>
      <Box className="flex flex-wrap items-center gap-3 py-3">
        <ListFilterBar filter={filter} />
        <Button
          variant="destructive"
          className="ml-auto"
          disabled={loading || saving || !ticked.length}
          onClick={() => setConfirming(true)}
        >
          Cancel Leave ({ticked.length})
        </Button>
      </Box>
      {message ? (
        <Alert severity={message.severity} onClose={clearMessage} sx={{ mb: 1.5 }}>
          {message.text}
        </Alert>
      ) : null}
      <LeaveTickGrid
        rows={rows}
        columns={leaveCancelColumns}
        ticked={ticked}
        onTick={onTick}
        loading={loading}
      />
      <ListFilterDialog filter={filter} title="Filter Leave Cancellation" fields={filterFields} />
      <LeaveConfirmDialog
        open={confirming}
        title="Cancel leave"
        confirmLabel="Yes, cancel leave"
        saving={saving}
        onClose={() => setConfirming(false)}
        onConfirm={handleConfirm}
      >
        <Typography>
          {describeLeaves(ticked)} will be cancelled. The days go back to the leave balance.
        </Typography>
        {paid.length ? (
          <Alert severity="warning">
            Wages have already been run for {describeLeaves(paid)}. Run the wages again for that
            fortnight: {paidPeriods}.
          </Alert>
        ) : null}
      </LeaveConfirmDialog>
    </Paper>
  );
}
