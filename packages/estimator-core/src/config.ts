/**
 * Planning assumptions for the January 2027 release.
 * Hotshot Labs can replace this object per request. None of these figures
 * are a firm installer price.
 */
export interface TariffConfig {
  /** Typical UK import unit rate, pounds per kWh. */
  importPoundsPerKwh: number;
  /** Smart Export Guarantee unit rate, pounds per kWh. */
  exportPoundsPerKwh: number;
  /** Overnight smart-tariff rate used when off-peak charging is on. */
  offPeakPoundsPerKwh: number;
}

export interface VatConfig {
  /** Last civil date (Europe/London) on which the lower rate applies, inclusive. */
  zeroRatedThrough: string;
  rateThroughZeroPeriod: number;
  rateAfter: number;
}

export interface SolarPriceConfig {
  /** Scaffolding, electrical works and labour that do not scale linearly. */
  fixedPounds: number;
  perKwpPounds: number;
  /** Multipliers around the central estimate, applied before VAT. */
  lowFactor: number;
  highFactor: number;
  displayStepPounds: number;
  rangeStepPounds: number;
}

export interface BatteryPriceConfig {
  /** Standalone battery, or a battery added to solar that is already on the roof. */
  retrofitFixedPounds: number;
  retrofitPoundsPerKwh: number;
  /** Added on top of the solar base when the battery is fitted with new panels. */
  withSolarFixedPounds: number;
  withSolarPoundsPerKwh: number;
  /** Share of stored energy that comes back out as usable AC. */
  roundTripEfficiency: number;
}

export type BatteryBandId = "small" | "medium" | "large" | "extra-large";

export interface BatteryBand {
  id: BatteryBandId;
  label: string;
  /** Plain range shown to the homeowner, for example "8 to 10 kWh". */
  rangeLabel: string;
  /** Usable kWh used when this band is recommended and the user has not chosen. */
  defaultKwh: number;
}

export interface BatteryOption {
  kwh: number;
  bandId: BatteryBandId;
}

export interface SavingsModelConfig {
  /** Starting self-consumption share of generation before usage and battery. */
  selfUseBase: number;
  /** Extra self-consumption per 1.0 of (usage / generation), before the cap. */
  selfUsePerUsageRatio: number;
  selfUseMin: number;
  selfUseMax: number;
  /** Share of household use assumed to fall outside solar hours. */
  eveningUseShare: number;
  /** How full a battery is allowed to get from solar on a typical day. */
  batterySolarFill: number;
  /**
   * Share of the yearly-average surplus that is actually stored.
   * Stops a July day from being treated as every day of the year.
   */
  seasonalAvailability: number;
  /** Panel output lost per year, applied to the solar part of the saving. */
  degradationPerYear: number;
  /** Electricity price inflation. Default is 0 so the long view stays cautious. */
  tariffInflationPerYear: number;
  projectionYears: number;
  /** Good payback uses a slightly higher year-one saving. */
  goodSavingFactor: number;
  /** Cautious payback uses a lower year-one saving. */
  cautiousSavingFactor: number;
  /** Stop adding panels once generation reaches this share of yearly use. */
  usageCoverTarget: number;
  /** Extra daytime self-consumption when someone is home through the day. */
  workFromHomeSelfUseBoost: number;
}

export interface FinanceConfig {
  /** Illustrative example rate. This is not an offer. */
  exampleApr: number;
  termsYears: number[];
}

export interface EstimatorConfig {
  tariffs: TariffConfig;
  vat: VatConfig;
  solar: SolarPriceConfig;
  battery: BatteryPriceConfig;
  bands: BatteryBand[];
  batteryOptions: BatteryOption[];
  savings: SavingsModelConfig;
  finance: FinanceConfig;
  /** Fallback module size when a Solar API payload omits panel capacity. */
  fallbackPanelWatts: number;
}

export const DEFAULT_CONFIG: EstimatorConfig = {
  tariffs: {
    importPoundsPerKwh: 0.245,
    exportPoundsPerKwh: 0.15,
    offPeakPoundsPerKwh: 0.085,
  },
  vat: {
    zeroRatedThrough: "2027-03-31",
    rateThroughZeroPeriod: 0,
    rateAfter: 0.05,
  },
  solar: {
    fixedPounds: 2400,
    perKwpPounds: 1350,
    lowFactor: 0.9,
    highFactor: 1.14,
    displayStepPounds: 10,
    rangeStepPounds: 50,
  },
  battery: {
    retrofitFixedPounds: 2200,
    retrofitPoundsPerKwh: 300,
    withSolarFixedPounds: 400,
    withSolarPoundsPerKwh: 270,
    roundTripEfficiency: 0.9,
  },
  bands: [
    { id: "small", label: "Small", rangeLabel: "About 5 kWh", defaultKwh: 5 },
    { id: "medium", label: "Medium", rangeLabel: "8 to 10 kWh", defaultKwh: 10 },
    { id: "large", label: "Large", rangeLabel: "13 to 16 kWh", defaultKwh: 13.5 },
    {
      id: "extra-large",
      label: "Extra large",
      rangeLabel: "20 kWh and above",
      defaultKwh: 20,
    },
  ],
  batteryOptions: [
    { kwh: 5, bandId: "small" },
    { kwh: 8, bandId: "medium" },
    { kwh: 10, bandId: "medium" },
    { kwh: 13.5, bandId: "large" },
    { kwh: 16, bandId: "large" },
    { kwh: 20, bandId: "extra-large" },
  ],
  savings: {
    selfUseBase: 0.18,
    selfUsePerUsageRatio: 0.17,
    selfUseMin: 0.15,
    selfUseMax: 0.55,
    eveningUseShare: 0.45,
    batterySolarFill: 0.9,
    seasonalAvailability: 0.7,
    degradationPerYear: 0.005,
    tariffInflationPerYear: 0,
    projectionYears: 25,
    goodSavingFactor: 1.08,
    cautiousSavingFactor: 0.85,
    usageCoverTarget: 0.92,
    workFromHomeSelfUseBoost: 0.12,
  },
  finance: {
    exampleApr: 0.069,
    termsYears: [5, 10],
  },
  fallbackPanelWatts: 450,
};

export type ConfigOverride = {
  [K in keyof EstimatorConfig]?: EstimatorConfig[K] extends readonly unknown[]
    ? EstimatorConfig[K]
    : EstimatorConfig[K] extends object
      ? Partial<EstimatorConfig[K]>
      : EstimatorConfig[K];
};

export function resolveConfig(override?: ConfigOverride): EstimatorConfig {
  if (!override) return DEFAULT_CONFIG;
  return {
    ...DEFAULT_CONFIG,
    ...override,
    tariffs: { ...DEFAULT_CONFIG.tariffs, ...override.tariffs },
    vat: { ...DEFAULT_CONFIG.vat, ...override.vat },
    solar: { ...DEFAULT_CONFIG.solar, ...override.solar },
    battery: { ...DEFAULT_CONFIG.battery, ...override.battery },
    savings: { ...DEFAULT_CONFIG.savings, ...override.savings },
    finance: { ...DEFAULT_CONFIG.finance, ...override.finance },
    bands: override.bands ?? DEFAULT_CONFIG.bands,
    batteryOptions: override.batteryOptions ?? DEFAULT_CONFIG.batteryOptions,
  };
}
