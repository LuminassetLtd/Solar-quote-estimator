import { EstimatorError, lookupMockUsage, USAGE_LOOKUP_PRICE_PENCE } from "@luminasset/estimator-core";
import { fetchElectraLinkUsage, safeUsageError } from "@luminasset/estimator-core/live";
import { errorResponse, readJson } from "@/lib/http";

/**
 * ElectraLink QuoteRight proxy. Credentials stay in the server environment.
 * The JSON body never includes a full meter number. Deploy this route in a
 * UK region. The result is passed only into the rules-based quote engine.
 */
export function GET() {
  return Response.json({
    requireEmail: requireEmailFromEnv(),
    source: liveEnabled() ? "electralink_live" : "electralink_mock",
    lookupPricePence: USAGE_LOOKUP_PRICE_PENCE,
  });
}

export async function POST(request: Request) {
  const body = await readJson(request);
  const record = typeof body === "object" && body !== null ? (body as Record<string, unknown>) : {};
  const input = {
    postcode: typeof record.postcode === "string" ? record.postcode : "",
    addressLabel: typeof record.addressLabel === "string" ? record.addressLabel : "",
    consent: record.consent === true,
    email: typeof record.email === "string" ? record.email : undefined,
    requireEmail: requireEmailFromEnv(),
  };

  try {
    if (liveEnabled()) {
      const result = await fetchElectraLinkUsage(input, {
        baseUrl: requiredEnv("ELECTRALINK_BASE"),
        apiKey: requiredEnv("ELECTRALINK_NHH_API_KEY"),
        apiPassword: requiredEnv("ELECTRALINK_NHH_PASSWORD"),
        hhApiKey: optionalEnv("ELECTRALINK_HH_API_KEY"),
        hhApiPassword: optionalEnv("ELECTRALINK_HH_PASSWORD"),
      });
      return Response.json(result);
    }
    return Response.json(lookupMockUsage(input));
  } catch (error) {
    return errorResponse(safeUsageError(error));
  }
}

function requireEmailFromEnv(): boolean {
  const raw = process.env.REQUIRE_EMAIL_BEFORE_ELECTRALINK?.trim().toLowerCase();
  if (raw === "false" || raw === "0" || raw === "no") return false;
  return true;
}

function liveEnabled(): boolean {
  return process.env.ELECTRALINK_ENABLED?.trim().toLowerCase() === "true";
}

function requiredEnv(name: string): string {
  const value = optionalEnv(name);
  if (!value) {
    throw new EstimatorError("USAGE_CONFIG", `${name} is not set on the server.`);
  }
  return value;
}

function optionalEnv(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
}
