"use client";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Snackbar } from "@mui/material";
import { GridColDef, GridPaginationModel } from "@mui/x-data-grid";
import { apiRoutesPortalMasters } from "@/utils/api";
import IndexWrapper from "@/components/ui/IndexWrapper";
import {
  ListFilterBar, ListFilterDialog, useListFilter, type ListFilterField,
} from "@/components/ui/ListFilter";
import { useSidebarContext } from "@/components/dashboard/sidebarContext";
import CreateBeamProductionPage from "./CreateBeamProductionPage";
import { ALL_ROWS, DATE_FIELDS, fetchProductionList, useFilterOptions } from "../_shared/productionList";
import type { BeamingDocKey, BeamingProdRow } from "./types";

/**
 * Beaming Production — per-machine fortnight entries for the beaming department
 * (table beaming_production), one row per quality line. Editing any line opens
 * the whole document (fortnight + shift + machine) it belongs to, as on the
 * legacy "Prod - Beaming" screen. The machine's hours show on the document's
 * first line only. Scoped by the sidebar company/branch selection.
 */
export default function BeamProductionPage() {
  const { selectedCompany, selectedBranches } = useSidebarContext();
  const coId = selectedCompany?.co_id;
  const branchId = selectedBranches.length > 0 ? selectedBranches[0] : undefined;

  const [rows, setRows] = useState<BeamingProdRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalRows, setTotalRows] = useState(0);
  const [paginationModel, setPaginationModel] = useState<GridPaginationModel>({
    pageSize: 10,
    page: 0,
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editDoc, setEditDoc] = useState<BeamingDocKey | undefined>(undefined);
  const [snackbar, setSnackbar] = useState<{
    open: boolean;
    message: string;
    severity: "success" | "error";
  }>({ open: false, message: "", severity: "success" });

  const toFirstPage = useCallback(() => setPaginationModel((prev) => ({ ...prev, page: 0 })), []);
  const filter = useListFilter(toFirstPage);
  const options = useFilterOptions(
    apiRoutesPortalMasters.BEAMING_PROD_SETUP, coId, branchId, filter.isOpen,
  );
  const filterFields = useMemo<ListFilterField[]>(
    () => [
      ...DATE_FIELDS,
      { key: "shift", label: "Shift", type: "select", options: options.shifts },
      { key: "machine_id", label: "Machine", type: "select", options: options.machines },
      { key: "quality_id", label: "Quality", type: "select", options: options.qualities },
      { key: "prod_qty", label: "Prod Kg", type: "number" },
      { key: "wk_hrs", label: "Wk Hrs", type: "number" },
      { key: "lost_hrs", label: "Lost Hrs", type: "number" },
    ],
    [options],
  );

  const query = useMemo(
    () => ({ coId, branchId, search: searchQuery, filters: filter.values }),
    [coId, branchId, searchQuery, filter.values],
  );
  const fetchAllRows = useCallback(
    async () =>
      (await fetchProductionList<BeamingProdRow>(apiRoutesPortalMasters.BEAMING_PROD_TABLE, query, 1, ALL_ROWS)).rows,
    [query],
  );

  const fetchEntries = useCallback(async () => {
    if (query.coId == null) return;
    setLoading(true);
    try {
      const data = await fetchProductionList<BeamingProdRow>(
        apiRoutesPortalMasters.BEAMING_PROD_TABLE, query, paginationModel.page + 1, paginationModel.pageSize,
      );
      setRows(data.rows.map((r) => ({ ...r, id: r.beaming_prod_id })));
      setTotalRows(data.total);
    } catch (err: unknown) {
      setSnackbar({
        open: true,
        message: err instanceof Error ? err.message : "Error fetching beaming production",
        severity: "error",
      });
    } finally {
      setLoading(false);
    }
  }, [query, paginationModel.page, paginationModel.pageSize]);

  useEffect(() => {
    void fetchEntries();
  }, [fetchEntries]);

  const handleCreate = useCallback(() => {
    setEditDoc(undefined);
    setDialogOpen(true);
  }, []);

  const handleEdit = useCallback((row: BeamingProdRow) => {
    setEditDoc({ prod_date: row.prod_date.slice(0, 10), shift: row.shift, machine_id: row.machine_id });
    setDialogOpen(true);
  }, []);

  const handleDialogClose = useCallback(() => {
    setDialogOpen(false);
    setEditDoc(undefined);
  }, []);

  const handleSaved = useCallback(
    (message: string) => {
      setSnackbar({ open: true, message, severity: "success" });
      void fetchEntries();
    },
    [fetchEntries],
  );

  const columns = useMemo<GridColDef<BeamingProdRow>[]>(
    () => [
      { field: "prod_date", headerName: "F/N E. DATE", width: 105 },
      { field: "shift", headerName: "SHIFT", width: 70 },
      { field: "machine_name", headerName: "MC NO.", width: 100 },
      { field: "quality_code", headerName: "Q-CODE", width: 85 },
      { field: "quality_desc", headerName: "QUALITY", flex: 1, minWidth: 160 },
      { field: "prod_qty", headerName: "PROD-KG", type: "number", width: 100 },
      {
        field: "rate",
        headerName: "RATE",
        type: "number",
        width: 110,
        valueFormatter: (value: number | null) =>
          value != null ? value.toFixed(7) : "",
      },
      { field: "amount", headerName: "AMOUNT", type: "number", width: 95 },
      { field: "wk_hrs", headerName: "WK HRS", type: "number", width: 85 },
      { field: "lost_hrs", headerName: "LOST HRS", type: "number", width: 90 },
      { field: "divisible_hrs", headerName: "DIV HRS", type: "number", width: 90 },
    ],
    [],
  );

  return (
    <IndexWrapper
      title="Beaming Production"
      rows={rows}
      columns={columns}
      rowCount={totalRows}
      paginationModel={paginationModel}
      onPaginationModelChange={setPaginationModel}
      loading={loading}
      showLoadingUntilLoaded
      search={{
        value: searchQuery,
        onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
          setSearchQuery(e.target.value);
          toFirstPage();
        },
        placeholder: "Search by MC no, Q-code or quality",
        debounceDelayMs: 500,
      }}
      createAction={{ label: "Create Entry", onClick: handleCreate }}
      onEdit={handleEdit}
      onFilterClick={filter.open}
      disableColumnFilter
      fetchAllRows={fetchAllRows}
      toolbarContent={<ListFilterBar filter={filter} />}
    >
      <ListFilterDialog filter={filter} title="Filter Beaming Production" fields={filterFields} />
      {dialogOpen && (
        <CreateBeamProductionPage onClose={handleDialogClose} onSaved={handleSaved} editDoc={editDoc} />
      )}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
      >
        <Alert
          severity={snackbar.severity}
          onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
          sx={{ width: "100%" }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </IndexWrapper>
  );
}
