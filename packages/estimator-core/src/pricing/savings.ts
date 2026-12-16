import type { EstimatorConfig } from "../config.js";
import { roundPounds } from "../money.js";

export interface SavingsInput {
  annualGenerationKwh: number;
  annualUsageKwh: number;
  batteryKwh: number;
  smartOffPeak: boolean;
  /** Battery-only shifts overnight electricity. It has no solar generation. */
  batteryOnly: boolean;
  /** Someone is home in the daytime, so more solar is used as it is generated. */
  workFromHome?: boolean;
}

export interface PaybackBand {
  centralYears: number | null;
  goodYears: number | null;
  cautiousYears: number | null;
}

export interface SavingsBreakdown {
  annualGenerationKwh: number;
  selfConsumedKwh: number;
  exportedKwh: number;
  selfConsumptionRate: number;
  importAvoidedPounds: number;
  exportIncomePounds: number;
  offPeakKwh: number;
  offPeakSavingPounds: number;
  firstYearSavingPounds: number;
  payback: PaybackBand;
  cumulativeSavingPounds: number;
  projectionYears: number;
  smartOffPeak: boolean;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function years(pricePounds: number, annualSavingPounds: number): number | null {
  if (annualSavingPounds <= 0 || pricePounds <= 0) return null;
  return Math.round((pricePounds / annualSavingPounds) * 10) / 10;
}

export function projectCumulativeSaving(
  firstYearSolarPounds: number,
  firstYearOtherPounds: number,
  config: EstimatorConfig,
): number {
  const { degradationPerYear, tariffInflationPerYear, projectionYears } = config.savings;
  let total = 0;
  for (let year = 0; year < projectionYears; year += 1) {
    const solarFactor = (1 - degradationPerYear) ** year;
    const priceFactor = (1 + tariffInflationPerYear) ** year;
    total += (firstYearSolarPounds * solarFactor + firstYearOtherPounds) * priceFactor;
  }
  return roundPounds(total);
}

/**
 * Cautious UK bill model.
 * Without a battery, a share of generation is used at home and the rest is exported.
 * A battery stores surplus for later in the day, capped by evening demand and by
 * how full the battery can get. Off-peak charging, when switched on, fills spare
 * battery capacity at the overnight rate and values only the difference against
 * the import rate.
 */
export function calculateSavings(
  input: SavingsInput,
  price: { low: number; central: number; high: number },
  config: EstimatorConfig,
): SavingsBreakdown {
  const model = config.savings;
  const tariffs = config.tariffs;
  const generation = Math.max(0, input.annualGenerationKwh);
  const usage = Math.max(0, input.annualUsageKwh);
  const batteryKwh = Math.max(0, input.batteryKwh);

  let selfConsumedKwh = 0;
  let exportedKwh = 0;
  let offPeakKwh = 0;

  if (input.batteryOnly) {
    if (input.smartOffPeak && batteryKwh > 0 && usage > 0) {
      const dailyUsage = usage / 365;
      const dailyShift = Math.min(
        batteryKwh * config.battery.roundTripEfficiency,
        dailyUsage * model.eveningUseShare,
      );
      offPeakKwh = roundPounds(dailyShift * 365);
    }
  } else if (generation > 0) {
    const ratio = usage / generation;
    const daytimeBoost = input.workFromHome ? model.workFromHomeSelfUseBoost : 0;
    const selfUseCap = input.workFromHome
      ? Math.min(0.75, model.selfUseMax + model.workFromHomeSelfUseBoost)
      : model.selfUseMax;
    const selfUseFraction = clamp(
      model.selfUseBase + model.selfUsePerUsageRatio * Math.min(ratio, 2) + daytimeBoost,
      model.selfUseMin,
      selfUseCap,
    );
    const directSelf = generation * selfUseFraction;
    let batterySelf = 0;
    if (batteryKwh > 0) {
      const dailyExport = (generation - directSelf) / 365;
      const eveningDemand = (usage / 365) * model.eveningUseShare;
      const storedToday = Math.max(
        0,
        Math.min(dailyExport, batteryKwh * model.batterySolarFill, eveningDemand),
      );
      batterySelf = storedToday * 365 * model.seasonalAvailability;
      if (input.smartOffPeak) {
        const averageSolarFill = storedToday * model.seasonalAvailability;
        const spare = Math.max(0, batteryKwh * model.batterySolarFill - averageSolarFill);
        const unmet = Math.max(0, usage / 365 - (directSelf + batterySelf) / 365);
        const shifted = Math.min(spare, unmet) * config.battery.roundTripEfficiency;
        offPeakKwh = roundPounds(Math.max(0, shifted) * 365);
      }
    }
    selfConsumedKwh = roundPounds(Math.min(generation, directSelf + batterySelf));
    exportedKwh = roundPounds(Math.max(0, generation - selfConsumedKwh));
  }

  const importAvoidedPounds = roundPounds(selfConsumedKwh * tariffs.importPoundsPerKwh);
  const exportIncomePounds = roundPounds(exportedKwh * tariffs.exportPoundsPerKwh);
  const rateGap = Math.max(0, tariffs.importPoundsPerKwh - tariffs.offPeakPoundsPerKwh);
  const offPeakSavingPounds = roundPounds(offPeakKwh * rateGap);
  const firstYearSavingPounds = roundPounds(
    importAvoidedPounds + exportIncomePounds + offPeakSavingPounds,
  );
  const solarPart = importAvoidedPounds + exportIncomePounds;

  return {
    annualGenerationKwh: roundPounds(generation),
    selfConsumedKwh,
    exportedKwh,
    selfConsumptionRate: generation > 0 ? roundPounds(selfConsumedKwh / generation) : 0,
    importAvoidedPounds,
    exportIncomePounds,
    offPeakKwh,
    offPeakSavingPounds,
    firstYearSavingPounds,
    payback: {
      centralYears: years(price.central, firstYearSavingPounds),
      goodYears: years(price.low, firstYearSavingPounds * model.goodSavingFactor),
      cautiousYears: years(price.high, firstYearSavingPounds * model.cautiousSavingFactor),
    },
    cumulativeSavingPounds: projectCumulativeSaving(solarPart, offPeakSavingPounds, config),
    projectionYears: model.projectionYears,
    smartOffPeak: input.smartOffPeak,
  };
}
