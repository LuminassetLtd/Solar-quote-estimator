/**
 * Strict subset of Google Solar API `buildingInsights:findClosest`.
 * Field names match the REST JSON (camelCase). We keep geometry and DC
 * generation, and we do not price from `financialAnalyses`.
 *
 * @see https://developers.google.com/maps/documentation/solar/reference/rest/v1/buildingInsights/findClosest
 */

export interface LatLng {
  latitude: number;
  longitude: number;
}

export interface LatLngBox {
  sw: LatLng;
  ne: LatLng;
}

export interface SolarDate {
  year: number;
  month: number;
  day: number;
}

export interface SizeAndSunshineStats {
  areaMeters2: number;
  sunshineQuantiles: number[];
  groundAreaMeters2: number;
}

export interface RoofSegmentStat {
  pitchDegrees: number;
  azimuthDegrees: number;
  stats: SizeAndSunshineStats;
  center: LatLng;
  boundingBox: LatLngBox;
  planeHeightAtCenterMeters: number;
}

export type PanelOrientation = "LANDSCAPE" | "PORTRAIT";

export interface SolarPanel {
  center: LatLng;
  orientation: PanelOrientation;
  yearlyEnergyDcKwh: number;
  segmentIndex: number;
}

export interface RoofSegmentSummary {
  pitchDegrees: number;
  azimuthDegrees: number;
  panelsCount: number;
  yearlyEnergyDcKwh: number;
  segmentIndex: number;
}

export interface SolarPanelConfig {
  panelsCount: number;
  yearlyEnergyDcKwh: number;
  roofSegmentSummaries: RoofSegmentSummary[];
}

export type ImageryQuality = "HIGH" | "MEDIUM" | "LOW";

export interface SolarPotential {
  maxArrayPanelsCount: number;
  panelCapacityWatts: number;
  panelHeightMeters: number;
  panelWidthMeters: number;
  panelLifetimeYears: number;
  maxArrayAreaMeters2: number;
  maxSunshineHoursPerYear: number;
  carbonOffsetFactorKgPerMwh: number;
  wholeRoofStats: SizeAndSunshineStats;
  buildingStats?: SizeAndSunshineStats;
  roofSegmentStats: RoofSegmentStat[];
  solarPanels: SolarPanel[];
  solarPanelConfigs: SolarPanelConfig[];
}

export interface BuildingInsights {
  name: string;
  center: LatLng;
  boundingBox?: LatLngBox;
  imageryDate?: SolarDate;
  imageryProcessedDate?: SolarDate;
  postalCode?: string;
  administrativeArea?: string;
  statisticalArea?: string;
  regionCode?: string;
  solarPotential: SolarPotential;
  imageryQuality?: ImageryQuality;
}

export interface SolarInsightsEnvelope {
  source: "mock" | "live";
  note: string;
  propertyId: string | null;
  addressLabel: string | null;
  bedrooms: number;
  suggestedAnnualUsageKwh: number;
  distanceMetres: number | null;
  insights: BuildingInsights;
}
