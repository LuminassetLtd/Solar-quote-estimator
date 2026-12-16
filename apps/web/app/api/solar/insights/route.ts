import { customerCopy, resolveMockInsights } from "@luminasset/estimator-core";
import { fetchClosestBuilding, solarApiKeyFromEnv } from "@luminasset/estimator-core/live";
import { errorResponse, readJson } from "@/lib/http";
import { EstimatorError } from "@luminasset/estimator-core";

export async function POST(request: Request) {
  const body = await readJson(request);
  if (typeof body !== "object" || body === null) {
    return errorResponse(new EstimatorError("SOLAR_LOCATION", "Send a latitude and longitude."));
  }
  const record = body as Record<string, unknown>;
  const latitude = record.latitude;
  const longitude = record.longitude;
  if (typeof latitude !== "number" || typeof longitude !== "number") {
    return errorResponse(new EstimatorError("SOLAR_LOCATION", "Latitude and longitude must be numbers."));
  }
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    return errorResponse(new EstimatorError("SOLAR_LOCATION", "That location is outside the map."));
  }
  const propertyId = typeof record.propertyId === "string" ? record.propertyId : null;
  const apiKey = solarApiKeyFromEnv();

  try {
    if (apiKey) {
      const insights = await fetchClosestBuilding(latitude, longitude, { apiKey });
      return Response.json({
        source: "live",
        note: customerCopy.liveMode,
        propertyId,
        addressLabel: null,
        bedrooms: 3,
        suggestedAnnualUsageKwh: 3700,
        distanceMetres: null,
        insights,
      });
    }

    return Response.json(
      resolveMockInsights({
        latitude,
        longitude,
        propertyId,
      }),
    );
  } catch (error) {
    return errorResponse(error);
  }
}
