"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Alert, Snackbar } from "@mui/material";
import type { GridPaginationModel } from "@mui/x-data-grid";
import { useSidebarContext } from "@/components/dashboard/sidebarContext";
import IndexWrapper from "@/components/ui/IndexWrapper";
import { apiRoutesPortalMasters } from "@/utils/api";
import { fetchWithCookie } from "@/utils/apiClient2";
import DocDialog from "./DocDialog";
import type { DocForm, DocRow } from "./docForms";

/** List page of one NBJCL Master Data screen: its saved entries, newest first; a row opens the entry. */
export default function DocPage({ form }: { form: DocForm }) {
  const { selectedBranches } = useSidebarContext();
  const branchId = selectedBranches.length > 0 ? selectedBranches[0] : undefined;

  const [rows, setRows] = useState<DocRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [paging, setPaging] = useState<GridPaginationModel>({ pageSize: 10, page: 0 });
  const [search, setSearch] = useState("");
  const [dialog, setDialog] = useState<{ open: boolean; doc?: DocRow }>({ open: false });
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
      const { data, error } = await fetchWithCookie<{ data: Omit<DocRow, "id">[]; total: number }>(
        `${apiRoutesPortalMasters.NBJCL_MASTER_DATA}/${form.screen}/list?${params}`, "GET",
      );
      if (cancelled) return;
      // the key fields are the row's identity
      setRows((data?.data ?? []).map((r) => ({
        ...r, id: form.keys.map((k) => String(r[k.key] ?? "")).join("|") || form.screen,
      }) as DocRow));
      setTotal(data?.total ?? 0);
      if (error || !data) setToast({ text: error || "Failed to load entries", severity: "error" });
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [form, branchId, paging, search, reloadKey]);

  const openDoc = useCallback((doc?: DocRow) => setDialog({ open: true, doc }), []);
  const onSaved = useCallback((text: string) => {
    setToast({ text, severity: "success" });
    setReloadKey((k) => k + 1);
  }, []);
  const searchConfig = useMemo(
    () =>
      form.single
        ? undefined
        : {
          value: search,
          onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
            setSearch(e.target.value);
            setPaging((p) => ({ ...p, page: 0 }));
          },
          placeholder: form.searchPlaceholder,
          debounceDelayMs: 500,
        },
    [search, form],
  );

  return (
    <IndexWrapper
      title={form.title}
      rows={rows}
      columns={form.listColumns}
      rowCount={total}
      paginationModel={paging}
      onPaginationModelChange={setPaging}
      loading={loading}
      showLoadingUntilLoaded
      search={searchConfig}
      createAction={form.single ? undefined : { label: "Create Entry", onClick: () => openDoc() }}
      onView={openDoc}
      onEdit={openDoc}
      isRowEditable={(r) => r.editable}
    >
      <DocDialog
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
