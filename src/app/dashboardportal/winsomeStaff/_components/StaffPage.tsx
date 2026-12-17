"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Snackbar } from "@mui/material";
import type { GridColDef, GridPaginationModel } from "@mui/x-data-grid";
import { useSidebarContext } from "@/components/dashboard/sidebarContext";
import IndexWrapper from "@/components/ui/IndexWrapper";
import { fetchWithCookie } from "@/utils/apiClient2";
import StaffDialog from "./StaffDialog";
import type { StaffDocRow, StaffForm } from "./staffForms";

const KEY_COLUMNS: GridColDef<StaffDocRow>[] = [
  { field: "edate", headerName: "DATE", width: 120, valueFormatter: (v: string) => v.split("-").reverse().join("-") },
  { field: "egroup", headerName: "E-GROUP", flex: 1, minWidth: 130 },
  { field: "sub_group", headerName: "SUB GROUP", flex: 1, minWidth: 130 },
  { field: "line_count", headerName: "EMPLOYEES", type: "number", width: 110 },
];
const COLUMNS: Record<StaffForm["kind"], GridColDef<StaffDocRow>[]> = {
  rate: [
    ...KEY_COLUMNS,
    { field: "basic", headerName: "BASIC", type: "number", width: 140 },
    { field: "da", headerName: "DA", type: "number", width: 140 },
  ],
  attn: [
    ...KEY_COLUMNS,
    { field: "present", headerName: "PRESENT", type: "number", width: 110 },
    { field: "absent", headerName: "ABSENT", type: "number", width: 110 },
    { field: "payable", headerName: "PAYABLE", type: "number", width: 110 },
    { field: "ot", headerName: "OT HRS", type: "number", width: 110 },
  ],
};

/** List page of a Winsome STAFF form. */
export default function StaffPage({ form }: { form: StaffForm }) {
  const { selectedBranches } = useSidebarContext();
  const branchId = selectedBranches.length > 0 ? selectedBranches[0] : undefined;

  const [rows, setRows] = useState<StaffDocRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [paging, setPaging] = useState<GridPaginationModel>({ pageSize: 10, page: 0 });
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState<{ open: boolean; doc?: StaffDocRow }>({ open: false });
  const [toast, setToast] = useState<{ text: string; severity: "success" | "error" } | null>(null);

  useEffect(() => {
    if (branchId == null) {
      setRows([]);
      setTotal(0);
      setLoading(false);
      return;
    }
    let cancelled = false; // a superseded search or page must not land its rows
    setLoading(true);
    (async () => {
      const params = new URLSearchParams({
        branch_id: String(branchId), page: String(paging.page + 1), limit: String(paging.pageSize),
      });
      if (search) params.append("search", search);
      const { data, error } = await fetchWithCookie<{ data: StaffDocRow[]; total: number }>(
        `${form.url}_list?${params}`, "GET",
      );
      if (cancelled) return;
      setRows(data?.data ?? []);
      setTotal(data?.total ?? 0);
      if (error || !data) setToast({ text: error || "Failed to load entries", severity: "error" });
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [form, branchId, paging, search, reloadKey]);

  const openDoc = useCallback((doc?: StaffDocRow) => setDialog({ open: true, doc }), []);
  const onSaved = useCallback((text: string) => {
    setToast({ text, severity: "success" });
    setReloadKey((k) => k + 1);
  }, []);
  const searchConfig = useMemo(
    () => ({
      value: search,
      onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
        setSearch(e.target.value);
        setPaging((p) => ({ ...p, page: 0 }));
      },
      placeholder: "Search by group or date (dd-mm-yyyy)",
      debounceDelayMs: 500,
    }),
    [search],
  );

  return (
    <IndexWrapper
      title={form.title}
      rows={rows}
      columns={COLUMNS[form.kind]}
      rowCount={total}
      paginationModel={paging}
      onPaginationModelChange={setPaging}
      loading={loading}
      showLoadingUntilLoaded
      search={searchConfig}
      createAction={{ label: "Create Entry", onClick: () => openDoc() }}
      onView={openDoc}
      onEdit={openDoc}
      isRowEditable={(r) => r.editable}
    >
      <StaffDialog
        form={form}
        open={dialog.open}
        doc={dialog.doc}
        branchId={branchId}
        onClose={() => setDialog({ open: false })}
        onSaved={onSaved}
      />
      <Snackbar
        open={toast != null}
        autoHideDuration={4000}
        onClose={() => setToast(null)}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
      >
        <Alert severity={toast?.severity ?? "success"} onClose={() => setToast(null)} sx={{ width: "100%" }}>
          {toast?.text}
        </Alert>
      </Snackbar>
    </IndexWrapper>
  );
}
