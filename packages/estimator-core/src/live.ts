import { EstimatorError } from "./errors.js";
import { parseBuildingInsights } from "./solar/parse.js";
import type { BuildingInsights, ImageryQuality } from "./solar/types.js";
export { fetchElectraLinkUsage, safeUsageError } from "./usage/liveFetch.js";
export type { ElectraLinkCredentials, LiveUsageOptions } from "./usage/liveFetch.js";
export { epcAuthorizationHeader, runSiteChecks } from "./site/lookup.js";
export type { SiteCheckEnv, SiteCheckInput, SiteCheckOptions } from "./site/lookup.js";

const DEFAULT_BASE = "https://solar.googleapis.com/v1";
const QUALITIES: ImageryQuality[] = ["HIGH", "MEDIUM", "LOW"];

export interface LiveSolarOptions {
  apiKey: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

/**
 * Server-side Google Solar API call. Pass the key in from the environment.
 * Never ship this function in a browser bundle with a key attached.
 * Tries HIGH imagery, then MEDIUM, then LOW. A 404 on every quality means
 * the roof is outside current coverage.
 */
export async function fetchClosestBuilding(
  latitude: number,
  longitude: number,
  options: LiveSolarOptions,
): Promise<BuildingInsights> {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    throw new EstimatorError("SOLAR_LOCATION", "Latitude and longitude must be numbers.");
  }
  const apiKey = options.apiKey.trim();
  if (!apiKey) {
    throw new EstimatorError("SOLAR_KEY", "GOOGLE_SOLAR_API_KEY is empty.");
  }
  const fetchImpl = options.fetchImpl ?? fetch;
  const base = (options.baseUrl ?? DEFAULT_BASE).replace(/\/$/, "");
  let lastStatus = 0;

  for (const quality of QUALITIES) {
    const url = new URL(`${base}/buildingInsights:findClosest`);
    url.searchParams.set("location.latitude", String(latitude));
    url.searchParams.set("location.longitude", String(longitude));
    url.searchParams.set("requiredQuality", quality);
    url.searchParams.set("key", apiKey);
    const response = await fetchImpl(url);
    if (response.status === 404) {
      lastStatus = 404;
      continue;
    }
    if (!response.ok) {
      throw new EstimatorError(
        "SOLAR_UPSTREAM",
        `Google Solar API returned ${response.status}.`,
      );
    }
    const json: unknown = await response.json();
    return parseBuildingInsights(json);
  }

  if (lastStatus === 404) {
    throw new EstimatorError(
      "SOLAR_NOT_FOUND",
      "Google Solar API has no building coverage for this roof yet.",
    );
  }
  throw new EstimatorError("SOLAR_UPSTREAM", "Google Solar API did not return a building.");
}

export function solarApiKeyFromEnv(
  env: Record<string, string | undefined> = process.env,
): string | undefined {
  const key = env.GOOGLE_SOLAR_API_KEY?.trim();
  return key ? key : undefined;
}
