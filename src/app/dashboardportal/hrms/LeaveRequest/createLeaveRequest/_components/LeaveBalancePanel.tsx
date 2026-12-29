"use client";

import React from "react";
import {
  Paper,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import type { LeaveLedgerEntry } from "../../types/leaveRequestTypes";
import { gridTableSx } from "../utils/gridTableSx";

interface LeaveBalancePanelProps {
  ledger: LeaveLedgerEntry[];
  selectedLeaveTypeId?: number;
}

export default function LeaveBalancePanel({
  ledger,
  selectedLeaveTypeId,
}: LeaveBalancePanelProps) {
  if (!ledger.length) return null;

  const filtered = selectedLeaveTypeId
    ? ledger.filter((l) => l.leave_type_id === selectedLeaveTypeId)
    : ledger;
  if (!filtered.length) return null;

  return (
    <Paper className="px-4 py-2">
      <Typography variant="subtitle1" className="mb-1 font-semibold">
        Leave Taken
      </Typography>
      <Table size="small" sx={gridTableSx}>
        <TableHead>
          <TableRow>
            <TableCell>Leave Type</TableCell>
            <TableCell align="right">This Month</TableCell>
            <TableCell align="right">This Year</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {filtered.map((entry) => (
            <TableRow key={entry.leave_type_id}>
              <TableCell>{entry.leave_type}</TableCell>
              <TableCell align="right">
                {entry.leaves_taken_this_month ?? 0}
              </TableCell>
              <TableCell align="right">
                {entry.leaves_taken_this_year ?? 0}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Paper>
  );
}
