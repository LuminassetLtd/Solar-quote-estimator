import { EstimatorError } from "../errors.js";
import type {
  BuildingInsights,
  ImageryQuality,
  LatLng,
  LatLngBox,
  PanelOrientation,
  RoofSegmentStat,
  RoofSegmentSummary,
  SizeAndSunshineStats,
  SolarDate,
  SolarPanel,
  SolarPanelConfig,
  SolarPotential,
} from "./types.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function needRecord(value: unknown, path: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new EstimatorError("SOLAR_PARSE", `${path} must be an object.`);
  }
  return value;
}

function needNumber(value: unknown, path: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new EstimatorError("SOLAR_PARSE", `${path} must be a finite number.`);
  }
  return value;
}

function needString(value: unknown, path: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new EstimatorError("SOLAR_PARSE", `${path} must be a non-empty string.`);
  }
  return value;
}

function needArray(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value)) {
    throw new EstimatorError("SOLAR_PARSE", `${path} must be an array.`);
  }
  return value;
}

function readLatLng(value: unknown, path: string): LatLng {
  const record = needRecord(value, path);
  return {
    latitude: needNumber(record.latitude, `${path}.latitude`),
    longitude: needNumber(record.longitude, `${path}.longitude`),
  };
}

function readBox(value: unknown, path: string): LatLngBox {
  const record = needRecord(value, path);
  return {
    sw: readLatLng(record.sw, `${path}.sw`),
    ne: readLatLng(record.ne, `${path}.ne`),
  };
}

function readDate(value: unknown, path: string): SolarDate | undefined {
  if (value === undefined) return undefined;
  const record = needRecord(value, path);
  return {
    year: needNumber(record.year, `${path}.year`),
    month: needNumber(record.month, `${path}.month`),
    day: needNumber(record.day, `${path}.day`),
  };
}

function readStats(value: unknown, path: string): SizeAndSunshineStats {
  const record = needRecord(value, path);
  const quantiles = needArray(record.sunshineQuantiles, `${path}.sunshineQuantiles`).map(
    (entry, index) => needNumber(entry, `${path}.sunshineQuantiles[${index}]`),
  );
  return {
    areaMeters2: needNumber(record.areaMeters2, `${path}.areaMeters2`),
    sunshineQuantiles: quantiles,
    groundAreaMeters2: needNumber(record.groundAreaMeters2, `${path}.groundAreaMeters2`),
  };
}

function readSegment(value: unknown, path: string): RoofSegmentStat {
  const record = needRecord(value, path);
  return {
    pitchDegrees: needNumber(record.pitchDegrees, `${path}.pitchDegrees`),
    azimuthDegrees: needNumber(record.azimuthDegrees, `${path}.azimuthDegrees`),
    stats: readStats(record.stats, `${path}.stats`),
    center: readLatLng(record.center, `${path}.center`),
    boundingBox: readBox(record.boundingBox, `${path}.boundingBox`),
    planeHeightAtCenterMeters: needNumber(
      record.planeHeightAtCenterMeters,
      `${path}.planeHeightAtCenterMeters`,
    ),
  };
}

function readOrientation(value: unknown, path: string): PanelOrientation {
  if (value !== "LANDSCAPE" && value !== "PORTRAIT") {
    throw new EstimatorError(
      "SOLAR_PARSE",
      `${path} must be LANDSCAPE or PORTRAIT.`,
    );
  }
  return value;
}

function readPanel(value: unknown, path: string, segmentCount: number): SolarPanel {
  const record = needRecord(value, path);
  const segmentIndex = needNumber(record.segmentIndex, `${path}.segmentIndex`);
  if (!Number.isInteger(segmentIndex) || segmentIndex < 0 || segmentIndex >= segmentCount) {
    throw new EstimatorError(
      "SOLAR_PARSE",
      `${path}.segmentIndex is outside roofSegmentStats.`,
    );
  }
  return {
    center: readLatLng(record.center, `${path}.center`),
    orientation: readOrientation(record.orientation, `${path}.orientation`),
    yearlyEnergyDcKwh: needNumber(record.yearlyEnergyDcKwh, `${path}.yearlyEnergyDcKwh`),
    segmentIndex,
  };
}

function readSummary(value: unknown, path: string, segmentCount: number): RoofSegmentSummary {
  const record = needRecord(value, path);
  const segmentIndex = needNumber(record.segmentIndex, `${path}.segmentIndex`);
  if (!Number.isInteger(segmentIndex) || segmentIndex < 0 || segmentIndex >= segmentCount) {
    throw new EstimatorError(
      "SOLAR_PARSE",
      `${path}.segmentIndex is outside roofSegmentStats.`,
    );
  }
  return {
    pitchDegrees: needNumber(record.pitchDegrees, `${path}.pitchDegrees`),
    azimuthDegrees: needNumber(record.azimuthDegrees, `${path}.azimuthDegrees`),
    panelsCount: needNumber(record.panelsCount, `${path}.panelsCount`),
    yearlyEnergyDcKwh: needNumber(record.yearlyEnergyDcKwh, `${path}.yearlyEnergyDcKwh`),
    segmentIndex,
  };
}

function readConfig(value: unknown, path: string, segmentCount: number): SolarPanelConfig {
  const record = needRecord(value, path);
  const summaries = needArray(
    record.roofSegmentSummaries,
    `${path}.roofSegmentSummaries`,
  ).map((entry, index) =>
    readSummary(entry, `${path}.roofSegmentSummaries[${index}]`, segmentCount),
  );
  return {
    panelsCount: needNumber(record.panelsCount, `${path}.panelsCount`),
    yearlyEnergyDcKwh: needNumber(record.yearlyEnergyDcKwh, `${path}.yearlyEnergyDcKwh`),
    roofSegmentSummaries: summaries,
  };
}

function readQuality(value: unknown): ImageryQuality | undefined {
  if (value === undefined) return undefined;
  if (value === "HIGH" || value === "MEDIUM" || value === "LOW") return value;
  throw new EstimatorError("SOLAR_PARSE", "imageryQuality must be HIGH, MEDIUM or LOW.");
}

function readPotential(value: unknown): SolarPotential {
  const record = needRecord(value, "solarPotential");
  const segments = needArray(record.roofSegmentStats, "solarPotential.roofSegmentStats").map(
    (entry, index) => readSegment(entry, `solarPotential.roofSegmentStats[${index}]`),
  );
  const panels = needArray(record.solarPanels, "solarPotential.solarPanels").map((entry, index) =>
    readPanel(entry, `solarPotential.solarPanels[${index}]`, segments.length),
  );
  const configs = needArray(
    record.solarPanelConfigs,
    "solarPotential.solarPanelConfigs",
  ).map((entry, index) =>
    readConfig(entry, `solarPotential.solarPanelConfigs[${index}]`, segments.length),
  );

  const potential: SolarPotential = {
    maxArrayPanelsCount: needNumber(
      record.maxArrayPanelsCount,
      "solarPotential.maxArrayPanelsCount",
    ),
    panelCapacityWatts: needNumber(
      record.panelCapacityWatts,
      "solarPotential.panelCapacityWatts",
    ),
    panelHeightMeters: needNumber(record.panelHeightMeters, "solarPotential.panelHeightMeters"),
    panelWidthMeters: needNumber(record.panelWidthMeters, "solarPotential.panelWidthMeters"),
    panelLifetimeYears: needNumber(
      record.panelLifetimeYears,
      "solarPotential.panelLifetimeYears",
    ),
    maxArrayAreaMeters2: needNumber(
      record.maxArrayAreaMeters2,
      "solarPotential.maxArrayAreaMeters2",
    ),
    maxSunshineHoursPerYear: needNumber(
      record.maxSunshineHoursPerYear,
      "solarPotential.maxSunshineHoursPerYear",
    ),
    carbonOffsetFactorKgPerMwh: needNumber(
      record.carbonOffsetFactorKgPerMwh,
      "solarPotential.carbonOffsetFactorKgPerMwh",
    ),
    wholeRoofStats: readStats(record.wholeRoofStats, "solarPotential.wholeRoofStats"),
    roofSegmentStats: segments,
    solarPanels: panels,
    solarPanelConfigs: configs,
  };

  if (record.buildingStats !== undefined) {
    potential.buildingStats = readStats(record.buildingStats, "solarPotential.buildingStats");
  }
  return potential;
}

/**
 * Validate an unknown JSON value against the Solar API building insights shape.
 * Extra fields are ignored. Missing required geometry throws `EstimatorError`.
 */
export function parseBuildingInsights(raw: unknown): BuildingInsights {
  const record = needRecord(raw, "buildingInsights");
  const insights: BuildingInsights = {
    name: needString(record.name, "name"),
    center: readLatLng(record.center, "center"),
    solarPotential: readPotential(record.solarPotential),
  };

  if (record.boundingBox !== undefined) {
    insights.boundingBox = readBox(record.boundingBox, "boundingBox");
  }
  const imageryDate = readDate(record.imageryDate, "imageryDate");
  if (imageryDate) insights.imageryDate = imageryDate;
  const processed = readDate(record.imageryProcessedDate, "imageryProcessedDate");
  if (processed) insights.imageryProcessedDate = processed;
  if (typeof record.postalCode === "string") insights.postalCode = record.postalCode;
  if (typeof record.administrativeArea === "string") {
    insights.administrativeArea = record.administrativeArea;
  }
  if (typeof record.statisticalArea === "string") insights.statisticalArea = record.statisticalArea;
  if (typeof record.regionCode === "string") insights.regionCode = record.regionCode;
  const quality = readQuality(record.imageryQuality);
  if (quality) insights.imageryQuality = quality;
  return insights;
}
