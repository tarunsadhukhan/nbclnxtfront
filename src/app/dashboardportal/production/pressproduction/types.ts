/**
 * Types for Press Production entries (press_production).
 * Single type file for the page — do not split (avoids circular deps).
 *
 * One document per fortnight + shift, one row per machine + quality.
 * The rate is resolved server-side from the wages quality master
 * (tbl_nbcl_wages_quality_mst); amount is a database generated column
 * (rate * prod qty). Divisible hrs default to wk_hrs * 4 but can be keyed.
 */

/** A row of GET /production/get_press_prod_table (joined for display). */
export interface PressProdRow {
  id?: number;
  press_prod_id: number;
  branch_id: number;
  prod_date: string;
  shift: string;
  machine_id: number;
  machine_name: string | null;
  quality_id: number;
  quality_code: string | null;
  quality_desc: string | null;
  prod_qty: number;
  rate: number;
  amount: number | null;
  wk_hrs: number | null;
  lost_hrs: number | null;
  divisible_hrs: number | null;
  /** amount / (divisible_hrs - lost_hrs), database generated column;
   * null when hours are missing or net hours are zero. */
  rate_per_hrs: number | null;
  remarks: string | null;
  active: number;
  [key: string]: unknown;
}

/** What identifies one document: fortnight end date + shift. */
export interface PressDocKey {
  prod_date: string;
  shift: string;
}

/** Body of GET /production/press_prod_doc — no lines = not entered yet. */
export interface PressDoc {
  lines: {
    press_prod_id: number;
    machine_id: number;
    machine_name: string | null;
    quality_id: number;
    quality_code: string | null;
    quality_desc: string | null;
    wk_hrs: number | null;
    div_hrs: number | null;
    lost_hrs: number | null;
    prod_qty: number;
    rate: number;
  }[];
}

export interface Option {
  label: string;
  value: string;
}

/** Quality option carries the master rate so the screen can preview the amount. */
export interface QualityOption extends Option {
  quality_code: string | null;
  quality_desc: string | null;
  quality_rate: number | null;
}

/** Body of GET /production/press_prod_setup. Period value = its end date. */
export interface PressProdSetup {
  periods: Option[];
  machines: Option[];
  shifts: Option[];
  qualities: QualityOption[];
}

/** One line of the entry grid (numbers kept as typed). A saved line keeps the
 * rate it was saved with. */
export interface PressGridRow {
  machine: Option | null;
  quality: QualityOption | null;
  wk_hrs: string;
  div_hrs: string;
  lost_hrs: string;
  prod_qty: string;
}
