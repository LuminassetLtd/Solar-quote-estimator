import { EstimatorError } from "../errors.js";
import { redactSensitive, maskMpan } from "./mask.js";
import type { MeterType, UsageLookupInput, UsageLookupResult } from "./lookup.js";
import { assertUsageConsent } from "./lookup.js";

export interface ElectraLinkCredentials {
  apiUrl: string;
  clientId: string;
  clientSecret: string;
  tokenPath?: string;
  eacPath?: string;
}

export interface LiveUsageOptions extends ElectraLinkCredentials {
  fetchImpl?: typeof fetch;
}

/**
 * Server-only QuoteRight call. The returned object has a masked meter
 * reference and nothing else from the upstream payload. Do not log the
 * response body: it can contain a full meter number.
 */
export async function fetchElectraLinkUsage(
  input: UsageLookupInput,
  options: LiveUsageOptions,
): Promise<UsageLookupResult> {
  const checked = assertUsageConsent(input);
  const fetchImpl = options.fetchImpl ?? fetch;
  const base = options.apiUrl.replace(/\/$/, "");
  const tokenPath = options.tokenPath ?? "/oauth/token";
  const eacPath = options.eacPath ?? "/quoteright/v1/consumption";

  let accessToken: string;
  try {
    accessToken = await requestToken(fetchImpl, `${base}${tokenPath}`, options.clientId, options.clientSecret);
  } catch (error) {
    if (error instanceof EstimatorError) throw error;
    throw new EstimatorError("USAGE_UPSTREAM", "ElectraLink did not accept the server credentials.");
  }

  const response = await fetchImpl(`${base}${eacPath}`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      postcode: checked.postcode,
      address: input.addressLabel.trim(),
    }),
  });

  if (!response.ok) {
    throw new EstimatorError("USAGE_UPSTREAM", `ElectraLink returned ${response.status}.`);
  }

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    throw new EstimatorError("USAGE_UPSTREAM", "ElectraLink returned a response we could not read.");
  }

  const parsed = parseUsagePayload(payload);
  return {
    eacKwh: parsed.eacKwh,
    meterType: parsed.meterType,
    maskedMpan: maskMpan(parsed.mpan),
    source: "electralink_live",
    postcode: checked.postcode,
    addressLabel: input.addressLabel.trim(),
  };
}

async function requestToken(
  fetchImpl: typeof fetch,
  url: string,
  clientId: string,
  clientSecret: string,
): Promise<string> {
  const response = await fetchImpl(url, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      client_id: clientId,
      client_secret: clientSecret,
    }),
  });
  if (!response.ok) {
    throw new EstimatorError("USAGE_UPSTREAM", `ElectraLink token request returned ${response.status}.`);
  }
  const payload: unknown = await response.json();
  if (!isRecord(payload) || typeof payload.access_token !== "string" || payload.access_token.length === 0) {
    throw new EstimatorError("USAGE_UPSTREAM", "ElectraLink did not return an access token.");
  }
  return payload.access_token;
}

function parseUsagePayload(payload: unknown): { eacKwh: number; meterType: MeterType; mpan: string } {
  if (!isRecord(payload)) {
    throw new EstimatorError("USAGE_UPSTREAM", "ElectraLink usage result was empty.");
  }
  const eac = firstNumber(payload, ["eac_kwh", "eacKwh", "eac", "estimated_annual_consumption"]);
  const mpan = firstString(payload, ["mpan", "MPAN", "meter_point"]);
  const meterRaw = firstString(payload, ["meter_type", "meterType", "profile"]) ?? "smart";
  if (eac === undefined || eac <= 0) {
    throw new EstimatorError("USAGE_UPSTREAM", "ElectraLink did not return an annual consumption figure.");
  }
  if (!mpan) {
    throw new EstimatorError("USAGE_UPSTREAM", "ElectraLink did not return a meter reference.");
  }
  return { eacKwh: Math.round(eac), meterType: normaliseMeterType(meterRaw), mpan };
}

function normaliseMeterType(value: string): MeterType {
  const text = value.toLowerCase().replace(/[\s-]+/g, "_");
  if (text.includes("economy") || text === "e7" || text === "economy_7") return "economy_7";
  if (text.includes("single")) return "single_rate";
  return "smart";
}

function firstNumber(record: Record<string, unknown>, keys: string[]): number | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  }
  return undefined;
}

function firstString(record: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function safeUsageError(error: unknown): EstimatorError {
  if (error instanceof EstimatorError) {
    return new EstimatorError(error.code, redactSensitive(error.message));
  }
  return new EstimatorError("USAGE_UPSTREAM", "ElectraLink usage lookup failed.");
}
