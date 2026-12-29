"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Alert, Box, Paper, TextField, Typography } from "@mui/material";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import { fetchLeaveAvailableList } from "@/utils/hrmsService";
import type { LeaveAvailableRow } from "../types/leaveRequestTypes";
import { LEAVE_GRID_HEIGHT } from "../utils/leaveProcess";

/** Employees of the branch with paid leave left, days per leave year and total. */
export default function LeaveAvailableGrid({ branchId }: { branchId: string }) {
  const [rows, setRows] = useState<LeaveAvailableRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (!branchId) return;
    let active = true;
    setLoading(true);
    setError(null);
    (async () => {
      const { data, error: err } = await fetchLeaveAvailableList(branchId);
      if (!active) return;
      if (err || !data) setError(err || "Failed to load the available leave");
      setRows((data?.data ?? []) as LeaveAvailableRow[]);
      setLoading(false);
    })();
    return () => {
      active = false;
    };
  }, [branchId]);

  const columns = useMemo<GridColDef<LeaveAvailableRow>[]>(() => {
    const years = [...new Set(rows.flatMap((r) => Object.keys(r.years)))].sort();
    return [
      { field: "eb_no", headerName: "EB No", width: 100 },
      { field: "worker_name", headerName: "Worker Name", flex: 1, minWidth: 180 },
      { field: "department", headerName: "Department", flex: 0.8, minWidth: 140 },
      { field: "leave_type", headerName: "Leave Type", width: 130 },
      ...years.map(
        (y): GridColDef<LeaveAvailableRow> => ({
          field: `year_${y}`,
          headerName: y,
          type: "number",
          width: 80,
          valueGetter: (_value, row) => row.years[y] ?? null,
        }),
      ),
      { field: "total", headerName: "Available", type: "number", width: 100 },
    ];
  }, [rows]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      `${r.eb_no} ${r.worker_name} ${r.department}`.toLowerCase().includes(q),
    );
  }, [rows, search]);

  return (
    <Paper className="p-4">
      <Typography variant="h5">Paid Leave Available</Typography>
      {error ? <Alert severity="error">{error}</Alert> : null}
      <Box className="flex flex-wrap items-center justify-between gap-3 py-3">
        <TextField
          size="small"
          label="Search EB No, name or department"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ width: 320 }}
        />
        <Typography variant="body2">
          {shown.length} employees, {shown.reduce((sum, r) => sum + r.total, 0)}{" "}
          days available
        </Typography>
      </Box>
      <div style={{ height: LEAVE_GRID_HEIGHT }}>
        <DataGrid
          rows={shown}
          columns={columns}
          loading={loading}
          density="compact"
          showCellVerticalBorder
          showColumnVerticalBorder
          disableRowSelectionOnClick
          initialState={{ pagination: { paginationModel: { pageSize: 50 } } }}
          pageSizeOptions={[25, 50, 100]}
          localeText={{ noRowsLabel: "No paid leave available" }}
        />
      </div>
    </Paper>
  );
}
