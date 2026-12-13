/**
 * Computed fields of the legacy "Prod - Beaming" screen (FrmProdBeaming), checked
 * against the documents it saved. Display only: wages step 27g does its own calculation.
 */

/** Round half up, as the legacy screen does (toPrecision undoes float noise first). */
function roundTo(n: number, digits: number): number {
  const scale = 10 ** digits;
  return Math.round(Number((n * scale).toPrecision(12))) / scale;
}

export const fixed = (n: number, digits: number) => roundTo(n, digits).toFixed(digits);

/** Legacy rounds each line to 3 decimals before adding up. */
export const lineValue = (qty: number, rate: number) => roundTo(qty * rate, 3);

export interface BeamingTotals {
  divHrs: number;
  effHrs: number;
  prod: number;
  prodValue: number;
  /** Null while the effective hours are not above zero. */
  derived: {
    lostValue: number;
    totalValue: number;
    kav: number;
    rate1: number;
    rate2: number;
    rate3: number;
  } | null;
}

export function beamingTotals(
  machHrs: number,
  lostHrs: number,
  lines: { qty: number; rate: number }[],
): BeamingTotals {
  const prod = lines.reduce((sum, l) => sum + l.qty, 0);
  const prodValue = lines.reduce((sum, l) => sum + lineValue(l.qty, l.rate), 0);
  const divHrs = machHrs * 3;
  const effHrs = machHrs - lostHrs;
  if (!(machHrs > 0 && effHrs > 0)) return { divHrs, effHrs, prod, prodValue, derived: null };

  // Lost hours are paid at the value earned per effective hour.
  const lostValue = (prodValue / effHrs) * lostHrs;
  const totalValue = prodValue + lostValue;
  const kav = totalValue * 0.05;
  return {
    divHrs,
    effHrs,
    prod,
    prodValue,
    derived: {
      lostValue,
      totalValue,
      kav,
      rate1: (totalValue - kav) / divHrs,
      rate2: kav / 32,
      rate3: kav / 48,
    },
  };
}
