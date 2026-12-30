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
import CreateWeavingProductionPage from "./CreateWeavingProductionPage";
import { ALL_ROWS, DATE_FIELDS, fetchProductionList, useFilterOptions } from "../_shared/productionList";
import type { WeavingProdRow } from "./types";

const TYPE_OPTIONS = Object.freeze([
  { label: "HESS", value: "HESS" },
  { label: "SACK", value: "SACK" },
]);

/**
 * Weaving Production — per-worker production entries for the weaving
 * department (table weaving_production). Each row records the worker, date,
 * shift, loom pair (MC-1/MC-2), line, quality, hours and production; the
 * rate comes from the wages quality master and the amount (rate x prod) and
 * payable (80% of amount) are computed by the database. Scoped by the
 * sidebar company/branch selection.
 */
export default function WeavingProductionPage() {
  const { selectedCompany, selectedBranches } = useSidebarContext();
  const coId = selectedCompany?.co_id;
  const branchId = selectedBranches.length > 0 ? selectedBranches[0] : undefined;

  const [rows, setRows] = useState<WeavingProdRow[]>([]);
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
    apiRoutesPortalMasters.WEAVING_PROD_SETUP, coId, branchId, filter.isOpen,
  );
  const filterFields = useMemo<ListFilterField[]>(
    () => [
      ...DATE_FIELDS,
      { key: "emp_code", label: "ECODE", type: "text" },
      { key: "emp_name", label: "Name", type: "text" },
      { key: "shift", label: "Shift", type: "select", options: options.shifts },
      { key: "machine_id", label: "Loom (MC-1 / MC-2)", type: "select", options: options.machines },
      { key: "line_no", label: "Line", type: "text" },
      { key: "quality_id", label: "Quality", type: "select", options: options.qualities },
      { key: "quality_type", label: "Type", type: "select", options: TYPE_OPTIONS },
      { key: "wk_hrs", label: "Wk Hrs", type: "number" },
      { key: "prod_qty", label: "Prod", type: "number" },
    ],
    [options],
  );

  const query = useMemo(
    () => ({ coId, branchId, search: searchQuery, filters: filter.values }),
    [coId, branchId, searchQuery, filter.values],
  );
  const fetchAllRows = useCallback(
    async () =>
      (await fetchProductionList<WeavingProdRow>(apiRoutesPortalMasters.WEAVING_PROD_TABLE, query, 1, ALL_ROWS)).rows,
    [query],
  );

  const fetchEntries = useCallback(async () => {
    if (query.coId == null) return;
    setLoading(true);
    try {
      const data = await fetchProductionList<WeavingProdRow>(
        apiRoutesPortalMasters.WEAVING_PROD_TABLE, query, paginationModel.page + 1, paginationModel.pageSize,
      );
      setRows(data.rows.map((r) => ({ ...r, id: r.weaving_prod_id })));
      setTotalRows(data.total);
    } catch (err: unknown) {
      setSnackbar({
        open: true,
        message: err instanceof Error ? err.message : "Error fetching weaving production",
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

  const handleEdit = useCallback((row: WeavingProdRow) => {
    setSelectedId(row.weaving_prod_id);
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

  const columns = useMemo<GridColDef<WeavingProdRow>[]>(
    () => [
      { field: "prod_date", headerName: "DATE", width: 105 },
      { field: "shift", headerName: "SHIFT", width: 70 },
      { field: "emp_code", headerName: "ECODE", width: 90 },
      { field: "emp_name", headerName: "NAME", flex: 1, minWidth: 150 },
      { field: "machine1_name", headerName: "MC-1", width: 70 },
      { field: "machine2_name", headerName: "MC-2", width: 70 },
      { field: "line_no", headerName: "LINE", width: 60 },
      { field: "quality_code", headerName: "Q-CODE", width: 80 },
      { field: "quality_desc", headerName: "QUALITY", flex: 1, minWidth: 150 },
      { field: "quality_type", headerName: "TYPE", width: 70 },
      { field: "wk_hrs", headerName: "WK HRS", type: "number", width: 80 },
      { field: "prod_qty", headerName: "PROD", type: "number", width: 85 },
      {
        field: "rate",
        headerName: "RATE",
        type: "number",
        width: 100,
        valueFormatter: (value: number | null) =>
          value != null ? value.toFixed(6) : "",
      },
      { field: "amount", headerName: "VALUE", type: "number", width: 85 },
      { field: "payable_amt", headerName: "PAYABLE", type: "number", width: 90 },
    ],
    [],
  );

  return (
    <IndexWrapper
      title="Weaving Production"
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
        placeholder: "Search by ECODE, name, loom or quality",
        debounceDelayMs: 500,
      }}
      createAction={{ label: "Create Entry", onClick: handleCreate }}
      onEdit={handleEdit}
      onFilterClick={filter.open}
      disableColumnFilter
      fetchAllRows={fetchAllRows}
      toolbarContent={<ListFilterBar filter={filter} />}
    >
      <ListFilterDialog filter={filter} title="Filter Weaving Production" fields={filterFields} />
      <CreateWeavingProductionPage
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
