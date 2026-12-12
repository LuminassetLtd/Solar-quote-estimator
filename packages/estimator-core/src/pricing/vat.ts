import type { VatConfig } from "../config.js";
import { EstimatorError } from "../errors.js";
import { civilDateIso, formatUkDate, isIsoDate } from "../money.js";

export function vatRateForDate(asOf: string, vat: VatConfig): number {
  if (!isIsoDate(asOf)) {
    throw new EstimatorError("VAT_DATE", "VAT date must be YYYY-MM-DD.");
  }
  if (!isIsoDate(vat.zeroRatedThrough)) {
    throw new EstimatorError("VAT_DATE", "VAT zero-rate end date must be YYYY-MM-DD.");
  }
  return asOf <= vat.zeroRatedThrough ? vat.rateThroughZeroPeriod : vat.rateAfter;
}

export function vatRateForInstant(date: Date, vat: VatConfig, timeZone = "Europe/London"): number {
  return vatRateForDate(civilDateIso(date, timeZone), vat);
}

export function vatLabel(rate: number, vat: VatConfig): string {
  const end = formatUkDate(vat.zeroRatedThrough);
  const percent = (value: number) => `${Math.round(value * 1000) / 10}%`.replace(".0%", "%");
  if (rate === vat.rateThroughZeroPeriod && rate === 0) {
    return `VAT is 0% on this estimate (0% applies through ${end}).`;
  }
  if (rate === vat.rateThroughZeroPeriod) {
    return `VAT is ${percent(rate)} on this estimate (this rate applies through ${end}).`;
  }
  return `VAT is ${percent(rate)} on this estimate (the lower rate ends after ${end}).`;
}
