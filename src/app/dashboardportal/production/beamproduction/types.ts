/**
 * Types for Beaming Production entries (beaming_production).
 * Single type file for the page — do not split (avoids circular deps).
 *
 * One document per fortnight + shift + machine, one row per quality.
 * The rate is resolved server-side from the wages quality master
 * (tbl_nbcl_wages_quality_mst, BEAMING dept); amount is a database
 * generated column (rate * prod qty).
 */

/** A row of GET /production/get_beaming_prod_table (joined for display). */
export interface BeamingProdRow {
  id?: number;
  beaming_prod_id: number;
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
  remarks: string | null;
  active: number;
  [key: string]: unknown;
}

/** What identifies one document: fortnight end date + shift + machine. */
export interface BeamingDocKey {
  prod_date: string;
  shift: string;
  machine_id: number;
}

/** Body of GET /production/beaming_prod_doc — no lines = not entered yet. */
export interface BeamingDoc {
  wk_hrs: number;
  lost_hrs: number;
  lines: {
    beaming_prod_id: number;
    quality_id: number;
    quality_code: string | null;
    quality_desc: string | null;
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

/** Body of GET /production/beaming_prod_setup. Period value = its end date. */
export interface BeamingProdSetup {
  periods: Option[];
  machines: Option[];
  shifts: Option[];
  qualities: QualityOption[];
}

/** One line of the entry grid. A saved line keeps the rate it was saved with. */
export interface BeamingGridRow {
  quality: QualityOption | null;
  prod_qty: string;
}
