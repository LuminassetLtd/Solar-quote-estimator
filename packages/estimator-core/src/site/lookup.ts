import { normalisePostcode } from "../address/search.js";
import { EstimatorError } from "../errors.js";
import {
  EPC_UNCONFIGURED_NOTE,
  SITE_CHECK_ATTRIBUTION,
  bufferPolygonWkt,
  chooseEpcMatch,
  emptyEpc,
  floodWithoutZone,
  applyCertificateDetail,
  parseEpcSearch,
  summariseFlood,
  summariseHeritage,
  unavailableHeritage,
  type EpcSection,
  type FloodSection,
  type HeritageSection,
  type SiteChecks,
} from "./model.js";

const TIMEOUT_MS = 6_000;
const PLANNING_DATASETS = [
  "conservation-area",
  "listed-building",
  "area-of-outstanding-natural-beauty",
  "national-park",
  "article-4-direction-area",
] as const;

const EPC_API = "https://api.get-energy-performance-data.communities.gov.uk";

export interface SiteCheckInput {
  postcode: string;
  address?: string;
  /** GOV.UK certificate number when the homeowner has picked one result. */
  certificateNumber?: string;
  latitude?: number | null;
  longitude?: number | null;
}

export interface SiteCheckEnv {
  EPC_API_TOKEN?: string;
}

export interface SiteCheckOptions {
  fetchImpl?: typeof fetch;
  env?: SiteCheckEnv;
  timeoutMs?: number;
}

/**
 * Server-only. Each register is isolated, so one slow or missing source
 * still leaves the other checks in the response. The EPC token never
 * leaves this function.
 */
export async function runSiteChecks(input: SiteCheckInput, options: SiteCheckOptions = {}): Promise<SiteChecks> {
  const postcode = normalisePostcode(input.postcode);
  if (!postcode) {
    throw new EstimatorError("SITE_POSTCODE", "Enter a full UK postcode before running site checks.");
  }
  const fetchImpl = options.fetchImpl ?? fetch;
  const timeoutMs = options.timeoutMs ?? TIMEOUT_MS;
  const env = options.env ?? process.env;
  const provided = finitePair(input.latitude, input.longitude);
  const geocoded = provided ?? (await geocodePostcode(fetchImpl, postcode, timeoutMs));

  const [epc, heritage, flood] = await Promise.all([
    loadEpc(fetchImpl, postcode, input.address, input.certificateNumber, env, timeoutMs),
    geocoded ? loadHeritage(fetchImpl, geocoded.latitude, geocoded.longitude, timeoutMs) : Promise.resolve(unavailableHeritage()),
    geocoded ? loadFlood(fetchImpl, geocoded.latitude, geocoded.longitude, timeoutMs) : Promise.resolve(floodWithoutZone(null)),
  ]);

  return {
    postcode,
    latitude: geocoded?.latitude ?? null,
    longitude: geocoded?.longitude ?? null,
    epc,
    heritage,
    flood,
    attribution: SITE_CHECK_ATTRIBUTION,
  };
}

/** Bearer credential for the GOV.UK energy performance API. Null when unset. */
export function epcAuthorizationHeader(env: SiteCheckEnv): string | null {
  const token = env.EPC_API_TOKEN?.trim();
  if (!token) return null;
  return `Bearer ${token}`;
}

async function loadEpc(
  fetchImpl: typeof fetch,
  postcode: string,
  address: string | undefined,
  certificateNumber: string | undefined,
  env: SiteCheckEnv,
  timeoutMs: number,
): Promise<EpcSection> {
  const authorization = epcAuthorizationHeader(env);
  if (!authorization) return emptyEpc("unconfigured", EPC_UNCONFIGURED_NOTE);
  const headers = {
    accept: "application/json",
    authorization,
    "user-agent": "LuminAsset-SiteChecks/1.0",
  };
  try {
    const searchUrl = new URL(`${EPC_API}/api/domestic/search`);
    searchUrl.searchParams.set("postcode", postcode);
    const payload = await fetchEpcJson(fetchImpl, searchUrl, timeoutMs, headers);
    const addresses = parseEpcSearch(payload);
    if (addresses.length === 0) return emptyEpc("not_found", "No domestic EPC was found for this postcode.");
    const picked =
      (certificateNumber ? addresses.find((item) => item.lmkKey === certificateNumber) : undefined) ??
      chooseEpcMatch(address, addresses);
    const match = picked?.lmkKey ? await withCertificateDetail(fetchImpl, picked, headers, timeoutMs) : picked;
    const filled = match
      ? addresses.map((item) => (item.lmkKey && item.lmkKey === match.lmkKey ? match : item))
      : addresses;
    return {
      status: "ok",
      note: address?.trim() || certificateNumber ? null : filled.length > 1 ? "Several EPCs match this postcode. Choose the address." : null,
      match: match ?? null,
      addresses: filled,
    };
  } catch {
    return emptyEpc("unavailable", "The EPC register did not respond.");
  }
}

async function withCertificateDetail(
  fetchImpl: typeof fetch,
  certificate: NonNullable<ReturnType<typeof chooseEpcMatch>>,
  headers: Record<string, string>,
  timeoutMs: number,
) {
  if (!certificate.lmkKey) return certificate;
  try {
    const url = new URL(`${EPC_API}/api/certificate`);
    url.searchParams.set("certificate_number", certificate.lmkKey);
    const payload = await fetchEpcJson(fetchImpl, url, timeoutMs, headers);
    return applyCertificateDetail(certificate, payload);
  } catch {
    return certificate;
  }
}

async function loadHeritage(
  fetchImpl: typeof fetch,
  latitude: number,
  longitude: number,
  timeoutMs: number,
): Promise<HeritageSection> {
  const pointUrl = planningUrl(`POINT(${longitude} ${latitude})`, [...PLANNING_DATASETS], 50);
  const listedUrl = planningUrl(bufferPolygonWkt(latitude, longitude, 30), ["listed-building"], 20);
  const [point, listed] = await Promise.allSettled([
    fetchJson(fetchImpl, pointUrl, timeoutMs),
    fetchJson(fetchImpl, listedUrl, timeoutMs),
  ]);
  if (point.status === "rejected") return unavailableHeritage();
  return summariseHeritage(point.value, listed.status === "fulfilled" ? listed.value : { entities: [] });
}

async function loadFlood(
  fetchImpl: typeof fetch,
  latitude: number,
  longitude: number,
  timeoutMs: number,
): Promise<FloodSection> {
  const zoneUrl = planningUrl(`POINT(${longitude} ${latitude})`, ["flood-risk-zone"], 20);
  const areaUrl = new URL("https://environment.data.gov.uk/flood-monitoring/id/floodAreas");
  areaUrl.searchParams.set("lat", String(latitude));
  areaUrl.searchParams.set("long", String(longitude));
  areaUrl.searchParams.set("dist", "0.5");

  const [zones, areas] = await Promise.allSettled([
    fetchJson(fetchImpl, zoneUrl, timeoutMs),
    fetchJson(fetchImpl, areaUrl, timeoutMs),
  ]);
  if (zones.status === "rejected") {
    return floodWithoutZone(areas.status === "fulfilled" ? areas.value : null);
  }
  if (areas.status === "rejected") {
    return summariseFlood(zones.value, { items: [] });
  }
  return summariseFlood(zones.value, areas.value);
}

async function geocodePostcode(
  fetchImpl: typeof fetch,
  postcode: string,
  timeoutMs: number,
): Promise<{ latitude: number; longitude: number } | null> {
  try {
    const compact = postcode.replace(/\s+/g, "");
    const payload = await fetchJson(fetchImpl, new URL(`https://api.postcodes.io/postcodes/${encodeURIComponent(compact)}`), timeoutMs);
    if (!isRecord(payload) || !isRecord(payload.result)) return null;
    const latitude = payload.result.latitude;
    const longitude = payload.result.longitude;
    if (typeof latitude !== "number" || typeof longitude !== "number") return null;
    return { latitude, longitude };
  } catch {
    return null;
  }
}

function planningUrl(geometry: string, datasets: string[], limit: number): URL {
  const url = new URL("https://www.planning.data.gov.uk/entity.json");
  url.searchParams.set("geometry", geometry);
  url.searchParams.set("geometry_relation", "intersects");
  for (const dataset of datasets) url.searchParams.append("dataset", dataset);
  url.searchParams.set("limit", String(limit));
  return url;
}

async function fetchEpcJson(
  fetchImpl: typeof fetch,
  url: URL,
  timeoutMs: number,
  headers: Record<string, string>,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchImpl(url, {
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    console.error("[site-checks] EPC fetch failed", { status: null });
    throw new Error("EPC register did not respond.");
  }
  if (!response.ok) {
    console.error("[site-checks] EPC fetch failed", { status: response.status });
    throw new Error(`EPC register returned ${response.status}.`);
  }
  try {
    return await response.json();
  } catch {
    console.error("[site-checks] EPC fetch failed", { status: response.status });
    throw new Error("EPC register returned a response we could not read.");
  }
}

async function fetchJson(
  fetchImpl: typeof fetch,
  url: URL,
  timeoutMs: number,
  headers?: Record<string, string>,
): Promise<unknown> {
  const response = await fetchImpl(url, {
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    throw new Error(`Site check returned ${response.status}.`);
  }
  return response.json();
}

function finitePair(
  latitude: number | null | undefined,
  longitude: number | null | undefined,
): { latitude: number; longitude: number } | null {
  if (typeof latitude !== "number" || typeof longitude !== "number") return null;
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  return { latitude, longitude };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
