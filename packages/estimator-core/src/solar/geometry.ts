import type { LatLng } from "./types.js";

const METRES_PER_DEGREE_LAT = 111_320;

export function metresPerDegreeLng(latitude: number): number {
  return METRES_PER_DEGREE_LAT * Math.cos((latitude * Math.PI) / 180);
}

export function offsetLatLng(
  origin: LatLng,
  eastMetres: number,
  northMetres: number,
): LatLng {
  return {
    latitude: origin.latitude + northMetres / METRES_PER_DEGREE_LAT,
    longitude: origin.longitude + eastMetres / metresPerDegreeLng(origin.latitude),
  };
}

export function latLngToMetres(origin: LatLng, point: LatLng): { east: number; north: number } {
  return {
    north: (point.latitude - origin.latitude) * METRES_PER_DEGREE_LAT,
    east: (point.longitude - origin.longitude) * metresPerDegreeLng(origin.latitude),
  };
}

/** Web mercator metres-per-pixel, used to draw panels on a slippy map. */
export function metresPerPixel(latitude: number, zoom: number): number {
  return (156543.03392 * Math.cos((latitude * Math.PI) / 180)) / 2 ** zoom;
}

export function haversineMetres(a: LatLng, b: LatLng): number {
  const toRad = (degrees: number) => (degrees * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function specificYieldKwhPerKwp(azimuthDegrees: number): number {
  const compass = compassBucket(azimuthDegrees);
  switch (compass) {
    case "south":
      return 1020;
    case "south-east":
    case "south-west":
      return 960;
    case "east":
    case "west":
      return 820;
    case "north-east":
    case "north-west":
      return 620;
    case "north":
      return 480;
  }
}

export function pitchFactor(pitchDegrees: number): number {
  const delta = Math.abs(pitchDegrees - 35);
  return Math.max(0.75, 1 - delta * 0.008);
}

export type CompassOrientation =
  | "north"
  | "north-east"
  | "east"
  | "south-east"
  | "south"
  | "south-west"
  | "west"
  | "north-west";

const SECTORS: Array<{ id: CompassOrientation; start: number; end: number }> = [
  { id: "north", start: 337.5, end: 360 },
  { id: "north", start: 0, end: 22.5 },
  { id: "north-east", start: 22.5, end: 67.5 },
  { id: "east", start: 67.5, end: 112.5 },
  { id: "south-east", start: 112.5, end: 157.5 },
  { id: "south", start: 157.5, end: 202.5 },
  { id: "south-west", start: 202.5, end: 247.5 },
  { id: "west", start: 247.5, end: 292.5 },
  { id: "north-west", start: 292.5, end: 337.5 },
];

export function normaliseAzimuth(azimuthDegrees: number): number {
  const wrapped = azimuthDegrees % 360;
  return wrapped < 0 ? wrapped + 360 : wrapped;
}

/** Eight-point compass. Each sector is 45 degrees, centred on the named direction. */
export function compassBucket(azimuthDegrees: number): CompassOrientation {
  const azimuth = normaliseAzimuth(azimuthDegrees);
  const sector = SECTORS.find((entry) => azimuth >= entry.start && azimuth < entry.end);
  return sector?.id ?? "north";
}

export function compassLabel(orientation: CompassOrientation): string {
  switch (orientation) {
    case "north":
      return "North";
    case "north-east":
      return "North-east";
    case "east":
      return "East";
    case "south-east":
      return "South-east";
    case "south":
      return "South";
    case "south-west":
      return "South-west";
    case "west":
      return "West";
    case "north-west":
      return "North-west";
  }
}

export function orientationFacesSun(orientation: CompassOrientation): boolean {
  return (
    orientation === "east" ||
    orientation === "south-east" ||
    orientation === "south" ||
    orientation === "south-west" ||
    orientation === "west"
  );
}

export function slopeReason(orientation: CompassOrientation, shaded: boolean): string {
  if (!orientationFacesSun(orientation)) {
    return "Faces the wrong way for panels.";
  }
  if (shaded) return "Too shaded for a worthwhile return.";
  switch (orientation) {
    case "south":
      return "Strong all-day generation.";
    case "south-east":
      return "Strong from the morning into early afternoon.";
    case "south-west":
      return "Strong from late morning into the evening.";
    case "east":
      return "Good morning generation.";
    case "west":
      return "Good afternoon generation.";
    default:
      return "Faces the wrong way for panels.";
  }
}
