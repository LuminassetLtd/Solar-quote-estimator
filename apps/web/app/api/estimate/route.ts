import {
  createQuote,
  parseBuildingInsights,
  resolveMockInsights,
  type BuildingInsights,
  type CompassOrientation,
  type QuoteRequest,
} from "@luminasset/estimator-core";
import { fetchClosestBuilding, solarApiKeyFromEnv } from "@luminasset/estimator-core/live";
import { EstimatorError } from "@luminasset/estimator-core";
import { errorResponse, readJson } from "@/lib/http";

/**
 * JSON quote contract for App v2 and other clients.
 * The web UI prices in the browser for instant controls. This route is the
 * same engine behind HTTP.
 */
export async function POST(request: Request) {
  const body = await readJson(request);
  if (typeof body !== "object" || body === null) {
    return errorResponse(new EstimatorError("QUOTE", "Send a JSON quote request."));
  }
  const record = body as Record<string, unknown>;

  try {
    const insights = await resolveInsights(record);
    const annualUsageKwh = record.annualUsageKwh;
    if (typeof annualUsageKwh !== "number") {
      throw new EstimatorError("USAGE", "Yearly electricity use must be a number of kWh.");
    }
    const requestQuote: QuoteRequest = {
      annualUsageKwh,
      includeBattery: Boolean(record.includeBattery),
      batteryOnly: Boolean(record.batteryOnly),
      smartOffPeak: Boolean(record.smartOffPeak),
    };
    if (insights) requestQuote.insights = insights;
    if (typeof record.panelCount === "number") requestQuote.panelCount = record.panelCount;
    if (typeof record.bedrooms === "number") requestQuote.bedrooms = record.bedrooms;
    if (typeof record.batteryKwh === "number") requestQuote.batteryKwh = record.batteryKwh;
    if (typeof record.asOf === "string") requestQuote.asOf = record.asOf;
    if (typeof record.workFromHome === "boolean") requestQuote.workFromHome = record.workFromHome;
    if (Array.isArray(record.disabledOrientations)) {
      const allowed = new Set<CompassOrientation>([
        "north",
        "north-east",
        "east",
        "south-east",
        "south",
        "south-west",
        "west",
        "north-west",
      ]);
      requestQuote.disabledOrientations = record.disabledOrientations.filter(
        (item): item is CompassOrientation => typeof item === "string" && allowed.has(item as CompassOrientation),
      );
    }
    return Response.json({ quote: createQuote(requestQuote) });
  } catch (error) {
    return errorResponse(error);
  }
}

async function resolveInsights(record: Record<string, unknown>): Promise<BuildingInsights | undefined> {
  if (typeof record.insights === "object" && record.insights !== null) {
    return parseBuildingInsights(record.insights);
  }
  if (record.batteryOnly === true && typeof record.latitude !== "number") return undefined;
  if (typeof record.latitude !== "number" || typeof record.longitude !== "number") {
    if (record.batteryOnly === true) return undefined;
    throw new EstimatorError("INSIGHTS", "Send roof insights, or a latitude and longitude.");
  }
  const apiKey = solarApiKeyFromEnv();
  if (apiKey) {
    return fetchClosestBuilding(record.latitude, record.longitude, { apiKey });
  }
  return resolveMockInsights({
    latitude: record.latitude,
    longitude: record.longitude,
    propertyId: typeof record.propertyId === "string" ? record.propertyId : null,
  }).insights;
}
