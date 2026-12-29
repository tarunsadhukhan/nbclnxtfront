"use client";

import React, { useMemo } from "react";
import {
  DataGrid,
  type GridColDef,
  type GridRowSelectionModel,
} from "@mui/x-data-grid";
import { LEAVE_GRID_HEIGHT } from "../utils/leaveProcess";
import type { LeaveProcessRow } from "../types/leaveRequestTypes";

interface LeaveTickGridProps {
  rows: LeaveProcessRow[];
  columns: GridColDef<LeaveProcessRow>[];
  ticked: LeaveProcessRow[];
  onTick: (model: GridRowSelectionModel) => void;
  loading: boolean;
}

/** Leaves with a tick box each; the ticks are held by the parent. */
export default function LeaveTickGrid({ rows, columns, ticked, onTick, loading }: LeaveTickGridProps) {
  const model = useMemo<GridRowSelectionModel>(
    () => ({ type: "include", ids: new Set(ticked.map((r) => r.id)) }),
    [ticked],
  );

  // keepNonExistentRowsSelected: otherwise the grid drops the old ticks after a
  // reload and reports that as a change, which would undo the new ticks.
  return (
    <div style={{ height: LEAVE_GRID_HEIGHT }}>
      <DataGrid
        rows={rows}
        columns={columns}
        loading={loading}
        density="compact"
        showCellVerticalBorder
        showColumnVerticalBorder
        checkboxSelection
        disableRowSelectionOnClick
        disableRowSelectionExcludeModel
        disableColumnFilter
        keepNonExistentRowsSelected
        rowSelectionModel={model}
        onRowSelectionModelChange={onTick}
        initialState={{ pagination: { paginationModel: { pageSize: 50 } } }}
        pageSizeOptions={[25, 50, 100]}
        localeText={{ noRowsLabel: "No leaves found" }}
      />
    </div>
  );
}
