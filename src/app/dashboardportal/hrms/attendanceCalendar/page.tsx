"use client";

import React, { useEffect, useState, useCallback, useMemo } from "react";
import { useRouter } from "next/navigation";
import { GridColDef, GridPaginationModel, GridSortModel } from "@mui/x-data-grid";
import {
  Snackbar, Alert, Chip, TextField, MenuItem, Stack, Button,
  Dialog, DialogTitle, DialogContent, DialogActions, Box, Autocomplete,
} from "@mui/material";
import IndexWrapper from "@/components/ui/IndexWrapper";
import { useSidebarContext } from "@/components/dashboard/sidebarContext";
import {
  fetchAttendanceCreateSetup,
  fetchAttendanceList,
  fetchDesignationsByBranch,
  fetchDesignationsBySubDept,
} from "@/utils/hrmsService";
import { useSelectedCompanyCoId } from "@/hooks/use-selected-company-coid";
import { lastDaysRange } from "@/components/reports/reportDates";
import {
  AttendanceListRow,
  STATUS_COLOR,
  STATUS_LABELS,
  STATUS_FILTER_OPTIONS,
  ATTENDANCE_TYPE_OPTIONS,
  type SpellOption,
  type SubDepartmentOption,
} from "./types/attendanceTypes";

const formatDDMMYYYY = (value: unknown): string => {
  if (!value) return "";
  const str = String(value);
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return str;
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
};

/** A date input emits a value per keystroke of the year — "2026" arrives as
 *  0002, 0020, 0202, 2026. Only query once the year is plausible. */
const usableDate = (value: string) =>
  value && Number(value.slice(0, 4)) >= 1900 ? value : undefined;

/** Every column the Filter popup can filter on. Applied only on Submit. */
type AttendanceFilters = {
  fromDate: string;
  toDate: string;
  ebNo: string;
  workerName: string;
  spell: string;
  attendanceType: string;
  department: string;
  designation: string;
  workingHours: string;
  idleHours: string;
  statusId: string;
};

// Default to the last 7 days — the branch holds years of attendance, so an
// unfiltered list is neither useful nor cheap.
const defaultFilters = (): AttendanceFilters => ({
  fromDate: lastDaysRange(7).from,
  toDate: lastDaysRange(7).to,
  ebNo: "",
  workerName: "",
  spell: "",
  attendanceType: "",
  department: "",
  designation: "",
  workingHours: "",
  idleHours: "",
  statusId: "",
});

const FIRST_PAGE = (pageSize: number): GridPaginationModel => ({ page: 0, pageSize });

/** Filters, search, sort, page and branch survive a trip to the entry form
 *  and back (Save / Cancel / Approve). Kept in memory only, so a browser
 *  refresh (F5) brings the defaults back. */
type ListState = {
  filters: AttendanceFilters;
  searchQuery: string;
  branchId: string;
  sortModel: GridSortModel;
  paginationModel: GridPaginationModel;
};

let savedListState: ListState | null = null;
const readListState = (): Partial<ListState> | null => savedListState;

/** The setup endpoint labels a sub-department "SUB (DEPARTMENT)"; the list
 *  (and its filter) use the plain sub-department name. */
const subDeptName = (label: string) => label.replace(/\s*\([^()]*\)\s*$/, "").trim();

/** Unique, sorted names for a master-data dropdown. */
const uniqueNames = (names: (string | null | undefined)[]) =>
  Array.from(new Set(names.map((n) => (n ?? "").trim()).filter(Boolean))).sort((a, b) =>
    a.localeCompare(b),
  );

/** Dropdown list items in the Filter popup use the field label size
 *  (theme MuiInputLabel / MuiOutlinedInput: 12.5); MUI lists default to 16. */
const LABEL_FONT = 12.5;
const dropdownItemSx = { fontSize: LABEL_FONT, minHeight: 30 };

/** Searchable dropdown of master names: type to narrow the list, pick one. */
function MasterFilterSelect({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  // Keep a saved value selectable even before its master list has loaded.
  const opts = value && !options.includes(value) ? [value, ...options] : options;
  return (
    <Autocomplete
      size="small"
      options={opts}
      value={value || null}
      onChange={(_, v) => onChange(v ?? "")}
      noOptionsText="No match"
      slotProps={{ listbox: { sx: { "& .MuiAutocomplete-option": dropdownItemSx } } }}
      renderInput={(params) => (
        <TextField {...params} label={label} placeholder="All" />
      )}
    />
  );
}

export default function AttendanceCalendarPage() {
  const router = useRouter();
  const { selectedCompany, selectedBranches } = useSidebarContext();
  const { coId } = useSelectedCompanyCoId();

  const branchOptions = useMemo(
    () =>
      (selectedCompany?.branches ?? []).filter((b) =>
        selectedBranches.includes(b.branch_id),
      ),
    [selectedCompany, selectedBranches],
  );

  const [rows, setRows] = useState<AttendanceListRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalRows, setTotalRows] = useState(0);
  const [paginationModel, setPaginationModel] = useState<GridPaginationModel>({
    page: 0,
    pageSize: 20,
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [branchId, setBranchId] = useState<string>("");
  // Filters in force (sent to the server) and the popup's working copy.
  const [filters, setFilters] = useState<AttendanceFilters>(defaultFilters);
  const [draft, setDraft] = useState<AttendanceFilters>(defaultFilters);
  const [filterOpen, setFilterOpen] = useState(false);
  const [sortModel, setSortModel] = useState<GridSortModel>([]);
  const [snackbar, setSnackbar] = useState<{
    open: boolean;
    message: string;
    severity: "success" | "error";
  }>({ open: false, message: "", severity: "success" });
  // Saved list state is restored after mount; nothing is fetched until then,
  // so the defaults never flash.
  const [restored, setRestored] = useState(false);
  // Master data for the Filter popup dropdowns.
  const [spellOptions, setSpellOptions] = useState<SpellOption[]>([]);
  const [subDeptOptions, setSubDeptOptions] = useState<SubDepartmentOption[]>([]);
  const [designationNames, setDesignationNames] = useState<string[]>([]);

  useEffect(() => {
    const saved = readListState();
    if (saved) {
      if (saved.filters) {
        const merged = { ...defaultFilters(), ...saved.filters };
        setFilters(merged);
        setDraft(merged);
      }
      if (typeof saved.searchQuery === "string") setSearchQuery(saved.searchQuery);
      if (typeof saved.branchId === "string") setBranchId(saved.branchId);
      if (Array.isArray(saved.sortModel)) setSortModel(saved.sortModel);
      if (saved.paginationModel) setPaginationModel(saved.paginationModel);
    }
    setRestored(true);
  }, []);

  useEffect(() => {
    if (!restored) return;
    savedListState = { filters, searchQuery, branchId, sortModel, paginationModel };
  }, [restored, filters, searchQuery, branchId, sortModel, paginationModel]);

  // Default the branch filter to the first sidebar-selected branch, and drop a
  // saved branch that is no longer selected in the sidebar.
  useEffect(() => {
    if (!restored || selectedBranches.length === 0) return;
    if (!branchId || !selectedBranches.includes(Number(branchId))) {
      setBranchId(String(selectedBranches[0]));
    }
  }, [restored, branchId, selectedBranches]);

  // Spells and departments for the selected branch.
  useEffect(() => {
    if (!branchId) return;
    let cancelled = false;
    (async () => {
      const { data, error } = await fetchAttendanceCreateSetup(Number(branchId));
      if (cancelled || error || !data?.data) return;
      const setup = data.data as {
        spells?: SpellOption[];
        sub_departments?: SubDepartmentOption[];
      };
      setSpellOptions(setup.spells ?? []);
      setSubDeptOptions(setup.sub_departments ?? []);
    })();
    return () => {
      cancelled = true;
    };
  }, [branchId]);

  // Designations: those of the chosen department, else all of the branch.
  const draftSubDeptId = useMemo(
    () =>
      subDeptOptions.find(
        (d) => subDeptName(d.sub_dept_desc).toLowerCase() === draft.department.trim().toLowerCase(),
      )?.sub_dept_id,
    [subDeptOptions, draft.department],
  );
  useEffect(() => {
    if (!filterOpen || !coId || !branchId) return;
    let cancelled = false;
    (async () => {
      const { data, error } = draftSubDeptId
        ? await fetchDesignationsBySubDept(coId, String(draftSubDeptId))
        : await fetchDesignationsByBranch(coId, branchId);
      if (cancelled) return;
      if (error || !data?.data) {
        setDesignationNames([]);
        return;
      }
      setDesignationNames(uniqueNames((data.data as { label: string }[]).map((o) => o.label)));
    })();
    return () => {
      cancelled = true;
    };
  }, [filterOpen, coId, branchId, draftSubDeptId]);

  const spellNames = useMemo(() => uniqueNames(spellOptions.map((s) => s.spell_name)), [spellOptions]);
  const deptNames = useMemo(
    () => uniqueNames(subDeptOptions.map((d) => subDeptName(d.sub_dept_desc))),
    [subDeptOptions],
  );

  const fetchData = useCallback(async () => {
    if (!restored || !branchId) return;
    setLoading(true);
    try {
      const { data, error } = await fetchAttendanceList(branchId, {
        page: paginationModel.page + 1,
        page_size: paginationModel.pageSize,
        search: searchQuery || undefined,
        from_date: usableDate(filters.fromDate),
        to_date: usableDate(filters.toDate),
        eb_no: filters.ebNo.trim() || undefined,
        worker_name: filters.workerName.trim() || undefined,
        spell: filters.spell.trim() || undefined,
        attendance_type: filters.attendanceType || undefined,
        worked_department: filters.department.trim() || undefined,
        worked_designation: filters.designation.trim() || undefined,
        working_hours: filters.workingHours.trim() || undefined,
        idle_hours: filters.idleHours.trim() || undefined,
        status_id: filters.statusId || undefined,
        sort_by: sortModel[0]?.field,
        sort_dir: sortModel[0]?.sort ?? undefined,
      });
      if (error || !data) {
        throw new Error(error || "Failed to fetch attendance records");
      }
      const mapped = ((data.data ?? []) as Record<string, unknown>[]).map(
        (r) => ({
          ...r,
          id: (r.id ?? r.daily_atten_id) as number,
        }),
      ) as AttendanceListRow[];
      setRows(mapped);
      setTotalRows((data.total as number) ?? mapped.length);
    } catch (err: unknown) {
      setSnackbar({
        open: true,
        message: err instanceof Error ? err.message : "Error",
        severity: "error",
      });
    } finally {
      setLoading(false);
    }
  }, [
    restored,
    branchId,
    paginationModel.page,
    paginationModel.pageSize,
    searchQuery,
    filters,
    sortModel,
  ]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const columns = useMemo<GridColDef<AttendanceListRow>[]>(
    () => [
      { field: "eb_no", headerName: "EB No", flex: 0.7 },
      { field: "worker_name", headerName: "Worker Name", flex: 1.2 },
      {
        field: "attendance_date",
        headerName: "Date",
        flex: 0.8,
        renderCell: (params) => formatDDMMYYYY(params.value),
      },
      { field: "spell", headerName: "Spell", flex: 0.7 },
      {
        field: "attendance_type",
        headerName: "Attendance Type",
        flex: 0.8,
        valueFormatter: (value) =>
          ATTENDANCE_TYPE_OPTIONS.find((t) => t.value === value)?.label ?? (value as string) ?? "",
      },
      { field: "worked_department", headerName: "Department", flex: 1 },
      { field: "worked_designation", headerName: "Designation", flex: 1 },
      {
        field: "working_hours",
        headerName: "Work Hrs",
        flex: 0.6,
        type: "number",
        headerAlign: "left",
        align: "left",
      },
      {
        field: "idle_hours",
        headerName: "Gate Pass Hrs",
        flex: 0.6,
        type: "number",
        headerAlign: "left",
        align: "left",
      },
      {
        field: "status_id",
        headerName: "Status",
        flex: 0.8,
        renderCell: (params) => {
          const id = Number(params.value);
          return (
            <Chip
              label={STATUS_LABELS[id] ?? String(params.value ?? "")}
              color={STATUS_COLOR[id] ?? "default"}
              size="small"
              variant="outlined"
            />
          );
        },
      },
    ],
    [],
  );

  const handleView = useCallback(
    (row: AttendanceListRow) =>
      router.push(
        `/dashboardportal/hrms/attendanceCalendar/createAttendance?mode=view&id=${row.id}`,
      ),
    [router],
  );

  const handleEdit = useCallback(
    (row: AttendanceListRow) =>
      router.push(
        `/dashboardportal/hrms/attendanceCalendar/createAttendance?mode=edit&id=${row.id}`,
      ),
    [router],
  );

  const handleCreate = useCallback(
    () =>
      router.push(
        "/dashboardportal/hrms/attendanceCalendar/createAttendance?mode=create",
      ),
    [router],
  );

  // Sorting, searching or filtering always starts again from page 1.
  const handleSortModelChange = useCallback((model: GridSortModel) => {
    setSortModel(model);
    setPaginationModel((m) => FIRST_PAGE(m.pageSize));
  }, []);

  const openFilterPopup = useCallback(() => {
    setDraft(filters);
    setFilterOpen(true);
  }, [filters]);

  const draftDateError =
    draft.fromDate && draft.toDate && draft.fromDate > draft.toDate
      ? "From Date is after To Date"
      : "";
  const hoursError = (v: string) =>
    v.trim() && Number.isNaN(Number(v)) ? "Enter a number" : "";

  const submitFilters = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (draftDateError || hoursError(draft.workingHours) || hoursError(draft.idleHours)) return;
    setFilters(draft);
    setPaginationModel((m) => FIRST_PAGE(m.pageSize));
    setFilterOpen(false);
  };

  const clearFilters = () => {
    const reset = defaultFilters();
    setDraft(reset);
    setFilters(reset);
    setPaginationModel((m) => FIRST_PAGE(m.pageSize));
    setFilterOpen(false);
  };

  // Filters set beyond the default date range, shown beside the Filter button.
  const activeFilterCount = useMemo(() => {
    const base = defaultFilters();
    return (Object.keys(filters) as (keyof AttendanceFilters)[]).filter(
      (k) => k !== "fromDate" && k !== "toDate" && filters[k] !== base[k],
    ).length;
  }, [filters]);

  const setDraftField =
    (key: keyof AttendanceFilters) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setDraft((d) => ({ ...d, [key]: e.target.value }));
  const setDraftValue = (key: keyof AttendanceFilters) => (value: string) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const isRowEditable = useCallback(
    (row: AttendanceListRow) => row.status_id !== 3 && row.status_id !== 4,
    [],
  );

  return (
    <>
      <IndexWrapper<AttendanceListRow>
        title="Attendance Calendar"
        subtitle="Mark, review, and approve daily worker attendance"
        rows={rows}
        columns={columns}
        rowCount={totalRows}
        paginationModel={paginationModel}
        onPaginationModelChange={setPaginationModel}
        loading={loading}
        sortingMode="server"
        sortModel={sortModel}
        onSortModelChange={handleSortModelChange}
        onFilterClick={openFilterPopup}
        disableColumnFilter
        search={{
          value: searchQuery,
          onChange: (e) => {
            setSearchQuery(e.target.value);
            setPaginationModel((m) => FIRST_PAGE(m.pageSize));
          },
          placeholder: "Search by worker name...",
        }}
        createAction={{ label: "Mark Attendance", onClick: handleCreate }}
        onView={handleView}
        onEdit={handleEdit}
        isRowEditable={isRowEditable}
        toolbarContent={
          <Stack direction="row" spacing={1.5} alignItems="center">
            {branchOptions.length > 1 ? (
              <TextField
                select
                size="small"
                label="Branch"
                value={branchId}
                onChange={(e) => {
                  setBranchId(e.target.value);
                  setPaginationModel((m) => FIRST_PAGE(m.pageSize));
                }}
                sx={{ minWidth: 160 }}
              >
                {branchOptions.map((b) => (
                  <MenuItem key={b.branch_id} value={String(b.branch_id)}>
                    {b.branch_name}
                  </MenuItem>
                ))}
              </TextField>
            ) : null}
            <Button size="small" variant="outlined" onClick={openFilterPopup}>
              Filter
            </Button>
            <Box component="span" sx={{ fontSize: 13, whiteSpace: "nowrap" }}>
              {formatDDMMYYYY(filters.fromDate) || "…"} to {formatDDMMYYYY(filters.toDate) || "…"}
              {activeFilterCount > 0 ? ` · ${activeFilterCount} more filter${activeFilterCount > 1 ? "s" : ""}` : ""}
            </Box>
            {activeFilterCount > 0 ? (
              <Button size="small" onClick={clearFilters}>
                Clear Filters
              </Button>
            ) : null}
          </Stack>
        }
      />

      <Dialog open={filterOpen} onClose={() => setFilterOpen(false)} maxWidth="sm" fullWidth>
        <Box component="form" onSubmit={submitFilters}>
          <DialogTitle>Filter Attendance</DialogTitle>
          <DialogContent>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                gap: 2,
                pt: 1,
              }}
            >
              <TextField
                size="small"
                label="From Date"
                type="date"
                value={draft.fromDate}
                onChange={setDraftField("fromDate")}
                error={Boolean(draftDateError)}
                helperText={draftDateError}
                InputLabelProps={{ shrink: true }}
              />
              <TextField
                size="small"
                label="To Date"
                type="date"
                value={draft.toDate}
                onChange={setDraftField("toDate")}
                error={Boolean(draftDateError)}
                InputLabelProps={{ shrink: true }}
              />
              <TextField size="small" label="EB No" value={draft.ebNo} onChange={setDraftField("ebNo")} />
              <TextField size="small" label="Worker Name" value={draft.workerName} onChange={setDraftField("workerName")} />
              <MasterFilterSelect
                label="Spell"
                value={draft.spell}
                options={spellNames}
                onChange={setDraftValue("spell")}
              />
              <TextField
                select
                size="small"
                label="Attendance Type"
                value={draft.attendanceType}
                onChange={setDraftField("attendanceType")}
              >
                <MenuItem value="" sx={dropdownItemSx}>All</MenuItem>
                {ATTENDANCE_TYPE_OPTIONS.map((t) => (
                  <MenuItem key={t.value} value={t.value} sx={dropdownItemSx}>
                    {t.label}
                  </MenuItem>
                ))}
              </TextField>
              <MasterFilterSelect
                label="Department"
                value={draft.department}
                options={deptNames}
                onChange={(v) =>
                  // A new department makes the chosen designation stale.
                  setDraft((d) => ({
                    ...d,
                    department: v,
                    designation: v === d.department ? d.designation : "",
                  }))
                }
              />
              <MasterFilterSelect
                label="Designation"
                value={draft.designation}
                options={designationNames}
                onChange={setDraftValue("designation")}
              />
              <TextField
                size="small"
                label="Work Hrs"
                value={draft.workingHours}
                onChange={setDraftField("workingHours")}
                error={Boolean(hoursError(draft.workingHours))}
                helperText={hoursError(draft.workingHours)}
                inputMode="decimal"
              />
              <TextField
                size="small"
                label="Gate Pass Hrs"
                value={draft.idleHours}
                onChange={setDraftField("idleHours")}
                error={Boolean(hoursError(draft.idleHours))}
                helperText={hoursError(draft.idleHours)}
                inputMode="decimal"
              />
              <TextField
                select
                size="small"
                label="Status"
                value={draft.statusId}
                onChange={setDraftField("statusId")}
              >
                <MenuItem value="" sx={dropdownItemSx}>All</MenuItem>
                {STATUS_FILTER_OPTIONS.map((st) => (
                  <MenuItem key={st.id} value={String(st.id)} sx={dropdownItemSx}>
                    {st.label}
                  </MenuItem>
                ))}
              </TextField>
            </Box>
          </DialogContent>
          <DialogActions>
            <Button onClick={clearFilters}>Clear</Button>
            <Button onClick={() => setFilterOpen(false)}>Cancel</Button>
            <Button type="submit" variant="contained">
              Submit
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={() => setSnackbar((s) => ({ ...s, open: false }))}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
      >
        <Alert severity={snackbar.severity} variant="filled">
          {snackbar.message}
        </Alert>
      </Snackbar>
    </>
  );
}
