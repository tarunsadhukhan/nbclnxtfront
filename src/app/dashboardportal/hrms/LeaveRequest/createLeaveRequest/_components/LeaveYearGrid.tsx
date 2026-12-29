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
import type { LeaveYearBalance } from "../../types/leaveRequestTypes";
import { gridTableSx } from "../utils/gridTableSx";

/** Paid leave balance per leave year and the days this leave takes from each. */
export default function LeaveYearGrid({ years }: { years: LeaveYearBalance[] }) {
  return (
    <Paper className="px-4 py-2">
      <Typography variant="subtitle1" className="mb-1 font-semibold">
        Paid Leave Balance
      </Typography>
      {years.length ? (
        <Table size="small" sx={gridTableSx}>
          <TableHead>
            <TableRow>
              <TableCell>#</TableCell>
              <TableCell>Year</TableCell>
              <TableCell align="right">Balance</TableCell>
              <TableCell align="right">Taken</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {years.map((y, i) => (
              <TableRow key={y.leave_year}>
                <TableCell>{i + 1}</TableCell>
                <TableCell>{y.leave_year}</TableCell>
                <TableCell align="right">{y.balance}</TableCell>
                <TableCell align="right">{y.taken || ""}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <Typography variant="body2" color="error">
          No paid leave balance for this employee.
        </Typography>
      )}
    </Paper>
  );
}
