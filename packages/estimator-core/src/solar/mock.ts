import { customerCopy } from "../copy.js";
import { offsetLatLng, pitchFactor, specificYieldKwhPerKwp } from "./geometry.js";
import { parseBuildingInsights } from "./parse.js";
import type {
  BuildingInsights,
  LatLng,
  RoofSegmentStat,
  RoofSegmentSummary,
  SolarPanel,
  SolarPanelConfig,
} from "./types.js";
import type { SolarInsightsEnvelope } from "./types.js";

export interface RoofPlaneSpec {
  azimuthDegrees: number;
  pitchDegrees: number;
  /** Plane centre relative to the pin, metres east and north. */
  centreEastM: number;
  centreNorthM: number;
  columns: number;
  rows: number;
  /** Roof area, larger than the panel grid, in square metres. */
  areaMeters2: number;
  /** Representative sunshine hours for the middle quantile. */
  sunshineHours: number;
  planeHeightAtCenterMeters: number;
}

export interface RoofProfile {
  id: string;
  name: string;
  postalCode: string;
  administrativeArea: string;
  panelWatts: number;
  panelWidthMeters: number;
  panelHeightMeters: number;
  planes: RoofPlaneSpec[];
}

export interface SampleAddress {
  id: string;
  label: string;
  postcode: string;
  latitude: number;
  longitude: number;
  profileId: string;
  bedrooms: number;
  suggestedAnnualUsageKwh: number;
}

const PANEL_GAP_M = 0.04;

/**
 * Illustrative roofs for local demo mode. Coordinates are real enough for the
 * satellite pin. The panel layout is sample geometry, not a live Solar API scan.
 */
export const ROOF_PROFILES: RoofProfile[] = [
  {
    id: "london-semi",
    name: "buildings/demo-london-semi",
    postalCode: "SE12 0QA",
    administrativeArea: "England",
    panelWatts: 450,
    panelWidthMeters: 1.134,
    panelHeightMeters: 1.762,
    planes: [
      {
        azimuthDegrees: 180,
        pitchDegrees: 35,
        centreEastM: 0,
        centreNorthM: -3.2,
        columns: 3,
        rows: 2,
        areaMeters2: 28,
        sunshineHours: 1180,
        planeHeightAtCenterMeters: 6.4,
      },
      {
        azimuthDegrees: 270,
        pitchDegrees: 32,
        centreEastM: -5.4,
        centreNorthM: -0.4,
        columns: 2,
        rows: 2,
        areaMeters2: 14,
        sunshineHours: 980,
        planeHeightAtCenterMeters: 5.2,
      },
      {
        azimuthDegrees: 0,
        pitchDegrees: 35,
        centreEastM: 0.2,
        centreNorthM: 3.4,
        columns: 3,
        rows: 2,
        areaMeters2: 28,
        sunshineHours: 540,
        planeHeightAtCenterMeters: 6.4,
      },
    ],
  },
  {
    id: "kent-detached",
    name: "buildings/demo-kent-detached",
    postalCode: "ME14 4HH",
    administrativeArea: "England",
    panelWatts: 450,
    panelWidthMeters: 1.134,
    panelHeightMeters: 1.762,
    planes: [
      {
        azimuthDegrees: 175,
        pitchDegrees: 35,
        centreEastM: 0,
        centreNorthM: -4.6,
        columns: 3,
        rows: 2,
        areaMeters2: 42,
        sunshineHours: 1200,
        planeHeightAtCenterMeters: 7.1,
      },
      {
        azimuthDegrees: 135,
        pitchDegrees: 35,
        centreEastM: 6.2,
        centreNorthM: -1.5,
        columns: 2,
        rows: 1,
        areaMeters2: 16,
        sunshineHours: 1100,
        planeHeightAtCenterMeters: 6.6,
      },
      {
        azimuthDegrees: 265,
        pitchDegrees: 35,
        centreEastM: -6.4,
        centreNorthM: -0.8,
        columns: 2,
        rows: 2,
        areaMeters2: 18,
        sunshineHours: 990,
        planeHeightAtCenterMeters: 6.2,
      },
      {
        azimuthDegrees: 355,
        pitchDegrees: 35,
        centreEastM: 0.4,
        centreNorthM: 4.8,
        columns: 4,
        rows: 2,
        areaMeters2: 40,
        sunshineHours: 520,
        planeHeightAtCenterMeters: 7.1,
      },
    ],
  },
  {
    id: "kent-terrace",
    name: "buildings/demo-kent-terrace",
    postalCode: "ME14 5DY",
    administrativeArea: "England",
    panelWatts: 450,
    panelWidthMeters: 1.134,
    panelHeightMeters: 1.762,
    planes: [
      {
        azimuthDegrees: 185,
        pitchDegrees: 40,
        centreEastM: 0,
        centreNorthM: -2.4,
        columns: 3,
        rows: 2,
        areaMeters2: 22,
        sunshineHours: 1120,
        planeHeightAtCenterMeters: 8.2,
      },
      {
        azimuthDegrees: 5,
        pitchDegrees: 40,
        centreEastM: 0,
        centreNorthM: 2.4,
        columns: 3,
        rows: 2,
        areaMeters2: 22,
        sunshineHours: 500,
        planeHeightAtCenterMeters: 8.2,
      },
    ],
  },
];

export const SAMPLE_ADDRESSES: SampleAddress[] = [
  {
    id: "coopers-lane-2",
    label: "2 Coopers Lane, London, SE12 0QA",
    postcode: "SE12 0QA",
    latitude: 51.43598,
    longitude: 0.02155,
    profileId: "london-semi",
    bedrooms: 3,
    suggestedAnnualUsageKwh: 3700,
  },
  {
    id: "coopers-lane-4",
    label: "4 Coopers Lane, London, SE12 0QA",
    postcode: "SE12 0QA",
    latitude: 51.43598,
    longitude: 0.02178,
    profileId: "london-semi",
    bedrooms: 3,
    suggestedAnnualUsageKwh: 3700,
  },
  {
    id: "coopers-lane-6",
    label: "6 Coopers Lane, London, SE12 0QA",
    postcode: "SE12 0QA",
    latitude: 51.43598,
    longitude: 0.02201,
    profileId: "london-semi",
    bedrooms: 2,
    suggestedAnnualUsageKwh: 2900,
  },
  {
    id: "bearsted-willows",
    label: "The Willows, The Street, Bearsted, Maidstone, ME14 4HH",
    postcode: "ME14 4HH",
    latitude: 51.2724,
    longitude: 0.586,
    profileId: "kent-detached",
    bedrooms: 4,
    suggestedAnnualUsageKwh: 4500,
  },
  {
    id: "bearsted-northdown",
    label: "Northdown, The Street, Bearsted, Maidstone, ME14 4HH",
    postcode: "ME14 4HH",
    latitude: 51.27225,
    longitude: 0.58568,
    profileId: "kent-detached",
    bedrooms: 4,
    suggestedAnnualUsageKwh: 4500,
  },
  {
    id: "albion-3",
    label: "3 Albion Place, Maidstone, ME14 5DY",
    postcode: "ME14 5DY",
    latitude: 51.27395,
    longitude: 0.52935,
    profileId: "kent-terrace",
    bedrooms: 2,
    suggestedAnnualUsageKwh: 2700,
  },
  {
    id: "albion-7",
    label: "7 Albion Place, Maidstone, ME14 5DY",
    postcode: "ME14 5DY",
    latitude: 51.27395,
    longitude: 0.5295,
    profileId: "kent-terrace",
    bedrooms: 3,
    suggestedAnnualUsageKwh: 3100,
  },
  {
    id: "albion-15",
    label: "15 Albion Place, Maidstone, ME14 5DY",
    postcode: "ME14 5DY",
    latitude: 51.27415,
    longitude: 0.5296,
    profileId: "kent-terrace",
    bedrooms: 2,
    suggestedAnnualUsageKwh: 2700,
  },
];

export const DEMO_POSTCODES = ["SE12 0QA", "ME14 4HH", "ME14 5DY"] as const;

function quantiles(hours: number): number[] {
  const spreads = [0.55, 0.7, 0.8, 0.88, 0.94, 1, 1.05, 1.1, 1.16, 1.22, 1.3];
  return spreads.map((spread) => Math.round(hours * spread));
}

function panelEnergyKwh(profile: RoofProfile, plane: RoofPlaneSpec): number {
  const kw = profile.panelWatts / 1000;
  const raw = kw * specificYieldKwhPerKwp(plane.azimuthDegrees) * pitchFactor(plane.pitchDegrees);
  return Math.round(raw * 100) / 100;
}

interface PlacedPanel {
  east: number;
  north: number;
  segmentIndex: number;
  yearlyEnergyDcKwh: number;
}

function placePlane(plane: RoofPlaneSpec, segmentIndex: number, energy: number, profile: RoofProfile): PlacedPanel[] {
  const acrossM = profile.panelHeightMeters;
  const upM = profile.panelWidthMeters;
  const totalAcross = plane.columns * acrossM + (plane.columns - 1) * PANEL_GAP_M;
  const totalUp = plane.rows * upM + (plane.rows - 1) * PANEL_GAP_M;
  const azimuth = (plane.azimuthDegrees * Math.PI) / 180;
  const downEast = Math.sin(azimuth);
  const downNorth = Math.cos(azimuth);
  const acrossEast = Math.cos(azimuth);
  const acrossNorth = -Math.sin(azimuth);
  const placed: PlacedPanel[] = [];

  for (let row = 0; row < plane.rows; row += 1) {
    for (let column = 0; column < plane.columns; column += 1) {
      const across = (column + 0.5) * (acrossM + PANEL_GAP_M) - totalAcross / 2;
      const down = (row + 0.5) * (upM + PANEL_GAP_M) - totalUp / 2;
      placed.push({
        east: plane.centreEastM + across * acrossEast + down * downEast,
        north: plane.centreNorthM + across * acrossNorth + down * downNorth,
        segmentIndex,
        yearlyEnergyDcKwh: energy,
      });
    }
  }
  return placed;
}

function boxFromPoints(points: LatLng[], marginDegrees = 0.00002) {
  const lats = points.map((point) => point.latitude);
  const lngs = points.map((point) => point.longitude);
  return {
    sw: {
      latitude: Math.min(...lats) - marginDegrees,
      longitude: Math.min(...lngs) - marginDegrees,
    },
    ne: {
      latitude: Math.max(...lats) + marginDegrees,
      longitude: Math.max(...lngs) + marginDegrees,
    },
  };
}

export function getRoofProfile(profileId: string): RoofProfile {
  const profile = ROOF_PROFILES.find((entry) => entry.id === profileId);
  if (!profile) {
    throw new Error(`Unknown roof profile ${profileId}.`);
  }
  return profile;
}

export function getSampleAddress(propertyId: string): SampleAddress | undefined {
  return SAMPLE_ADDRESSES.find((entry) => entry.id === propertyId);
}

/** Build a Solar API shaped payload centred on a confirmed pin. */
export function buildInsights(profile: RoofProfile, center: LatLng): BuildingInsights {
  const placedBySegment = profile.planes.map((plane, segmentIndex) =>
    placePlane(plane, segmentIndex, panelEnergyKwh(profile, plane), profile),
  );

  const segments: RoofSegmentStat[] = profile.planes.map((plane, segmentIndex) => {
    const panels = placedBySegment[segmentIndex] ?? [];
    const centres = panels.map((panel) => offsetLatLng(center, panel.east, panel.north));
    const segmentCentre = offsetLatLng(center, plane.centreEastM, plane.centreNorthM);
    const points = centres.length > 0 ? centres : [segmentCentre];
    return {
      pitchDegrees: plane.pitchDegrees,
      azimuthDegrees: plane.azimuthDegrees,
      stats: {
        areaMeters2: plane.areaMeters2,
        sunshineQuantiles: quantiles(plane.sunshineHours),
        groundAreaMeters2: Math.round(plane.areaMeters2 * Math.cos((plane.pitchDegrees * Math.PI) / 180)),
      },
      center: segmentCentre,
      boundingBox: boxFromPoints(points),
      planeHeightAtCenterMeters: plane.planeHeightAtCenterMeters,
    };
  });

  const solarPanels: SolarPanel[] = placedBySegment
    .flat()
    .map((panel) => ({
      center: offsetLatLng(center, panel.east, panel.north),
      orientation: "LANDSCAPE" as const,
      yearlyEnergyDcKwh: panel.yearlyEnergyDcKwh,
      segmentIndex: panel.segmentIndex,
    }))
    .sort(
      (a, b) =>
        b.yearlyEnergyDcKwh - a.yearlyEnergyDcKwh || a.segmentIndex - b.segmentIndex,
    );

  const solarPanelConfigs: SolarPanelConfig[] = solarPanels.map((_, index) => {
    const chosen = solarPanels.slice(0, index + 1);
    const bySegment = new Map<number, SolarPanel[]>();
    for (const panel of chosen) {
      const list = bySegment.get(panel.segmentIndex) ?? [];
      list.push(panel);
      bySegment.set(panel.segmentIndex, list);
    }
    const roofSegmentSummaries: RoofSegmentSummary[] = [...bySegment.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([segmentIndex, panels]) => {
        const segment = segments[segmentIndex];
        return {
          pitchDegrees: segment?.pitchDegrees ?? 0,
          azimuthDegrees: segment?.azimuthDegrees ?? 0,
          panelsCount: panels.length,
          yearlyEnergyDcKwh:
            Math.round(panels.reduce((sum, panel) => sum + panel.yearlyEnergyDcKwh, 0) * 100) / 100,
          segmentIndex,
        };
      });
    return {
      panelsCount: chosen.length,
      yearlyEnergyDcKwh:
        Math.round(chosen.reduce((sum, panel) => sum + panel.yearlyEnergyDcKwh, 0) * 100) / 100,
      roofSegmentSummaries,
    };
  });

  const wholeArea = segments.reduce((sum, segment) => sum + segment.stats.areaMeters2, 0);
  const maxSunshine = Math.max(...profile.planes.map((plane) => plane.sunshineHours));
  const panelArea = profile.panelWidthMeters * profile.panelHeightMeters;

  const raw = {
    name: profile.name,
    center,
    boundingBox: boxFromPoints(solarPanels.map((panel) => panel.center), 0.00004),
    imageryDate: { year: 2025, month: 6, day: 12 },
    imageryProcessedDate: { year: 2025, month: 8, day: 2 },
    postalCode: profile.postalCode,
    administrativeArea: profile.administrativeArea,
    regionCode: "GB",
    imageryQuality: "HIGH",
    solarPotential: {
      maxArrayPanelsCount: solarPanels.length,
      panelCapacityWatts: profile.panelWatts,
      panelHeightMeters: profile.panelHeightMeters,
      panelWidthMeters: profile.panelWidthMeters,
      panelLifetimeYears: 25,
      maxArrayAreaMeters2: Math.round(solarPanels.length * panelArea * 100) / 100,
      maxSunshineHoursPerYear: maxSunshine,
      carbonOffsetFactorKgPerMwh: 180,
      wholeRoofStats: {
        areaMeters2: wholeArea,
        sunshineQuantiles: quantiles(maxSunshine * 0.82),
        groundAreaMeters2: Math.round(wholeArea * 0.86),
      },
      roofSegmentStats: segments,
      solarPanels,
      solarPanelConfigs,
    },
  };

  return parseBuildingInsights(raw);
}

export function nearestSampleAddress(latitude: number, longitude: number): {
  address: SampleAddress;
  distanceMetres: number;
} {
  const origin = { latitude, longitude };
  let best = SAMPLE_ADDRESSES[0];
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const address of SAMPLE_ADDRESSES) {
    const distance = haversineSafe(origin, {
      latitude: address.latitude,
      longitude: address.longitude,
    });
    if (distance < bestDistance) {
      best = address;
      bestDistance = distance;
    }
  }
  if (!best) {
    throw new Error("No sample addresses are configured.");
  }
  return { address: best, distanceMetres: bestDistance };
}

function haversineSafe(a: LatLng, b: LatLng): number {
  const toRad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function resolveMockInsights(input: {
  latitude: number;
  longitude: number;
  propertyId?: string | null;
}): SolarInsightsEnvelope {
  const selected = input.propertyId ? getSampleAddress(input.propertyId) : undefined;
  const nearest = nearestSampleAddress(input.latitude, input.longitude);
  const address = selected ?? nearest.address;
  const profile = getRoofProfile(address.profileId);
  const insights = buildInsights(profile, {
    latitude: input.latitude,
    longitude: input.longitude,
  });
  const distance = selected
    ? haversineSafe(
        { latitude: input.latitude, longitude: input.longitude },
        { latitude: selected.latitude, longitude: selected.longitude },
      )
    : nearest.distanceMetres;

  return {
    source: "mock",
    note: customerCopy.demoMode,
    propertyId: address.id,
    addressLabel: address.label,
    bedrooms: address.bedrooms,
    suggestedAnnualUsageKwh: address.suggestedAnnualUsageKwh,
    distanceMetres: Math.round(distance),
    insights,
  };
}
