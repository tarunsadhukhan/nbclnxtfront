"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Snackbar } from "@mui/material";
import type { GridColDef, GridPaginationModel } from "@mui/x-data-grid";
import { useSidebarContext } from "@/components/dashboard/sidebarContext";
import IndexWrapper from "@/components/ui/IndexWrapper";
import { apiRoutesPortalMasters } from "@/utils/api";
import { fetchWithCookie } from "@/utils/apiClient2";
import PlClDialog from "./PlClDialog";
import type { PlClDocRow } from "./types";

const dmy = (v: string) => v.split("-").reverse().join("-");
const COLUMNS: GridColDef<PlClDocRow>[] = [
  { field: "doc_entry", headerName: "ENTRY NO", width: 100, align: "left" },
  { field: "fne_date", headerName: "F/N E. DATE", width: 130, valueFormatter: dmy },
  { field: "pname", headerName: "FORTNIGHT", flex: 1, minWidth: 130 },
  { field: "doc_date", headerName: "ENTRY DATE", width: 130, valueFormatter: dmy },
  { field: "line_count", headerName: "EMPLOYEES", type: "number", width: 110 },
  { field: "pl", headerName: "PL DAYS", type: "number", width: 100 },
  { field: "cl", headerName: "CL DAYS", type: "number", width: 100 },
  { field: "net", headerName: "NET PAYABLE", type: "number", width: 140 },
];

/** Winsome Entries > PL / CL (legacy Smart-Eye Winsome FrmLeaveCLPL_WIL). */
export default function PlClPage() {
  const { selectedBranches } = useSidebarContext();
  const branchId = selectedBranches.length > 0 ? selectedBranches[0] : undefined;

  const [rows, setRows] = useState<PlClDocRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [paging, setPaging] = useState<GridPaginationModel>({ pageSize: 10, page: 0 });
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState<{ open: boolean; doc?: PlClDocRow }>({ open: false });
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
      const { data, error } = await fetchWithCookie<{ data: PlClDocRow[]; total: number }>(
        `${apiRoutesPortalMasters.WINSOME_PLCL_LIST}?${params}`, "GET",
      );
      if (cancelled) return;
      setRows(data?.data ?? []);
      setTotal(data?.total ?? 0);
      if (error || !data) setToast({ text: error || "Failed to load PL / CL entries", severity: "error" });
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [branchId, paging, search, reloadKey]);

  const openDoc = useCallback((doc?: PlClDocRow) => setDialog({ open: true, doc }), []);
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
      placeholder: "Search by employee, entry no, fortnight or date (dd-mm-yyyy)",
      debounceDelayMs: 500,
    }),
    [search],
  );

  return (
    <IndexWrapper
      title="PL / CL"
      rows={rows}
      columns={COLUMNS}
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
      <PlClDialog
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
