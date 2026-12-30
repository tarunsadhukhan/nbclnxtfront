"use client";

import React, { useCallback, useMemo, useState } from "react";
import {
  Autocomplete, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField,
} from "@mui/material";
import { z } from "zod";

export interface ListFilterOption {
  label: string;
  value: string;
}

/** One input of the Filter popup; `key` is also the name of the request parameter. */
export type ListFilterField =
  | { key: string; label: string; type: "date" | "text" | "number" }
  | { key: string; label: string; type: "select"; options: readonly ListFilterOption[] };

export type ListFilterValues = Record<string, string>;

/** Keys of the date range, shown beside the Filter button. */
const FROM = "from_date";
const TO = "to_date";
const NO_VALUES: ListFilterValues = Object.freeze({});

/** Checks the popup's values: full dates in the right order, and numbers in the number fields. */
export const buildFilterSchema = (fields: readonly ListFilterField[]) =>
  z.record(z.string(), z.string()).superRefine((values, ctx) => {
    const fail = (key: string, message: string) => ctx.addIssue({ code: "custom", path: [key], message });
    for (const f of fields) {
      const value = values[f.key]?.trim();
      if (!value) continue;
      if (f.type === "number" && Number.isNaN(Number(value))) fail(f.key, "Enter a number");
      if (f.type === "date" && Number(value.slice(0, 4)) < 1900) fail(f.key, "Enter the full year");
    }
    if (values[FROM] && values[TO] && values[FROM] > values[TO]) fail(FROM, "From Date is after To Date");
  });

const withoutBlanks = (values: ListFilterValues): ListFilterValues =>
  Object.fromEntries(
    Object.entries(values).map(([k, v]) => [k, v.trim()] as const).filter(([, v]) => v),
  );

/** Filters of the lists that open another page, until the browser is refreshed. */
const kept = new Map<string, ListFilterValues>();

/**
 * State of a list's Filter popup.
 * @param onChange called when other filters come into force (go back to page 1 here)
 * @param keepAs   name under which the filters survive leaving the page and coming back
 */
export function useListFilter(onChange: () => void, keepAs?: string) {
  const [values, setValues] = useState<ListFilterValues>(() => (keepAs && kept.get(keepAs)) || NO_VALUES);
  const [isOpen, setIsOpen] = useState(false);

  const apply = useCallback(
    (next: ListFilterValues) => {
      const clean = withoutBlanks(next);
      if (keepAs) kept.set(keepAs, clean);
      setValues(clean);
      setIsOpen(false);
      onChange();
    },
    [keepAs, onChange],
  );
  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);

  return useMemo(() => ({ values, isOpen, open, close, apply }), [values, isOpen, open, close, apply]);
}

export type ListFilterState = ReturnType<typeof useListFilter>;

const ddmmyyyy = (iso: string | undefined) => (iso ? iso.split("-").reverse().join("-") : "…");

/** Filter button with the dates and the number of other filters in force, for the list's toolbar. */
export function ListFilterBar({ filter, hasDates = true }: { filter: ListFilterState; hasDates?: boolean }) {
  const { values, open, apply } = filter;
  const from = values[FROM];
  const to = values[TO];
  const others = Object.keys(values).filter((k) => k !== FROM && k !== TO).length;
  const parts = [
    ...(hasDates ? [from || to ? `${ddmmyyyy(from)} to ${ddmmyyyy(to)}` : "All dates"] : []),
    ...(others ? [`${others} ${hasDates ? "more " : ""}filter${others > 1 ? "s" : ""}`] : []),
  ];
  return (
    <Stack direction="row" spacing={1.5} alignItems="center">
      <Button size="small" variant="outlined" onClick={open}>
        Filter
      </Button>
      <Box component="span" sx={{ fontSize: 13, whiteSpace: "nowrap" }}>
        {parts.join(" · ")}
      </Box>
      {Object.keys(values).length > 0 ? (
        <Button size="small" onClick={() => apply({})}>
          Clear Filters
        </Button>
      ) : null}
    </Stack>
  );
}

interface ListFilterDialogProps {
  filter: ListFilterState;
  title: string;
  fields: readonly ListFilterField[];
}

/** The Filter popup. Nothing is applied until Submit. */
export function ListFilterDialog({ filter, title, fields }: ListFilterDialogProps) {
  return (
    <Dialog open={filter.isOpen} onClose={filter.close} maxWidth="sm" fullWidth>
      <ListFilterForm filter={filter} title={title} fields={fields} />
    </Dialog>
  );
}

// Mounted each time the popup opens, so it always starts from the filters in force.
function ListFilterForm({ filter, title, fields }: ListFilterDialogProps) {
  const [draft, setDraft] = useState<ListFilterValues>(filter.values);
  const errors = useMemo(() => {
    const result = buildFilterSchema(fields).safeParse(draft);
    return new Map(result.success ? [] : result.error.issues.map((i) => [String(i.path[0]), i.message]));
  }, [fields, draft]);
  const set = (key: string, value: string) => setDraft((d) => ({ ...d, [key]: value }));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (errors.size === 0) filter.apply(draft);
  };

  return (
    <Box component="form" onSubmit={submit} noValidate>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2, pt: 1 }}>
          {fields.map((f) => {
            const value = draft[f.key] ?? "";
            if (f.type === "select") {
              return (
                <Autocomplete
                  key={f.key}
                  size="small"
                  options={f.options}
                  // A chosen value stays shown while its list is still loading.
                  value={value ? f.options.find((o) => o.value === value) ?? { value, label: value } : null}
                  onChange={(_, option) => set(f.key, option?.value ?? "")}
                  getOptionKey={(o) => o.value}
                  isOptionEqualToValue={(a, b) => a.value === b.value}
                  noOptionsText="No match"
                  slotProps={{
                    listbox: { sx: { "& .MuiAutocomplete-option": { fontSize: 12.5, minHeight: 30 } } },
                  }}
                  renderInput={(params) => <TextField {...params} label={f.label} placeholder="All" />}
                />
              );
            }
            return (
              <TextField
                key={f.key}
                size="small"
                label={f.label}
                type={f.type === "date" ? "date" : "text"}
                inputMode={f.type === "number" ? "decimal" : undefined}
                value={value}
                onChange={(e) => set(f.key, e.target.value)}
                error={errors.has(f.key)}
                helperText={errors.get(f.key)}
                slotProps={f.type === "date" ? { inputLabel: { shrink: true } } : undefined}
              />
            );
          })}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => filter.apply({})}>Clear</Button>
        <Button onClick={filter.close}>Cancel</Button>
        <Button type="submit" variant="contained">
          Submit
        </Button>
      </DialogActions>
    </Box>
  );
}
