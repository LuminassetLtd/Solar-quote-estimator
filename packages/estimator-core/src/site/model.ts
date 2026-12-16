/**
 * Deterministic desktop checks for a UK home.
 * No model calls. The route fills these objects from public registers.
 */

export const SITE_CHECK_ATTRIBUTION =
  "Sources: UK EPC Register (DLUHC), Planning Data UK, Environment Agency. Indicative desktop checks only; partner installer site survey confirms final suitability.";

export const EPC_UNCONFIGURED_NOTE =
  "EPC lookup activates automatically once EPC_API_TOKEN is set on the server";

export const FLOOD_ZONES = {
  zone1: "Zone 1 (Low risk)",
  zone2: "Zone 2 (Medium risk)",
  zone3: "Zone 3 (High risk)",
  manual: "Check manually",
} as const;

export type FloodZoneLabel = (typeof FLOOD_ZONES)[keyof typeof FLOOD_ZONES];

export interface EpcCertificate {
  currentEnergyRating: string | null;
  potentialEnergyRating: string | null;
  currentEnergyEfficiency: number | null;
  potentialEnergyEfficiency: number | null;
  propertyType: string | null;
  builtForm: string | null;
  totalFloorAreaSqm: number | null;
  roofDescription: string | null;
  mainheatDescription: string | null;
  photoSupply: string | null;
  solarPvRecorded: boolean;
  lodgementDate: string | null;
  lmkKey: string | null;
  address: string | null;
}

export interface EpcSection {
  status: "ok" | "unconfigured" | "not_found" | "unavailable";
  note: string | null;
  match: EpcCertificate | null;
  addresses: EpcCertificate[];
}

export interface HeritageSection {
  status: "ok" | "unavailable";
  inConservationArea: boolean;
  conservationAreaNames: string[];
  isListedOrNearListed: boolean;
  listedBuildingNames: string[];
  inNationalPark: boolean;
  inAonb: boolean;
  hasArticle4: boolean;
  planningNote: string;
}

export interface FloodSection {
  status: "ok" | "unavailable";
  floodZone: FloodZoneLabel;
  nearbyFloodAreas: { count: number; names: string[] };
  floodNote: string;
}

export interface SiteChecks {
  postcode: string;
  latitude: number | null;
  longitude: number | null;
  epc: EpcSection;
  heritage: HeritageSection;
  flood: FloodSection;
  attribution: string;
}

const ADDRESS_STOP = new Set(["THE", "AND", "OF", "LONDON", "UK"]);

export function emptyEpc(status: EpcSection["status"], note: string | null): EpcSection {
  return { status, note, match: null, addresses: [] };
}

export function displayedEpc(epc: EpcSection, selectedLmk: string | null): EpcCertificate | null {
  if (epc.status !== "ok") return null;
  if (selectedLmk) {
    return epc.addresses.find((item) => item.lmkKey === selectedLmk) ?? epc.match;
  }
  if (epc.match) return epc.match;
  return epc.addresses.length === 1 ? epc.addresses[0] : null;
}

/** SAP score to an A–G band, using the domestic EPC thresholds. */
export function bandFromSap(score: number | null): string | null {
  if (score === null || !Number.isFinite(score)) return null;
  if (score >= 92) return "A";
  if (score >= 81) return "B";
  if (score >= 69) return "C";
  if (score >= 55) return "D";
  if (score >= 39) return "E";
  if (score >= 21) return "F";
  return "G";
}

/** Postcode search from the GOV.UK energy performance data API. */
export function parseEpcSearch(payload: unknown): EpcCertificate[] {
  return epcRows(payload).map(parseSearchRow).filter((row) => row.address || row.lmkKey);
}

/** Fill roof, heating, solar and both ratings from one certificate payload. */
export function applyCertificateDetail(base: EpcCertificate, payload: unknown): EpcCertificate {
  const data = certificateData(payload);
  if (!data) return base;
  const currentSap = numberField(data, ["energy_rating_current", "current_energy_efficiency", "currentEnergyEfficiency"]);
  const potentialSap = numberField(data, ["energy_rating_potential", "potential_energy_efficiency", "potentialEnergyEfficiency"]);
  const photoSupply =
    stringField(data, ["photo_supply", "photo-supply", "photoSupply", "solar_photovoltaic", "solar_pv", "photovoltaic_supply"]) ??
    base.photoSupply;
  const currentBand =
    rating(stringField(data, ["current_energy_efficiency_band", "current-energy-rating", "currentEnergyEfficiencyBand"])) ??
    bandFromSap(currentSap) ??
    base.currentEnergyRating;
  const potentialBand =
    rating(stringField(data, ["potential_energy_efficiency_band", "potential-energy-rating", "potentialEnergyEfficiencyBand"])) ??
    bandFromSap(potentialSap) ??
    base.potentialEnergyRating;
  return {
    ...base,
    currentEnergyRating: currentBand,
    potentialEnergyRating: potentialBand,
    currentEnergyEfficiency: currentSap ?? base.currentEnergyEfficiency,
    potentialEnergyEfficiency: potentialSap ?? base.potentialEnergyEfficiency,
    propertyType: stringField(data, ["dwelling_type", "property_type", "property-type", "propertyType"]) ?? base.propertyType,
    builtForm: stringField(data, ["built_form", "built-form", "builtForm"]) ?? base.builtForm,
    totalFloorAreaSqm: numberField(data, ["total_floor_area", "total-floor-area", "totalFloorArea"]) ?? base.totalFloorAreaSqm,
    roofDescription: stringField(data, ["roof_description", "roof-description", "roofDescription", "roof"]) ?? base.roofDescription,
    mainheatDescription:
      stringField(data, ["mainheat_description", "mainheat-description", "main_heating_description", "mainheatDescription"]) ??
      base.mainheatDescription,
    photoSupply,
    solarPvRecorded: solarRecorded(photoSupply, data),
    lodgementDate:
      stringField(data, ["registration_date", "registrationDate", "lodgement_date", "lodgement-date"]) ?? base.lodgementDate,
    lmkKey: stringField(data, ["certificate_number", "certificateNumber", "lmk_key", "lmk-key"]) ?? base.lmkKey,
  };
}

export function matchEpcAddress(address: string, certificates: EpcCertificate[]): EpcCertificate | null {
  const query = address.trim();
  if (!query || certificates.length === 0) return null;
  let best: EpcCertificate | null = null;
  let bestScore = 0;
  for (const certificate of certificates) {
    const score = addressScore(query, certificate.address ?? "");
    if (score > bestScore) {
      best = certificate;
      bestScore = score;
    }
  }
  return bestScore >= 0.6 ? best : null;
}

export function chooseEpcMatch(address: string | undefined, certificates: EpcCertificate[]): EpcCertificate | null {
  if (certificates.length === 0) return null;
  if (address?.trim()) return matchEpcAddress(address, certificates);
  return certificates.length === 1 ? certificates[0] : null;
}

interface PlanningEntity {
  name: string;
  dataset: string;
}

export function summariseHeritage(pointEntities: unknown, nearbyListed: unknown): HeritageSection {
  const point = planningEntities(pointEntities);
  const listedNearby = planningEntities(nearbyListed).filter((item) => item.dataset === "listed-building");
  const conservation = namesFor(point, "conservation-area");
  const listed = uniqueNames([...namesFor(point, "listed-building"), ...listedNearby.map((item) => item.name)]);
  const parks = namesFor(point, "national-park");
  const aonb = namesFor(point, "area-of-outstanding-natural-beauty");
  const article4 = namesFor(point, "article-4-direction-area");
  const heritage: HeritageSection = {
    status: "ok",
    inConservationArea: conservation.length > 0,
    conservationAreaNames: conservation,
    isListedOrNearListed: listed.length > 0,
    listedBuildingNames: listed,
    inNationalPark: parks.length > 0,
    inAonb: aonb.length > 0,
    hasArticle4: article4.length > 0,
    planningNote: "",
  };
  heritage.planningNote = planningNote(heritage);
  return heritage;
}

export function unavailableHeritage(): HeritageSection {
  return {
    status: "unavailable",
    inConservationArea: false,
    conservationAreaNames: [],
    isListedOrNearListed: false,
    listedBuildingNames: [],
    inNationalPark: false,
    inAonb: false,
    hasArticle4: false,
    planningNote: "Planning designations could not be checked. Confirm conservation areas and listed buildings before installation.",
  };
}

export function summariseFlood(zoneEntities: unknown, areasPayload: unknown): FloodSection {
  const zones = planningEntities(zoneEntities);
  const floodZone = floodZoneFrom(zones);
  const names = floodAreaNames(areasPayload);
  return {
    status: "ok",
    floodZone,
    nearbyFloodAreas: { count: names.length, names },
    floodNote: floodNote(floodZone),
  };
}

export function floodWithoutZone(areasPayload: unknown | null): FloodSection {
  const names = areasPayload ? floodAreaNames(areasPayload) : [];
  return {
    status: "unavailable",
    floodZone: FLOOD_ZONES.manual,
    nearbyFloodAreas: { count: names.length, names },
    floodNote: floodNote(FLOOD_ZONES.manual),
  };
}

export function bufferPolygonWkt(latitude: number, longitude: number, metres = 30): string {
  const dLat = metres / 111_320;
  const dLng = metres / (111_320 * Math.cos((latitude * Math.PI) / 180));
  const ring = [
    [longitude - dLng, latitude - dLat],
    [longitude + dLng, latitude - dLat],
    [longitude + dLng, latitude + dLat],
    [longitude - dLng, latitude + dLat],
    [longitude - dLng, latitude - dLat],
  ];
  return `POLYGON((${ring.map(([lng, lat]) => `${lng.toFixed(6)} ${lat.toFixed(6)}`).join(", ")}))`;
}

function planningNote(heritage: HeritageSection): string {
  const found: string[] = [];
  if (heritage.inConservationArea || heritage.isListedOrNearListed) {
    found.push("Conservation area or listed building detected.");
  }
  if (heritage.inNationalPark) found.push("This location is in a national park.");
  if (heritage.inAonb) found.push("This location is in an Area of Outstanding Natural Beauty.");
  if (heritage.hasArticle4) found.push("An Article 4 direction applies here.");
  if (found.length === 0) {
    return "No conservation area or listed building constraints detected at this postcode.";
  }
  return `${found.join(" ")} Check permitted development and local planning rules before installation.`;
}

function floodNote(zone: FloodZoneLabel): string {
  if (zone === FLOOD_ZONES.zone2 || zone === FLOOD_ZONES.zone3) {
    return "Higher flood risk area. Consider mounting the inverter and battery above ground-floor flood level.";
  }
  if (zone === FLOOD_ZONES.zone1) {
    return "Flood Zone 1, a lower risk of flooding from rivers and the sea. The site survey still confirms the property.";
  }
  return "Flood zone data was not available. Check the Environment Agency flood map before installation.";
}

function floodZoneFrom(entities: PlanningEntity[]): FloodZoneLabel {
  let rank = 0;
  for (const entity of entities) {
    const text = entity.name.toLowerCase();
    if (/zone\s*3/.test(text)) rank = 3;
    else if (/zone\s*2/.test(text) && rank < 2) rank = 2;
  }
  if (rank === 3) return FLOOD_ZONES.zone3;
  if (rank === 2) return FLOOD_ZONES.zone2;
  if (entities.length === 0) return FLOOD_ZONES.zone1;
  return FLOOD_ZONES.manual;
}

function floodAreaNames(payload: unknown): string[] {
  if (!isRecord(payload) || !Array.isArray(payload.items)) return [];
  const names: string[] = [];
  for (const item of payload.items) {
    if (!isRecord(item)) continue;
    const label = stringField(item, ["label", "description", "eaAreaName"]);
    if (label) names.push(label);
  }
  return uniqueNames(names).slice(0, 8);
}

function epcRows(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) return payload.filter(isRecord);
  if (!isRecord(payload)) return [];
  const rows = payload.data ?? payload.rows ?? payload.results;
  if (!Array.isArray(rows)) return [];
  return rows.filter(isRecord);
}

function certificateData(payload: unknown): Record<string, unknown> | null {
  if (!isRecord(payload)) return null;
  if (isRecord(payload.data)) return payload.data;
  if (typeof payload.energy_rating_current === "number" || typeof payload.energy_rating_potential === "number") return payload;
  return null;
}

function parseSearchRow(row: Record<string, unknown>): EpcCertificate {
  const address = searchAddress(row);
  return {
    currentEnergyRating: rating(stringField(row, ["currentEnergyEfficiencyBand", "current_energy_efficiency_band"])),
    potentialEnergyRating: null,
    currentEnergyEfficiency: null,
    potentialEnergyEfficiency: null,
    propertyType: null,
    builtForm: null,
    totalFloorAreaSqm: null,
    roofDescription: null,
    mainheatDescription: null,
    photoSupply: null,
    solarPvRecorded: false,
    lodgementDate: stringField(row, ["registrationDate", "registration_date"]),
    lmkKey: stringField(row, ["certificateNumber", "certificate_number"]),
    address,
  };
}

function searchAddress(row: Record<string, unknown>): string | null {
  const parts = ["addressLine1", "addressLine2", "addressLine3", "addressLine4", "postTown", "postcode"]
    .map((key) => stringField(row, [key]))
    .filter((part): part is string => Boolean(part));
  return parts.length > 0 ? parts.join(", ") : stringField(row, ["address"]);
}

function solarRecorded(photoSupply: string | null, data: Record<string, unknown>): boolean {
  if (solarPvRecorded(photoSupply)) return true;
  const flag = stringField(data, ["solar_water_heating_flag", "photovoltaic_supply"]);
  return solarPvRecorded(flag);
}

function solarPvRecorded(photoSupply: string | null): boolean {
  if (!photoSupply) return false;
  const text = photoSupply.trim().toLowerCase();
  if (!text || text === "0" || text === "no" || text === "none" || text === "n/a" || text === "not recorded") return false;
  const asNumber = Number(text);
  if (Number.isFinite(asNumber)) return asNumber > 0;
  return true;
}

function rating(value: string | null): string | null {
  if (!value) return null;
  const letter = value.trim().toUpperCase().slice(0, 1);
  return letter >= "A" && letter <= "G" ? letter : null;
}

function addressScore(query: string, candidate: string): number {
  const queryTokens = addressTokens(query);
  const candidateTokens = addressTokens(candidate);
  if (queryTokens.length === 0 || candidateTokens.length === 0) return 0;
  const queryNumber = queryTokens.find((token) => /^\d+[A-Z]?$/.test(token));
  const candidateNumber = candidateTokens.find((token) => /^\d+[A-Z]?$/.test(token));
  if (queryNumber && candidateNumber && queryNumber !== candidateNumber) return 0;
  const candidateSet = new Set(candidateTokens);
  const hits = queryTokens.filter((token) => candidateSet.has(token)).length;
  return hits / queryTokens.length;
}

function addressTokens(value: string): string[] {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .split(" ")
    .filter((token) => token.length > 0 && !ADDRESS_STOP.has(token));
}

function planningEntities(payload: unknown): PlanningEntity[] {
  const rows = Array.isArray(payload)
    ? payload
    : isRecord(payload) && Array.isArray(payload.entities)
      ? payload.entities
      : [];
  const entities: PlanningEntity[] = [];
  for (const row of rows) {
    if (!isRecord(row)) continue;
    const dataset = stringField(row, ["dataset"]);
    const name = stringField(row, ["name", "reference"]) ?? "";
    if (!dataset) continue;
    entities.push({ dataset, name });
  }
  return entities;
}

function namesFor(entities: PlanningEntity[], dataset: string): string[] {
  return uniqueNames(entities.filter((item) => item.dataset === dataset).map((item) => item.name));
}

function uniqueNames(names: string[]): string[] {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const name of names) {
    const trimmed = name.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(trimmed);
  }
  return unique;
}

function stringField(row: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = row[key];
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return null;
}

function numberField(row: Record<string, unknown>, keys: string[]): number | null {
  const raw = stringField(row, keys);
  if (raw === null) return null;
  const value = Number(raw);
  return Number.isFinite(value) ? Math.round(value * 10) / 10 : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
