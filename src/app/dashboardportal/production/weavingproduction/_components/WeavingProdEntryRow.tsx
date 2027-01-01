"use client";

import React from "react";
import {
  Autocomplete,
  Chip,
  IconButton,
  TableCell,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import { Save as SaveIcon, Trash2 as DeleteIcon } from "lucide-react";
import type { EmployeeOption, MachineOption, QualityOption, WeavingProdGridRow } from "../types";

/** Payable share of the value — the sheet's PAYBLE AMT is a flat 80%. */
const PAYABLE_PCT = 0.8;

// Shared spreadsheet-cell styling — full grid lines (theme divider token) and
// tight padding, applied to every TableCell instead of repeating it per cell.
export const cellSx = { border: "1px solid", borderColor: "divider", py: 0.5, px: 1 } as const;

/** Saved and untouched since — shown as "Saved", skipped by Save All. */
export function isRowSavedClean(row: WeavingProdGridRow): boolean {
  return row.saved_id != null && !row.dirty;
}

interface Props {
  row: WeavingProdGridRow;
  index: number;
  employees: EmployeeOption[];
  machines: MachineOption[];
  qualities: QualityOption[];
  employeeById: Map<number, EmployeeOption>;
  machineById: Map<number, MachineOption>;
  qualityById: Map<number, QualityOption>;
  /** Shift the row will be saved under; null hides the Shift column. */
  shownShift: string | null;
  canSave: boolean;
  canRemove: boolean;
  onField: <K extends keyof WeavingProdGridRow>(
    index: number,
    key: K,
    value: WeavingProdGridRow[K],
  ) => void;
  onSave: (row: WeavingProdGridRow, index: number) => Promise<void>;
  onRemove: (index: number) => void;
}

/**
 * One line of the weaving entry grid. Memoised: an upload fills a couple of
 * hundred rows, and typing in one must not re-render all the others.
 */
const WeavingProdEntryRow = React.memo(function WeavingProdEntryRow({
  row: r,
  index: i,
  employees,
  machines,
  qualities,
  employeeById,
  machineById,
  qualityById,
  shownShift,
  canSave,
  canRemove,
  onField,
  onSave,
  onRemove,
}: Props) {
  const quality = r.quality_id === "" ? undefined : qualityById.get(r.quality_id);
  const rate = quality?.quality_rate ?? null;
  const prod = Number(r.prod);
  const amount =
    rate != null && r.prod.trim() !== "" && Number.isFinite(prod) && prod > 0
      ? Math.round(rate * prod * 100) / 100
      : null;
  const payable = amount != null ? Math.round(amount * PAYABLE_PCT * 100) / 100 : null;

  /** Reusable loom cell — MC-1 and MC-2 differ only by field key. */
  const renderMachineCell = (
    i: number,
    key: "machine_id" | "machine_id2",
    row: WeavingProdGridRow,
  ) => (
    <TableCell sx={cellSx}>
      <Autocomplete
        autoHighlight
        options={machines}
        getOptionLabel={(opt) => opt.label}
        value={row[key] === "" ? null : machineById.get(row[key] as number) ?? null}
        onChange={(_, newVal) =>
          onField(i, key, newVal ? Number(newVal.value) : "")
        }
        isOptionEqualToValue={(opt, val) => opt.value === val.value}
        size="small"
        renderInput={(params) => (
          <TextField
            {...params}
            variant="standard"
            placeholder={key === "machine_id" ? "MC-1" : "MC-2"}
            InputProps={{ ...params.InputProps, disableUnderline: true }}
          />
        )}
      />
    </TableCell>
  );

  return (
    <TableRow>
      <TableCell sx={cellSx}>{i + 1}</TableCell>
      {shownShift !== null && <TableCell sx={cellSx}>{shownShift || "—"}</TableCell>}
      <TableCell sx={cellSx}>
        <Autocomplete
          autoHighlight
          options={employees}
          getOptionLabel={(opt) => opt.label}
          value={r.eb_id === "" ? null : employeeById.get(r.eb_id) ?? null}
          onChange={(_, newVal) =>
            onField(i, "eb_id", newVal ? Number(newVal.value) : "")
          }
          isOptionEqualToValue={(opt, val) => opt.value === val.value}
          size="small"
          renderInput={(params) => (
            <TextField
              {...params}
              variant="standard"
              placeholder="EB No."
              InputProps={{ ...params.InputProps, disableUnderline: true }}
            />
          )}
        />
      </TableCell>
      {renderMachineCell(i, "machine_id", r)}
      {renderMachineCell(i, "machine_id2", r)}
      <TableCell sx={cellSx}>
        <TextField
          size="small"
          variant="standard"
          value={r.line_no}
          onChange={(e) => onField(i, "line_no", e.target.value)}
          InputProps={{ disableUnderline: true }}
          inputProps={{ "aria-label": `Row ${i + 1} line no` }}
          sx={{ width: 55 }}
        />
      </TableCell>
      <TableCell sx={cellSx}>
        <Autocomplete
          autoHighlight
          options={qualities}
          getOptionLabel={(opt) => opt.label}
          value={quality ?? null}
          onChange={(_, newVal) =>
            onField(i, "quality_id", newVal ? Number(newVal.value) : "")
          }
          isOptionEqualToValue={(opt, val) => opt.value === val.value}
          size="small"
          renderInput={(params) => (
            <TextField
              {...params}
              variant="standard"
              placeholder="Q-Code"
              InputProps={{ ...params.InputProps, disableUnderline: true }}
            />
          )}
        />
      </TableCell>
      <TableCell sx={cellSx}>
        <Typography variant="body2" color="text.secondary" sx={{ fontSize: "0.875rem" }}>
          {quality?.quality_type ?? "—"}
        </Typography>
      </TableCell>
      <TableCell align="right" sx={cellSx}>
        <TextField
          type="number"
          size="small"
          variant="standard"
          value={r.wk_hrs}
          onChange={(e) => onField(i, "wk_hrs", e.target.value)}
          InputProps={{ disableUnderline: true }}
          inputProps={{
            step: "any",
            min: 0,
            "aria-label": `Row ${i + 1} wk hrs`,
            style: { textAlign: "right" },
          }}
          sx={{ width: 65 }}
        />
      </TableCell>
      <TableCell align="right" sx={cellSx}>
        <TextField
          type="number"
          size="small"
          variant="standard"
          value={r.prod}
          onChange={(e) => onField(i, "prod", e.target.value)}
          InputProps={{ disableUnderline: true }}
          inputProps={{
            step: "any",
            min: 0,
            "aria-label": `Row ${i + 1} prod`,
            style: { textAlign: "right" },
          }}
          sx={{ width: 80 }}
        />
      </TableCell>
      <TableCell align="right" sx={cellSx}>
        <Typography variant="body2" color="text.secondary" sx={{ fontSize: "0.875rem" }}>
          {rate != null ? rate.toFixed(6) : "—"}
        </Typography>
      </TableCell>
      <TableCell align="right" sx={cellSx}>
        <Typography variant="body2" color="text.secondary" sx={{ fontSize: "0.875rem" }}>
          {amount != null ? amount.toFixed(2) : "—"}
        </Typography>
      </TableCell>
      <TableCell align="right" sx={cellSx}>
        <Typography variant="body2" color="text.secondary" sx={{ fontSize: "0.875rem" }}>
          {payable != null ? payable.toFixed(2) : "—"}
        </Typography>
      </TableCell>
      <TableCell align="center" sx={{ ...cellSx, whiteSpace: "nowrap" }}>
        {isRowSavedClean(r) ? (
          <Chip size="small" color="success" label="Saved" />
        ) : (
          <Tooltip title={`Save row ${i + 1}`}>
            <span>
              <IconButton
                size="small"
                color="primary"
                disabled={!canSave}
                onClick={() => void onSave(r, i)}
                aria-label={`Save row ${i + 1}`}
              >
                <SaveIcon size={16} />
              </IconButton>
            </span>
          </Tooltip>
        )}
        <Tooltip
          title={
            r.saved_id != null
              ? "Already saved — cannot remove here"
              : "Remove row"
          }
        >
          <span>
            <IconButton
              size="small"
              color="error"
              disabled={!canRemove}
              onClick={() => onRemove(i)}
              aria-label={`Remove row ${i + 1}`}
            >
              <DeleteIcon size={16} />
            </IconButton>
          </span>
        </Tooltip>
      </TableCell>
    </TableRow>
  );
});

export default WeavingProdEntryRow;
