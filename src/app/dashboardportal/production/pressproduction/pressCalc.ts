/**
 * Computed columns of the legacy "Prod - Press" screen (FrmProdPress), checked against
 * all 233 lines it saved. Display only: wages step 27h does its own calculation.
 */
import { lineValue } from "../beamproduction/beamingCalc";

/** Value of one machine hour shared out to the pressmen through Rate2-4. */
const HOUR_VALUE = 0.03645;

export interface PressRates {
  amount: number;
  rate1: number;
  rate2: number;
  rate3: number;
  rate4: number;
}

/** Null until the hours and production of the line are complete. */
export function pressRates(hrs: number, divHrs: number, lostHrs: number, qty: number, rate: number): PressRates | null {
  if (!(hrs > 0 && qty > 0 && divHrs > lostHrs)) return null;
  const amount = lineValue(qty, rate);
  const shared = HOUR_VALUE * hrs;
  return {
    amount,
    rate1: (amount - shared) / (divHrs - lostHrs),
    rate2: shared / 192,
    rate3: shared / 336,
    rate4: shared / 576,
  };
}
