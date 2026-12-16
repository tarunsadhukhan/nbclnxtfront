/** Small MUI table drawn as a grid: a line around every cell, shaded header. */
export const gridTableSx = {
  maxWidth: 480,
  borderCollapse: "collapse",
  "& .MuiTableCell-root": { border: "1px solid", borderColor: "grey.400" },
  "& .MuiTableHead-root .MuiTableCell-root": {
    backgroundColor: "grey.200",
    fontWeight: 600,
  },
} as const;
