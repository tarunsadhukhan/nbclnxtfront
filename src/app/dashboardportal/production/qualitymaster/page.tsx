"use client";
import React, { useEffect, useMemo, useState, useCallback } from "react";
import { Snackbar, Alert } from "@mui/material";
import { GridColDef, GridPaginationModel } from "@mui/x-data-grid";
import { apiRoutesPortalMasters } from "@/utils/api";
import IndexWrapper from "@/components/ui/IndexWrapper";
import {
	ListFilterBar, ListFilterDialog, useListFilter, type ListFilterField, type ListFilterValues,
} from "@/components/ui/ListFilter";
import { ALL_ROWS, fetchProductionList } from "../_shared/productionList";
import CreateQualityPage from "./CreateQualityPage";

type QualityRow = {
	id: number;
	quality_id: number;
	dept_name: string;
	quality_code: string;
	quality_desc: string;
	quality_rate: number | null;
	conv_factor: number | null;
	status_id: number | null;
	status_name: string;
	active_label: "Yes" | "No";
};

// Standard status contract (instructions.md): 1 Open, 3 Approved, 4 Rejected
const STATUS_OPEN = 1;
// Legacy imported rows have no status yet — treat as Open
const isOpen = (row: QualityRow) => row.status_id === null || row.status_id === STATUS_OPEN;

const STATUS_OPTIONS = Object.freeze([
	{ label: "Open", value: "1" },
	{ label: "Approved", value: "3" },
	{ label: "Rejected", value: "4" },
]);
const ACTIVE_OPTIONS = Object.freeze([
	{ label: "Yes", value: "1" },
	{ label: "No", value: "0" },
]);

const toRow = (r: Record<string, unknown>): QualityRow => ({
	id: r.quality_id as number,
	quality_id: r.quality_id as number,
	dept_name: (r.dept_name as string) ?? "",
	quality_code: (r.quality_code as string) ?? "",
	quality_desc: (r.quality_desc as string) ?? "",
	quality_rate: r.quality_rate == null ? null : Number(r.quality_rate),
	conv_factor: r.conv_factor == null ? null : Number(r.conv_factor),
	status_id: r.status_id == null ? null : Number(r.status_id),
	status_name: (r.status_name as string) ?? "",
	active_label: r.active === 0 ? "No" : "Yes",
});

const fetchQualityRows = async (search: string, filters: ListFilterValues, page: number, limit: number) => {
	const { rows, total } = await fetchProductionList<Record<string, unknown>>(
		apiRoutesPortalMasters.QUALITY_TABLE, { search, filters }, page, limit,
	);
	return { rows: rows.map(toRow), total };
};

export default function QualityMasterPage() {
	const [rows, setRows] = useState<QualityRow[]>([]);
	const [loading, setLoading] = useState(true);
	const [totalRows, setTotalRows] = useState(0);
	const [paginationModel, setPaginationModel] = useState<GridPaginationModel>({
		pageSize: 10,
		page: 0,
	});
	const [searchQuery, setSearchQuery] = useState("");
	const [snackbar, setSnackbar] = useState<{
		open: boolean;
		message: string;
		severity: "success" | "error";
	}>({ open: false, message: "", severity: "success" });

	const [dialogOpen, setDialogOpen] = useState(false);
	const [selectedId, setSelectedId] = useState<number | undefined>(undefined);

	const toFirstPage = useCallback(() => setPaginationModel((prev) => ({ ...prev, page: 0 })), []);
	const filter = useListFilter(toFirstPage);
	const filters = filter.values;

	// The departments that have qualities, read when the Filter popup opens.
	const [departments, setDepartments] = useState<string[]>([]);
	useEffect(() => {
		if (!filter.isOpen) return;
		let cancelled = false;
		fetchQualityRows("", {}, 1, ALL_ROWS)
			.then(({ rows: all }) => {
				if (!cancelled) setDepartments([...new Set(all.map((r) => r.dept_name).filter(Boolean))].sort());
			})
			.catch(() => {
				if (!cancelled) setSnackbar({ open: true, message: "Failed to load the departments", severity: "error" });
			});
		return () => {
			cancelled = true;
		};
	}, [filter.isOpen]);
	const filterFields = useMemo<ListFilterField[]>(
		() => [
			{
				key: "dept_name", label: "Department", type: "select",
				options: departments.map((d) => ({ label: d, value: d })),
			},
			{ key: "quality_code", label: "Quality Code", type: "text" },
			{ key: "quality_desc", label: "Quality Description", type: "text" },
			{ key: "conv_factor", label: "Conv. Factor", type: "number" },
			{ key: "status_id", label: "Status", type: "select", options: STATUS_OPTIONS },
			{ key: "active", label: "Active", type: "select", options: ACTIVE_OPTIONS },
		],
		[departments]
	);

	const fetchAllRows = useCallback(
		async () => (await fetchQualityRows(searchQuery, filters, 1, ALL_ROWS)).rows,
		[searchQuery, filters]
	);

	const fetchQualities = useCallback(async () => {
		setLoading(true);
		try {
			const data = await fetchQualityRows(
				searchQuery, filters, paginationModel.page + 1, paginationModel.pageSize,
			);
			setRows(data.rows);
			setTotalRows(data.total);
		} catch (err: unknown) {
			const message = err instanceof Error ? err.message : "Error fetching qualities";
			setSnackbar({ open: true, message, severity: "error" });
		} finally {
			setLoading(false);
		}
	}, [paginationModel.page, paginationModel.pageSize, searchQuery, filters]);

	useEffect(() => {
		fetchQualities();
	}, [fetchQualities]);

	const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
		setSearchQuery(e.target.value);
		toFirstPage();
	};

	const handleSnackbarClose = () => setSnackbar((prev) => ({ ...prev, open: false }));

	const handleCreate = useCallback(() => {
		setSelectedId(undefined);
		setDialogOpen(true);
	}, []);

	const handleEdit = useCallback((row: QualityRow) => {
		setSelectedId(row.quality_id);
		setDialogOpen(true);
	}, []);

	const handleDialogClose = useCallback(() => {
		setDialogOpen(false);
		setSelectedId(undefined);
	}, []);

	const columns = useMemo<GridColDef<QualityRow>[]>(
		() => [
			{ field: "dept_name", headerName: "Department", flex: 1.5, minWidth: 140 },
			{ field: "quality_code", headerName: "Quality Code", flex: 1, minWidth: 120 },
			{ field: "quality_desc", headerName: "Quality Description", flex: 2, minWidth: 200 },
			{
				field: "quality_rate",
				headerName: "Rate",
				flex: 1,
				minWidth: 110,
				type: "number",
				valueFormatter: (value: number | null) =>
					value != null ? String(parseFloat(value.toFixed(6))) : "",
			},
			{ field: "conv_factor", headerName: "Conv. Factor", flex: 1, minWidth: 120, type: "number" },
			{ field: "status_name", headerName: "Status", flex: 0.8, minWidth: 100 },
			{ field: "active_label", headerName: "Active", flex: 0.6, minWidth: 80 },
		],
		[]
	);

	return (
		<IndexWrapper
			title="Quality Master"
			rows={rows}
			columns={columns}
			rowCount={totalRows}
			paginationModel={paginationModel}
			onPaginationModelChange={setPaginationModel}
			loading={loading}
			showLoadingUntilLoaded
			search={{
				value: searchQuery,
				onChange: handleSearchChange,
				placeholder: "Search by code, description or department",
				debounceDelayMs: 500,
			}}
			createAction={{ label: "Create Quality", onClick: handleCreate }}
			onEdit={handleEdit}
			onView={handleEdit}
			isRowEditable={isOpen}
			onFilterClick={filter.open}
			disableColumnFilter
			fetchAllRows={fetchAllRows}
			toolbarContent={<ListFilterBar filter={filter} hasDates={false} />}
		>
			<ListFilterDialog filter={filter} title="Filter Qualities" fields={filterFields} />
			<CreateQualityPage
				open={dialogOpen}
				onClose={handleDialogClose}
				onSaved={fetchQualities}
				editId={selectedId}
			/>
			<Snackbar
				open={snackbar.open}
				autoHideDuration={4000}
				onClose={handleSnackbarClose}
				anchorOrigin={{ vertical: "top", horizontal: "center" }}
			>
				<Alert severity={snackbar.severity} onClose={handleSnackbarClose} sx={{ width: "100%" }}>
					{snackbar.message}
				</Alert>
			</Snackbar>
		</IndexWrapper>
	);
}
