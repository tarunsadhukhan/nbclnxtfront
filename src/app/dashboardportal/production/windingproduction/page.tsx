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
import CreateWindingProductionPage from "./CreateWindingProductionPage";
import { ALL_ROWS, DATE_FIELDS, fetchProductionList, useFilterOptions } from "../_shared/productionList";
import type { WindingProdRow } from "./types";

/**
 * Winding Production — daily per-worker production entries for the winding
 * department (table winding_production). Each row records the worker, date,
 * shift, quality, production hours and kg; the rate comes from the winding
 * incentive master and the amount (rate x hours) is computed by the
 * database. Scoped by the sidebar company/branch selection.
 */
export default function WindingProductionPage() {
  const { selectedCompany, selectedBranches } = useSidebarContext();
  const coId = selectedCompany?.co_id;
  const branchId = selectedBranches.length > 0 ? selectedBranches[0] : undefined;

  const [rows, setRows] = useState<WindingProdRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalRows, setTotalRows] = useState(0);
  const [paginationModel, setPaginationModel] = useState<GridPaginationModel>({
    pageSize: 10,
    page: 0,
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<number | undefined>(undefined);
  const [snackbar, setSnackbar] = useState<{
    open: boolean;
    message: string;
    severity: "success" | "error";
  }>({ open: false, message: "", severity: "success" });

  const toFirstPage = useCallback(() => setPaginationModel((prev) => ({ ...prev, page: 0 })), []);
  const filter = useListFilter(toFirstPage);
  const options = useFilterOptions(
    apiRoutesPortalMasters.WINDING_PROD_SETUP, coId, branchId, filter.isOpen,
  );
  const filterFields = useMemo<ListFilterField[]>(
    () => [
      ...DATE_FIELDS,
      { key: "emp_code", label: "ECODE", type: "text" },
      { key: "emp_name", label: "Name", type: "text" },
      { key: "shift", label: "Shift", type: "select", options: options.shifts },
      { key: "wdg_q_id", label: "Quality", type: "select", options: options.qualities },
      { key: "grist", label: "Grist", type: "number" },
      { key: "prod_hrs", label: "Prod Hrs", type: "number" },
      { key: "prod_kg", label: "Prod Kg", type: "number" },
    ],
    [options],
  );

  const query = useMemo(
    () => ({ coId, branchId, search: searchQuery, filters: filter.values }),
    [coId, branchId, searchQuery, filter.values],
  );
  const fetchAllRows = useCallback(
    async () =>
      (await fetchProductionList<WindingProdRow>(apiRoutesPortalMasters.WINDING_PROD_TABLE, query, 1, ALL_ROWS)).rows,
    [query],
  );

  const fetchEntries = useCallback(async () => {
    if (query.coId == null) return;
    setLoading(true);
    try {
      const data = await fetchProductionList<WindingProdRow>(
        apiRoutesPortalMasters.WINDING_PROD_TABLE, query, paginationModel.page + 1, paginationModel.pageSize,
      );
      setRows(data.rows.map((r) => ({ ...r, id: r.winding_prod_id })));
      setTotalRows(data.total);
    } catch (err: unknown) {
      setSnackbar({
        open: true,
        message: err instanceof Error ? err.message : "Error fetching winding production",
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
    setSelectedId(undefined);
    setDialogOpen(true);
  }, []);

  const handleEdit = useCallback((row: WindingProdRow) => {
    setSelectedId(row.winding_prod_id);
    setDialogOpen(true);
  }, []);

  const handleDialogClose = useCallback(() => {
    setDialogOpen(false);
    setSelectedId(undefined);
  }, []);

  const handleSaved = useCallback(
    (message: string) => {
      setSnackbar({ open: true, message, severity: "success" });
      void fetchEntries();
    },
    [fetchEntries],
  );

  const columns = useMemo<GridColDef<WindingProdRow>[]>(
    () => [
      { field: "prod_date", headerName: "DATE", width: 105 },
      { field: "shift", headerName: "SHIFT", width: 70 },
      { field: "emp_code", headerName: "ECODE", width: 90 },
      { field: "emp_name", headerName: "NAME", flex: 1, minWidth: 160 },
      { field: "quality_name", headerName: "QUALITY", flex: 1, minWidth: 160 },
      { field: "grist", headerName: "GRIST", type: "number", width: 80 },
      { field: "prod_hrs", headerName: "PROD HRS", type: "number", width: 95 },
      { field: "prod_kg", headerName: "PROD KG", type: "number", width: 95 },
      { field: "unit", headerName: "UNIT", width: 70 },
      {
        field: "rate",
        headerName: "RATE",
        type: "number",
        width: 110,
        valueFormatter: (value: number | null) =>
          value != null ? value.toFixed(8) : "",
      },
      { field: "amount", headerName: "AMT", type: "number", width: 90 },
    ],
    [],
  );

  return (
    <IndexWrapper
      title="Winding Production"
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
        placeholder: "Search by ECODE, name or quality",
        debounceDelayMs: 500,
      }}
      createAction={{ label: "Create Entry", onClick: handleCreate }}
      onEdit={handleEdit}
      onFilterClick={filter.open}
      disableColumnFilter
      fetchAllRows={fetchAllRows}
      toolbarContent={<ListFilterBar filter={filter} />}
    >
      <ListFilterDialog filter={filter} title="Filter Winding Production" fields={filterFields} />
      <CreateWindingProductionPage
        open={dialogOpen}
        onClose={handleDialogClose}
        onSaved={handleSaved}
        editId={selectedId}
      />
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
