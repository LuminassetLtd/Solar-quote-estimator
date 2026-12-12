import type { BatteryBandId, ConfigOverride, EstimatorConfig } from "../config.js";
import { resolveConfig } from "../config.js";
import { customerCopy } from "../copy.js";
import { EstimatorError } from "../errors.js";
import { civilDateIso, formatPence, roundPounds, roundToStep } from "../money.js";
import { analyseRoof, type RoofAnalysis } from "../roof/analyse.js";
import type { BuildingInsights } from "../solar/types.js";
import {
  batteryBandForBedrooms,
  batteryBandForKwp,
  batteryInstallPrice,
  bandById,
  solarInstallPrice,
  type BatteryPricingMode,
} from "./battery.js";
import { calculateSavings, type SavingsBreakdown } from "./savings.js";
import { vatLabel, vatRateForDate } from "./vat.js";

export interface QuoteRequest {
  insights?: BuildingInsights;
  annualUsageKwh: number;
  panelCount?: number;
  includeBattery: boolean;
  batteryOnly: boolean;
  bedrooms?: number;
  /** Omit to use the recommended band. */
  batteryKwh?: number;
  smartOffPeak: boolean;
  /** Civil date YYYY-MM-DD. Defaults to today in Europe/London. */
  asOf?: string;
  config?: ConfigOverride;
}

export interface QuoteBattery {
  included: true;
  bandId: BatteryBandId;
  bandLabel: string;
  usableKwh: number;
  rangeLabel: string;
  pricingMode: BatteryPricingMode;
  recommendedKwh: number;
  recommendedBandId: BatteryBandId;
}

export interface QuotePrice {
  solarExVat: number;
  batteryExVat: number;
  totalExVat: number;
  vatRate: number;
  totalIncVat: number;
  lowIncVat: number;
  highIncVat: number;
  displayCentralIncVat: number;
  displayLowIncVat: number;
  displayHighIncVat: number;
}

export interface Quote {
  mode: "solar" | "battery-only";
  asOf: string;
  vatRate: number;
  vatIncludedLabel: string;
  usageKwh: number;
  roof: RoofAnalysis | null;
  battery: QuoteBattery | null;
  price: QuotePrice;
  savings: SavingsBreakdown;
  disclosures: string[];
  assumptions: string[];
  hardwareNote: string;
  summary: string;
}

function applyVat(exVat: number, rate: number): number {
  return roundPounds(exVat * (1 + rate));
}

function priceBand(
  exVat: number,
  vatRate: number,
  config: EstimatorConfig,
): Pick<QuotePrice, "lowIncVat" | "highIncVat" | "displayCentralIncVat" | "displayLowIncVat" | "displayHighIncVat"> {
  const low = applyVat(exVat * config.solar.lowFactor, vatRate);
  const high = applyVat(exVat * config.solar.highFactor, vatRate);
  const central = applyVat(exVat, vatRate);
  let displayLow = roundToStep(low, config.solar.rangeStepPounds);
  let displayHigh = roundToStep(high, config.solar.rangeStepPounds);
  const displayCentral = roundToStep(central, config.solar.displayStepPounds);
  if (displayLow > displayCentral) displayLow = displayCentral;
  if (displayHigh < displayCentral) displayHigh = displayCentral;
  return {
    lowIncVat: low,
    highIncVat: high,
    displayCentralIncVat: displayCentral,
    displayLowIncVat: displayLow,
    displayHighIncVat: displayHigh,
  };
}

function assumptionLines(config: EstimatorConfig, asOf: string, quote: {
  battery: QuoteBattery | null;
  smartOffPeak: boolean;
  mode: Quote["mode"];
}): string[] {
  const tariffs = config.tariffs;
  const lines = [
    `Import electricity is priced at ${formatPence(tariffs.importPoundsPerKwh)} per kWh.`,
    `Exported electricity is priced at ${formatPence(tariffs.exportPoundsPerKwh)} per kWh.`,
    "Self-consumption is a cautious model based on yearly use, generation and battery size.",
    ...(quote.mode === "battery-only"
      ? []
      : [
          `Stored solar is counted on ${Math.round(config.savings.seasonalAvailability * 100)}% of the yearly-average day, so darker months are not treated like midsummer.`,
        ]),
    `Panel output falls by ${Math.round(config.savings.degradationPerYear * 1000) / 10}% a year. The ${config.savings.projectionYears}-year figure holds tariffs flat.`,
    vatLabel(vatRateForDate(asOf, config.vat), config.vat),
  ];
  if (quote.mode === "battery-only") {
    lines.push(
      "This is a battery without new panels. The price uses the standalone battery rule: a fixed amount plus a rate per usable kWh.",
    );
    lines.push(
      "Battery-only size follows the bedrooms: 1 bed small, 2 to 3 bed medium, 4 to 5 bed large, and 6 or more extra large. The installer confirms the final size at survey.",
    );
  } else if (quote.battery) {
    lines.push(
      quote.battery.pricingMode === "with-new-solar"
        ? "The battery price is the add-on for a battery fitted with new solar, on top of the solar base."
        : "The battery price is the standalone rule for a battery added to solar that is already installed.",
    );
    lines.push(
      "The suggested battery follows the solar size: up to 4 kWp small, over 4 to 6 kWp medium, over 6 to 8 kWp large, and over 8 kWp extra large. The installer confirms the final size at survey.",
    );
  }
  if (quote.smartOffPeak) {
    lines.push(
      `Smart off-peak charging uses an overnight rate of ${formatPence(tariffs.offPeakPoundsPerKwh)} per kWh. Only the gap against the import rate is counted as a saving.`,
    );
  } else if (quote.mode === "battery-only") {
    lines.push(
      "A battery on its own saves money when it charges on a cheaper overnight rate. Turn on smart off-peak charging to include that saving.",
    );
  }
  return lines;
}

export function createQuote(request: QuoteRequest): Quote {
  const config = resolveConfig(request.config);
  const asOf = request.asOf ?? civilDateIso(new Date());
  const vatRate = vatRateForDate(asOf, config.vat);
  if (!Number.isFinite(request.annualUsageKwh) || request.annualUsageKwh <= 0) {
    throw new EstimatorError("USAGE", "Yearly electricity use must be greater than 0 kWh.");
  }

  if (request.batteryOnly) {
    if (request.bedrooms === undefined) {
      throw new EstimatorError("BEDROOMS", "Choose the number of bedrooms to size a battery on its own.");
    }
    const recommended = batteryBandForBedrooms(request.bedrooms, config);
    const usableKwh = request.batteryKwh ?? recommended.defaultKwh;
    const chosenBand =
      config.batteryOptions.find((option) => option.kwh === usableKwh)?.bandId ?? recommended.id;
    const batteryExVat = batteryInstallPrice(usableKwh, "retrofit", config.battery);
    const band = priceBand(batteryExVat, vatRate, config);
    const price: QuotePrice = {
      solarExVat: 0,
      batteryExVat,
      totalExVat: batteryExVat,
      vatRate,
      totalIncVat: applyVat(batteryExVat, vatRate),
      ...band,
    };
    const battery: QuoteBattery = {
      included: true,
      bandId: chosenBand,
      bandLabel: bandById(chosenBand, config).label,
      usableKwh,
      rangeLabel: bandById(chosenBand, config).rangeLabel,
      pricingMode: "retrofit",
      recommendedKwh: recommended.defaultKwh,
      recommendedBandId: recommended.id,
    };
    const savings = calculateSavings(
      {
        annualGenerationKwh: 0,
        annualUsageKwh: request.annualUsageKwh,
        batteryKwh: usableKwh,
        smartOffPeak: request.smartOffPeak,
        batteryOnly: true,
      },
      { low: band.lowIncVat, central: price.totalIncVat, high: band.highIncVat },
      config,
    );
    const bedroomLabel = request.bedrooms >= 6 ? "6 or more bedrooms" : `${request.bedrooms} bedroom`;
    return {
      mode: "battery-only",
      asOf,
      vatRate,
      vatIncludedLabel: vatLabel(vatRate, config.vat),
      usageKwh: request.annualUsageKwh,
      roof: null,
      battery,
      price,
      savings,
      disclosures: [customerCopy.estimateDisclaimer, customerCopy.independence],
      assumptions: assumptionLines(config, asOf, {
        battery,
        smartOffPeak: request.smartOffPeak,
        mode: "battery-only",
      }),
      hardwareNote: customerCopy.hardwareNote,
      summary: `A ${battery.bandLabel.toLowerCase()} battery, about ${formatKwh(usableKwh)} kWh, for a ${bedroomLabel} home.`,
    };
  }

  if (!request.insights) {
    throw new EstimatorError("INSIGHTS", "Roof insights are required for a solar estimate.");
  }

  const roof = analyseRoof(request.insights, request.annualUsageKwh, request.panelCount, config);
  const solarExVat = solarInstallPrice(roof.kwp, config.solar.fixedPounds, config.solar.perKwpPounds);
  let battery: QuoteBattery | null = null;
  let batteryExVat = 0;
  if (request.includeBattery && roof.panelCount > 0) {
    const recommended = batteryBandForKwp(roof.kwp, config);
    const usableKwh = request.batteryKwh ?? recommended.defaultKwh;
    const chosenBand =
      config.batteryOptions.find((option) => option.kwh === usableKwh)?.bandId ?? recommended.id;
    batteryExVat = batteryInstallPrice(usableKwh, "with-new-solar", config.battery);
    battery = {
      included: true,
      bandId: chosenBand,
      bandLabel: bandById(chosenBand, config).label,
      usableKwh,
      rangeLabel: bandById(chosenBand, config).rangeLabel,
      pricingMode: "with-new-solar",
      recommendedKwh: recommended.defaultKwh,
      recommendedBandId: recommended.id,
    };
  }

  const totalExVat = solarExVat + batteryExVat;
  const band = priceBand(totalExVat, vatRate, config);
  const price: QuotePrice = {
    solarExVat,
    batteryExVat,
    totalExVat,
    vatRate,
    totalIncVat: applyVat(totalExVat, vatRate),
    ...band,
  };
  const savings = calculateSavings(
    {
      annualGenerationKwh: roof.annualGenerationKwh,
      annualUsageKwh: request.annualUsageKwh,
      batteryKwh: battery?.usableKwh ?? 0,
      smartOffPeak: request.smartOffPeak && Boolean(battery),
      batteryOnly: false,
    },
    { low: band.lowIncVat, central: price.totalIncVat, high: band.highIncVat },
    config,
  );

  const usageText = Math.round(request.annualUsageKwh).toLocaleString("en-GB");
  const summary =
    roof.panelCount > 0
      ? `${roof.headline}, for your ~${usageText} kWh yearly electricity use.`
      : roof.headline;

  return {
    mode: "solar",
    asOf,
    vatRate,
    vatIncludedLabel: vatLabel(vatRate, config.vat),
    usageKwh: request.annualUsageKwh,
    roof,
    battery,
    price,
    savings,
    disclosures: [customerCopy.estimateDisclaimer, customerCopy.independence],
    assumptions: assumptionLines(config, asOf, {
      battery,
      smartOffPeak: request.smartOffPeak && Boolean(battery),
      mode: "solar",
    }),
    hardwareNote: customerCopy.hardwareNote,
    summary,
  };
}

function formatKwh(kwh: number): string {
  return Number.isInteger(kwh) ? String(kwh) : kwh.toFixed(1);
}
