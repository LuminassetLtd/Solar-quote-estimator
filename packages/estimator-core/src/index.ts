export { typicalUsageForBedrooms, searchAddresses, normalisePostcode } from "./address/search.js";
export type { AddressRecord, AddressSearchResult } from "./address/search.js";
export {
  DEFAULT_CONFIG,
  resolveConfig,
} from "./config.js";
export type {
  BatteryBand,
  BatteryBandId,
  BatteryOption,
  ConfigOverride,
  EstimatorConfig,
} from "./config.js";
export {
  customerCopy,
  FORBIDDEN_CUSTOMER_TERMS,
  ILLUSTRATIVE_BATTERY_BRANDS,
  ILLUSTRATIVE_PANEL_BRANDS,
} from "./copy.js";
export { EstimatorError } from "./errors.js";
export { validateLead } from "./leads.js";
export type { LeadKind, LeadRequest, ValidatedLead, LeadEstimateSummary } from "./leads.js";
export { civilDateIso, formatPence, formatUkDate, roundPounds, roundToStep } from "./money.js";
export {
  batteryBandForBedrooms,
  batteryBandForKwp,
  batteryInstallPrice,
  solarInstallPrice,
} from "./pricing/battery.js";
export type { BatteryPricingMode } from "./pricing/battery.js";
export { createQuote } from "./pricing/quote.js";
export type { Quote, QuoteBattery, QuotePrice, QuoteRequest } from "./pricing/quote.js";
export { calculateSavings } from "./pricing/savings.js";
export type { PaybackBand, SavingsBreakdown } from "./pricing/savings.js";
export { vatLabel, vatRateForDate, vatRateForInstant } from "./pricing/vat.js";
export { analyseRoof, roofSchematic, usablePanels } from "./roof/analyse.js";
export type {
  OrientationGroup,
  RoofAnalysis,
  RoofSchematic,
  RoofSlope,
  SelectedPanel,
} from "./roof/analyse.js";
export {
  compassBucket,
  compassLabel,
  haversineMetres,
  metresPerPixel,
  normaliseAzimuth,
  offsetLatLng,
  orientationFacesSun,
  slopeReason,
} from "./solar/geometry.js";
export type { CompassOrientation } from "./solar/geometry.js";
export {
  buildInsights,
  DEMO_POSTCODES,
  getSampleAddress,
  resolveMockInsights,
  ROOF_PROFILES,
  SAMPLE_ADDRESSES,
} from "./solar/mock.js";
export type { RoofProfile, SampleAddress } from "./solar/mock.js";
export { parseBuildingInsights } from "./solar/parse.js";
export type {
  BuildingInsights,
  ImageryQuality,
  LatLng,
  RoofSegmentStat,
  SolarInsightsEnvelope,
  SolarPanel,
  SolarPanelConfig,
  SolarPotential,
} from "./solar/types.js";
