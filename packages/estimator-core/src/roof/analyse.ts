import type { EstimatorConfig } from "../config.js";
import { resolveConfig } from "../config.js";
import {
  compassBucket,
  compassLabel,
  latLngToMetres,
  orientationFacesSun,
  slopeReason,
  type CompassOrientation,
} from "../solar/geometry.js";
import type { BuildingInsights, SolarPanel } from "../solar/types.js";

export interface RoofSlope {
  segmentIndex: number;
  orientation: CompassOrientation;
  label: string;
  azimuthDegrees: number;
  pitchDegrees: number;
  areaMeters2: number;
  usable: boolean;
  shaded: boolean;
  selected: boolean;
  reason: string;
  maxPanels: number;
  suggestedPanels: number;
  yearlyEnergyDcKwh: number;
  centerEastMetres: number;
  centerNorthMetres: number;
}

export interface OrientationGroup {
  orientation: CompassOrientation;
  label: string;
  usable: boolean;
  /** Usable slope the homeowner has left switched on. */
  selected: boolean;
  reason: string;
  suggestedPanels: number;
  maxPanels: number;
  yearlyEnergyDcKwh: number;
  segmentIndexes: number[];
}

export interface RoofControls {
  /** Usable slopes the homeowner has switched off. North stays unused either way. */
  disabledOrientations?: CompassOrientation[];
}

export interface SelectedPanel {
  segmentIndex: number;
  orientation: CompassOrientation;
  yearlyEnergyDcKwh: number;
  latitude: number;
  longitude: number;
  eastMetres: number;
  northMetres: number;
  azimuthDegrees: number;
  pitchDegrees: number;
  widthMetres: number;
  heightMetres: number;
}

export interface RoofAnalysis {
  panelCount: number;
  requestedPanelCount: number | null;
  limitedByRoof: boolean;
  usablePanelCount: number;
  annualGenerationKwh: number;
  kwp: number;
  panelWatts: number;
  slopeCount: number;
  slopes: RoofSlope[];
  groups: OrientationGroup[];
  usedGroups: OrientationGroup[];
  /** Usable slopes the homeowner has switched off. */
  offGroups: OrientationGroup[];
  unusedGroups: OrientationGroup[];
  panels: SelectedPanel[];
  headline: string;
}

const GROUP_ORDER: CompassOrientation[] = [
  "south",
  "south-east",
  "south-west",
  "east",
  "west",
  "north-east",
  "north-west",
  "north",
];

function medianSunshine(quantiles: number[]): number {
  if (quantiles.length === 0) return 0;
  const sorted = [...quantiles].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 0) {
    return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
  }
  return sorted[mid] ?? 0;
}

function headlineFor(panelCount: number, slopeCount: number): string {
  if (panelCount <= 0) {
    return "We couldn't find a worthwhile place for panels on this roof.";
  }
  const panels = panelCount === 1 ? "panel" : "panels";
  if (slopeCount === 1) {
    return `We'd suggest ${panelCount} ${panels} on 1 roof space`;
  }
  return `We'd suggest ${panelCount} ${panels} on ${slopeCount} of your roof spaces`;
}

export function usablePanels(insights: BuildingInsights): SolarPanel[] {
  const slopes = describeSlopes(insights);
  const usable = new Set(slopes.filter((slope) => slope.usable).map((slope) => slope.segmentIndex));
  return insights.solarPotential.solarPanels.filter((panel) => usable.has(panel.segmentIndex));
}

function describeSlopes(insights: BuildingInsights): Array<Omit<RoofSlope, "suggestedPanels" | "yearlyEnergyDcKwh">> {
  const segments = insights.solarPotential.roofSegmentStats;
  const sunniest = Math.max(
    0,
    ...segments.map((segment) => medianSunshine(segment.stats.sunshineQuantiles)),
  );
  const counts = new Map<number, number>();
  for (const panel of insights.solarPotential.solarPanels) {
    counts.set(panel.segmentIndex, (counts.get(panel.segmentIndex) ?? 0) + 1);
  }

  return segments.map((segment, segmentIndex) => {
    const orientation = compassBucket(segment.azimuthDegrees);
    const sunshine = medianSunshine(segment.stats.sunshineQuantiles);
    const shaded = sunniest > 0 && sunshine < sunniest * 0.6;
    const facesSun = orientationFacesSun(orientation);
    const usable = facesSun && !shaded;
    const offset = latLngToMetres(insights.center, segment.center);
    return {
      segmentIndex,
      orientation,
      label: compassLabel(orientation),
      azimuthDegrees: segment.azimuthDegrees,
      pitchDegrees: segment.pitchDegrees,
      areaMeters2: segment.stats.areaMeters2,
      usable,
      shaded: shaded && facesSun,
      selected: false,
      reason: slopeReason(orientation, shaded && facesSun),
      maxPanels: counts.get(segmentIndex) ?? 0,
      centerEastMetres: offset.east,
      centerNorthMetres: offset.north,
    };
  });
}

function recommendCount(
  candidates: SolarPanel[],
  annualUsageKwh: number,
  target: number,
): number {
  if (candidates.length === 0) return 0;
  let cumulative = 0;
  for (let index = 0; index < candidates.length; index += 1) {
    cumulative += candidates[index]?.yearlyEnergyDcKwh ?? 0;
    if (cumulative >= annualUsageKwh * target) return index + 1;
  }
  return candidates.length;
}

export function analyseRoof(
  insights: BuildingInsights,
  annualUsageKwh: number,
  panelCount?: number,
  config?: EstimatorConfig,
  controls?: RoofControls,
): RoofAnalysis {
  const resolved = config ?? resolveConfig();
  const disabled = new Set(controls?.disabledOrientations ?? []);
  const described = describeSlopes(insights);
  const candidates = usablePanels(insights).filter((panel) => {
    const segment = insights.solarPotential.roofSegmentStats[panel.segmentIndex];
    return !disabled.has(compassBucket(segment?.azimuthDegrees ?? 0));
  });
  const requested = panelCount === undefined ? null : Math.max(0, Math.floor(panelCount));
  const recommended = recommendCount(
    candidates,
    Math.max(0, annualUsageKwh),
    resolved.savings.usageCoverTarget,
  );
  const chosenCount =
    requested === null ? recommended : Math.min(requested, candidates.length);
  const chosen = candidates.slice(0, chosenCount);
  const energyBySegment = new Map<number, { count: number; energy: number }>();
  for (const panel of chosen) {
    const current = energyBySegment.get(panel.segmentIndex) ?? { count: 0, energy: 0 };
    current.count += 1;
    current.energy += panel.yearlyEnergyDcKwh;
    energyBySegment.set(panel.segmentIndex, current);
  }

  const slopes: RoofSlope[] = described.map((slope) => {
    const used = energyBySegment.get(slope.segmentIndex);
    return {
      ...slope,
      selected: slope.usable && !disabled.has(slope.orientation),
      suggestedPanels: used?.count ?? 0,
      yearlyEnergyDcKwh: Math.round((used?.energy ?? 0) * 100) / 100,
    };
  });

  const groups = GROUP_ORDER.map((orientation) => {
    const members = slopes.filter((slope) => slope.orientation === orientation);
    if (members.length === 0) return null;
    const usable = members.some((slope) => slope.usable);
    const suggestedPanels = members.reduce((sum, slope) => sum + slope.suggestedPanels, 0);
    const primary = members.find((slope) => slope.usable) ?? members[0];
    return {
      orientation,
      label: compassLabel(orientation),
      usable,
      selected: usable && !disabled.has(orientation),
      reason: primary?.reason ?? "Faces the wrong way for panels.",
      suggestedPanels,
      maxPanels: members.reduce((sum, slope) => sum + slope.maxPanels, 0),
      yearlyEnergyDcKwh:
        Math.round(members.reduce((sum, slope) => sum + slope.yearlyEnergyDcKwh, 0) * 100) / 100,
      segmentIndexes: members.map((slope) => slope.segmentIndex),
    } satisfies OrientationGroup;
  }).filter((group): group is OrientationGroup => group !== null);

  const panelWatts =
    insights.solarPotential.panelCapacityWatts > 0
      ? insights.solarPotential.panelCapacityWatts
      : resolved.fallbackPanelWatts;
  const annualGenerationKwh =
    Math.round(chosen.reduce((sum, panel) => sum + panel.yearlyEnergyDcKwh, 0) * 100) / 100;
  const usedGroups = groups.filter((group) => group.suggestedPanels > 0);
  const offGroups = groups.filter((group) => group.usable && !group.selected);
  const unusedGroups = groups.filter((group) => !group.usable);

  const panels: SelectedPanel[] = chosen.map((panel) => {
    const segment = insights.solarPotential.roofSegmentStats[panel.segmentIndex];
    const offset = latLngToMetres(insights.center, panel.center);
    const landscape = panel.orientation === "LANDSCAPE";
    return {
      segmentIndex: panel.segmentIndex,
      orientation: compassBucket(segment?.azimuthDegrees ?? 180),
      yearlyEnergyDcKwh: panel.yearlyEnergyDcKwh,
      latitude: panel.center.latitude,
      longitude: panel.center.longitude,
      eastMetres: offset.east,
      northMetres: offset.north,
      azimuthDegrees: segment?.azimuthDegrees ?? 180,
      pitchDegrees: segment?.pitchDegrees ?? 35,
      widthMetres: landscape
        ? insights.solarPotential.panelHeightMeters
        : insights.solarPotential.panelWidthMeters,
      heightMetres: landscape
        ? insights.solarPotential.panelWidthMeters
        : insights.solarPotential.panelHeightMeters,
    };
  });

  return {
    panelCount: chosen.length,
    requestedPanelCount: requested,
    limitedByRoof: requested !== null && requested > candidates.length,
    usablePanelCount: candidates.length,
    annualGenerationKwh,
    kwp: Math.round(((chosen.length * panelWatts) / 1000) * 1000) / 1000,
    panelWatts,
    slopeCount: usedGroups.length,
    slopes,
    groups,
    usedGroups,
    offGroups,
    unusedGroups,
    panels,
    headline: headlineFor(chosen.length, usedGroups.length),
  };
}

export interface SchematicShape {
  id: string;
  kind: "panel" | "slope" | "off" | "unused";
  label: string;
  orientation: CompassOrientation;
  points: Array<{ x: number; y: number }>;
}

export interface RoofSchematic {
  viewBox: string;
  shapes: SchematicShape[];
}

/**
 * North-up schematic in a 0..100 box. Used for the roof diagram and as a
 * fallback when satellite tiles are unavailable.
 */
export function roofSchematic(analysis: RoofAnalysis): RoofSchematic {
  const points: Array<{ east: number; north: number }> = [];
  for (const slope of analysis.slopes) {
    points.push({ east: slope.centerEastMetres, north: slope.centerNorthMetres });
  }
  for (const panel of analysis.panels) {
    points.push({ east: panel.eastMetres, north: panel.northMetres });
  }
  if (points.length === 0) {
    return { viewBox: "0 0 100 100", shapes: [] };
  }
  const easts = points.map((point) => point.east);
  const norths = points.map((point) => point.north);
  const minEast = Math.min(...easts) - 3;
  const maxEast = Math.max(...easts) + 3;
  const minNorth = Math.min(...norths) - 3;
  const maxNorth = Math.max(...norths) + 3;
  const span = Math.max(maxEast - minEast, maxNorth - minNorth, 1);

  const project = (east: number, north: number) => ({
    x: ((east - minEast) / span) * 100,
    y: ((maxNorth - north) / span) * 100,
  });

  const shapes: SchematicShape[] = [];
  for (const slope of analysis.slopes) {
    const centre = project(slope.centerEastMetres, slope.centerNorthMetres);
    const kind = !slope.usable ? "unused" : slope.selected ? "slope" : "off";
    shapes.push({
      id: `slope-${slope.segmentIndex}`,
      kind,
      label: slope.label,
      orientation: slope.orientation,
      points: rectangle(centre, 14, 10, slope.azimuthDegrees),
    });
  }
  for (const [index, panel] of analysis.panels.entries()) {
    const centre = project(panel.eastMetres, panel.northMetres);
    const width = (panel.widthMetres / span) * 100;
    const height = (panel.heightMetres / span) * 100;
    shapes.push({
      id: `panel-${index}`,
      kind: "panel",
      label: panel.orientation,
      orientation: panel.orientation,
      points: rectangle(centre, Math.max(width, 2.2), Math.max(height, 1.6), panel.azimuthDegrees),
    });
  }
  return { viewBox: "0 0 100 100", shapes };
}

function rectangle(
  centre: { x: number; y: number },
  width: number,
  height: number,
  azimuthDegrees: number,
): Array<{ x: number; y: number }> {
  const radians = (azimuthDegrees * Math.PI) / 180;
  const corners = [
    { x: -width / 2, y: -height / 2 },
    { x: width / 2, y: -height / 2 },
    { x: width / 2, y: height / 2 },
    { x: -width / 2, y: height / 2 },
  ];
  return corners.map((corner) => {
    const rx = corner.x * Math.cos(radians) - corner.y * Math.sin(radians);
    const ry = corner.x * Math.sin(radians) + corner.y * Math.cos(radians);
    return { x: centre.x + rx, y: centre.y + ry };
  });
}
