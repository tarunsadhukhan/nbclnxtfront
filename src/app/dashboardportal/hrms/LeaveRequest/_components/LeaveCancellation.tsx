"use client";

import React, { useState } from "react";
import { Alert, Box, Paper, TextField, Typography } from "@mui/material";
import { Button } from "@/components/ui/button";
import { cancelLeaves, fetchLeaveCancelList } from "@/utils/hrmsService";
import { useLeaveRows } from "../hooks/useLeaveRows";
import { describeLeaves, leaveCancelColumns, leaveCancelSchema } from "../utils/leaveProcess";
import LeaveConfirmDialog from "./LeaveConfirmDialog";
import LeaveTickGrid from "./LeaveTickGrid";

const NO_FILTERS: Readonly<Record<"from_date" | "to_date" | "eb_no", string>> = Object.freeze({ from_date: "", to_date: "", eb_no: "" });

/** Cancels approved leaves and gives their days back to the balance. */
export default function LeaveCancellation({ branchId, branchName }: { branchId: string; branchName: string }) {
  const [filters, setFilters] = useState({ ...NO_FILTERS });
  const [confirming, setConfirming] = useState(false);
  const { rows, ticked, onTick, loading, saving, message, showError, clearMessage, fill, submit } =
    useLeaveRows({
      branchId,
      fetchRows: fetchLeaveCancelList,
      initialFilters: NO_FILTERS,
      tickAll: false,
    });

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
        <TextField
          size="small"
          type="date"
          label="Leave Start Date"
          value={filters.from_date}
          onChange={(e) => setFilters({ ...filters, from_date: e.target.value })}
          InputLabelProps={{ shrink: true }}
        />
        <TextField
          size="small"
          type="date"
          label="Leave End Date"
          value={filters.to_date}
          onChange={(e) => setFilters({ ...filters, to_date: e.target.value })}
          InputLabelProps={{ shrink: true }}
        />
        <TextField
          size="small"
          label="EB No"
          value={filters.eb_no}
          onChange={(e) => setFilters({ ...filters, eb_no: e.target.value.toUpperCase() })}
          sx={{ width: 140 }}
        />
        <Button variant="outline" onClick={() => fill(filters)}>
          Fill
        </Button>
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
