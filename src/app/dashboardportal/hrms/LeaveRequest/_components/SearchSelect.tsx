"use client";

import React from "react";
import { Autocomplete, TextField, type SxProps, type Theme } from "@mui/material";

/** What the dropdowns built on SearchSelect let their page set. */
export interface SearchSelectFieldProps {
  /** An option is picked, also when it is the one already chosen; called after onChange. */
  onPicked?: () => void;
  helperText?: string;
  placeholder?: string;
  /** Has the focus, with its list open, when the page opens. */
  autoFocus?: boolean;
  disabled?: boolean;
  required?: boolean;
  sx?: SxProps<Theme>;
}

interface SearchSelectProps<T> extends SearchSelectFieldProps {
  label: string;
  options: readonly T[];
  value: T | null;
  onChange: (option: T | null) => void;
  getKey: (option: T) => string | number;
  getLabel: (option: T) => string;
  /** Text searched in; the label when left out. */
  getSearchText?: (option: T) => string;
  noOptionsText: string;
}

/** Dropdown that opens when it gets the focus and is searched by typing. */
export default function SearchSelect<T>({
  label, options, value, onChange, getKey, getLabel, getSearchText = getLabel, noOptionsText,
  onPicked, helperText, placeholder, autoFocus, disabled, required, sx,
}: SearchSelectProps<T>) {
  return (
    <Autocomplete
      size="small"
      options={options}
      value={value}
      onChange={(_e, option) => onChange(option)}
      onClose={(_e, reason) => {
        if (reason === "selectOption") onPicked?.();
      }}
      getOptionLabel={getLabel}
      getOptionKey={getKey}
      isOptionEqualToValue={(a, b) => getKey(a) === getKey(b)}
      filterOptions={(all, { inputValue }) => {
        const typed = inputValue.trim().toLowerCase();
        return all.filter((o) => getSearchText(o).toLowerCase().includes(typed));
      }}
      disabled={disabled}
      openOnFocus
      autoHighlight
      noOptionsText={noOptionsText}
      sx={sx}
      slotProps={{
        listbox: {
          sx: { maxHeight: 260, "& .MuiAutocomplete-option": { fontSize: 13, minHeight: 28, py: 0.25 } },
        },
      }}
      renderInput={(params) => (
        <TextField
          {...params}
          label={label}
          placeholder={placeholder}
          required={required}
          autoFocus={autoFocus}
          helperText={helperText}
        />
      )}
    />
  );
}
