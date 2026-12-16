import type { BatteryBand, BatteryBandId, BatteryPriceConfig, EstimatorConfig } from "../config.js";
import { EstimatorError } from "../errors.js";

export type BatteryPricingMode = "with-new-solar" | "retrofit";

/**
 * Installer confirms the final battery at survey.
 * Up to and including 4 kWp is Small. The bands then step at 6 kWp and 8 kWp.
 */
export function batteryBandForKwp(kwp: number, config: EstimatorConfig): BatteryBand {
  if (!Number.isFinite(kwp) || kwp < 0) {
    throw new EstimatorError("BATTERY_BAND", "System size must be a positive number of kWp.");
  }
  const id: BatteryBandId =
    kwp <= 4 ? "small" : kwp <= 6 ? "medium" : kwp <= 8 ? "large" : "extra-large";
  return requireBand(id, config);
}

/**
 * Battery-only sizing, for a home with no solar (or solar already fitted).
 * 1 bed Small, 2 to 3 bed Medium, 4 to 5 bed Large, 6 or more Extra large.
 */
export function batteryBandForBedrooms(bedrooms: number, config: EstimatorConfig): BatteryBand {
  if (!Number.isInteger(bedrooms) || bedrooms < 1) {
    throw new EstimatorError("BATTERY_BAND", "Bedrooms must be a whole number of at least 1.");
  }
  const id: BatteryBandId =
    bedrooms <= 1 ? "small" : bedrooms <= 3 ? "medium" : bedrooms <= 5 ? "large" : "extra-large";
  return requireBand(id, config);
}

export function bandById(id: BatteryBandId, config: EstimatorConfig): BatteryBand {
  return requireBand(id, config);
}

function requireBand(id: BatteryBandId, config: EstimatorConfig): BatteryBand {
  const band = config.bands.find((entry) => entry.id === id);
  if (!band) {
    throw new EstimatorError("BATTERY_BAND", `Battery band ${id} is not configured.`);
  }
  return band;
}

/** Ex-VAT installed price for the usable kWh, using the retrofit or new-solar rule. */
export function batteryInstallPrice(
  usableKwh: number,
  mode: BatteryPricingMode,
  battery: BatteryPriceConfig,
): number {
  if (!Number.isFinite(usableKwh) || usableKwh <= 0) {
    throw new EstimatorError("BATTERY_PRICE", "Battery size must be greater than 0 kWh.");
  }
  const raw =
    mode === "retrofit"
      ? battery.retrofitFixedPounds + battery.retrofitPoundsPerKwh * usableKwh
      : battery.withSolarFixedPounds + battery.withSolarPoundsPerKwh * usableKwh;
  return Math.round(raw);
}

export function solarInstallPrice(kwp: number, fixedPounds: number, perKwpPounds: number): number {
  if (!Number.isFinite(kwp) || kwp <= 0) return 0;
  return Math.round(fixedPounds + perKwpPounds * kwp);
}
