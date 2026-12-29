"use client";

import React, { useEffect, useState } from "react";
import { Alert, Box, Paper, TextField, Typography } from "@mui/material";
import { Button } from "@/components/ui/button";
import { fetchLeaveProcessList, processLeaves } from "@/utils/hrmsService";
import { useLeaveRows } from "../hooks/useLeaveRows";
import {
  countOtherFortnight,
  describeLeaves,
  formatIsoDate,
  leaveProcessColumns,
  leaveProcessSchema,
} from "../utils/leaveProcess";
import LeaveConfirmDialog from "./LeaveConfirmDialog";
import LeaveTickGrid from "./LeaveTickGrid";
import PeriodSelect from "./PeriodSelect";

const NO_FILTERS: Readonly<Record<"from_date" | "to_date" | "fn_end_date", string>> = Object.freeze({ from_date: "", to_date: "", fn_end_date: "" });

/** Puts approved leaves into the fortnight whose wages pay them. */
export default function LeaveProcess({ branchId, branchName }: { branchId: string; branchName: string }) {
  const [filters, setFilters] = useState({ ...NO_FILTERS });
  const [periodId, setPeriodId] = useState(0);
  const [confirming, setConfirming] = useState(false);
  const {
    rows, periods, ticked, onTick, loading, saving, message, showError, clearMessage, fill, submit,
  } = useLeaveRows({
    branchId,
    fetchRows: fetchLeaveProcessList,
    initialFilters: NO_FILTERS,
    tickAll: true,
  });

  useEffect(() => setPeriodId(0), [branchId]);

  const period = periods.find((p) => p.pay_period_id === periodId);
  const toPay = ticked.filter((r) => !r.already_paid);
  const otherFortnight = period ? countOtherFortnight(ticked, period.to_date) : 0;

  const getPayload = () => {
    const parsed = leaveProcessSchema.safeParse({
      branch_id: branchId,
      pay_period_id: period?.pay_period_id ?? 0,
      leave_transaction_ids: ticked.map((r) => r.id),
    });
    if (parsed.success) return parsed.data;
    showError(parsed.error.issues[0]?.message ?? "Validation failed");
    return null;
  };

  const handleProcess = () => {
    if (!getPayload()) return;
    clearMessage();
    setConfirming(true);
  };

  const handleConfirm = async () => {
    const payload = getPayload();
    if (payload) await submit(() => processLeaves(payload));
    setConfirming(false);
  };

  return (
    <Paper className="p-4">
      <Typography variant="h5">Leave Process - {branchName}</Typography>
      <Typography variant="body2" color="text.secondary">
        Only processed leaves are paid by the wages process.
      </Typography>
      <Box className="flex flex-wrap items-start gap-3 py-3">
        <PeriodSelect
          periods={periods}
          value={periodId}
          onChange={setPeriodId}
          required
          helperText={period ? `F/N ends ${formatIsoDate(period.to_date)}` : "Fortnight the leaves are paid in"}
          sx={{ width: 240 }}
        />
        <TextField
          size="small"
          type="date"
          label="Leave From"
          value={filters.from_date}
          onChange={(e) => setFilters({ ...filters, from_date: e.target.value })}
          InputLabelProps={{ shrink: true }}
        />
        <TextField
          size="small"
          type="date"
          label="Leave To"
          value={filters.to_date}
          onChange={(e) => setFilters({ ...filters, to_date: e.target.value })}
          InputLabelProps={{ shrink: true }}
        />
        <TextField
          size="small"
          type="date"
          label="F/N End Date"
          value={filters.fn_end_date}
          onChange={(e) => setFilters({ ...filters, fn_end_date: e.target.value })}
          InputLabelProps={{ shrink: true }}
        />
        <Button variant="outline" onClick={() => fill(filters)}>
          Fill
        </Button>
        <Button
          className="ml-auto"
          disabled={loading || saving || !ticked.length}
          onClick={handleProcess}
        >
          Process ({ticked.length})
        </Button>
      </Box>
      {message ? (
        <Alert severity={message.severity} onClose={clearMessage} sx={{ mb: 1.5 }}>
          {message.text}
        </Alert>
      ) : null}
      <LeaveTickGrid
        rows={rows}
        columns={leaveProcessColumns}
        ticked={ticked}
        onTick={onTick}
        loading={loading}
      />
      <LeaveConfirmDialog
        open={confirming}
        title="Process leave"
        confirmLabel="Yes, process"
        saving={saving}
        onClose={() => setConfirming(false)}
        onConfirm={handleConfirm}
      >
        <Typography>
          {describeLeaves(ticked)} will be paid in {period?.name}, F/N ending{" "}
          {formatIsoDate(period?.to_date)}.
        </Typography>
        {period?.wages_run && toPay.length ? (
          <Alert severity="warning">
            Wages have already been run for {period.name}. Run them again, or{" "}
            {describeLeaves(toPay)} will not be paid.
          </Alert>
        ) : null}
        {otherFortnight ? (
          <Alert severity="warning">
            {otherFortnight} of them {otherFortnight === 1 ? "was" : "were"} entered in a different
            fortnight.
          </Alert>
        ) : null}
      </LeaveConfirmDialog>
    </Paper>
  );
}
