"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, MenuItem, Snackbar, TextField } from "@mui/material";
import type { GridColDef, GridPaginationModel } from "@mui/x-data-grid";
import { useSidebarContext } from "@/components/dashboard/sidebarContext";
import IndexWrapper from "@/components/ui/IndexWrapper";
import { apiRoutesPortalMasters } from "@/utils/api";
import { fetchWithCookie } from "@/utils/apiClient2";
import SettlementDialog from "./SettlementDialog";
import { dmy, money } from "./settlement";
import type { Mode, SettlementRow } from "./settlement";

const STATUS: Record<string, string> = { DRAFT: "To be paid", APPROVED: "Paid" };
const COLUMNS: GridColDef<SettlementRow>[] = [
  { field: "sett_no", headerName: "SETT. NO", width: 130 },
  { field: "sett_date", headerName: "DATE", width: 110, valueFormatter: (v: string) => dmy(v) },
  { field: "pf_no", headerName: "PF NO", width: 110 },
  { field: "ecode", headerName: "E. CODE", width: 100 },
  { field: "ename", headerName: "E. NAME", flex: 1, minWidth: 180 },
  { field: "gross", headerName: "GROSS", type: "number", width: 130, valueFormatter: (v: number) => money(v) },
  { field: "ded", headerName: "DEDUCTION", type: "number", width: 120, valueFormatter: (v: number) => money(v) },
  { field: "net", headerName: "NET PAY", type: "number", width: 130, valueFormatter: (v: number) => money(v) },
  { field: "cheque_no", headerName: "CHEQUE NO", width: 130 },
  { field: "status", headerName: "STATUS", width: 110, valueFormatter: (v: string) => STATUS[v] ?? v },
];

/** List of PF settlements: "settle" enters and changes them, "pay" records the payment of the unpaid ones. */
export default function SettlementPage({ mode }: { mode: Mode }) {
  const { selectedBranches } = useSidebarContext();
  const branchId = selectedBranches.length > 0 ? selectedBranches[0] : undefined;

  const [rows, setRows] = useState<SettlementRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [paging, setPaging] = useState<GridPaginationModel>({ pageSize: 10, page: 0 });
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(mode === "pay" ? "DRAFT" : "");
  const [dialog, setDialog] = useState<{ open: boolean; doc?: SettlementRow }>({ open: false });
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
      if (status) params.append("status", status);
      if (search) params.append("search", search);
      const { data, error } = await fetchWithCookie<{ data: SettlementRow[]; total: number }>(
        `${apiRoutesPortalMasters.WINSOME_PF_SETTLE}_list?${params}`, "GET",
      );
      if (cancelled) return;
      setRows(data?.data ?? []);
      setTotal(data?.total ?? 0);
      if (error || !data) setToast({ text: error || "Failed to load settlements", severity: "error" });
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [branchId, paging, search, status, reloadKey]);

  const openDoc = useCallback((doc?: SettlementRow) => setDialog({ open: true, doc }), []);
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
      placeholder: "Search by code, name, PF no, sett. no, cheque or date",
      debounceDelayMs: 500,
    }),
    [search],
  );

  return (
    <IndexWrapper
      title={mode === "pay" ? "PF Settlement - Payment" : "PF Settlement"}
      rows={rows}
      columns={COLUMNS}
      rowCount={total}
      paginationModel={paging}
      onPaginationModelChange={setPaging}
      loading={loading}
      showLoadingUntilLoaded
      search={searchConfig}
      createAction={mode === "settle" ? { label: "Create Settlement", onClick: () => openDoc() } : undefined}
      toolbarContent={
        <TextField
          select size="small" label="Status" value={status} sx={{ minWidth: 140 }}
          onChange={(e) => {
            setStatus(e.target.value);
            setPaging((p) => ({ ...p, page: 0 }));
          }}
          SelectProps={{ displayEmpty: true }} InputLabelProps={{ shrink: true }}
        >
          <MenuItem value="">All</MenuItem>
          <MenuItem value="DRAFT">To be paid</MenuItem>
          <MenuItem value="APPROVED">Paid</MenuItem>
        </TextField>
      }
      onView={openDoc}
      onEdit={openDoc}
      isRowEditable={(r) => r.status === "DRAFT"}
    >
      <SettlementDialog
        mode={mode}
        open={dialog.open}
        docEntry={dialog.doc?.id}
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
