import { EstimatorError } from "../errors.js";
import { redactSensitive, maskMpan } from "./mask.js";
import type { MeterType, UsageLookupInput, UsageLookupResult } from "./lookup.js";
import { assertUsageConsent } from "./lookup.js";

export interface ElectraLinkCredentials {
  /** Production host is https://api.electralink.co.uk/v1/ . A host without /v1 is accepted. */
  baseUrl: string;
  apiKey: string;
  apiPassword: string;
  /**
   * Quote Right Plus half-hourly credentials. Accepted so the server can hold
   * them, and not sent on this domestic annual-usage lookup.
   */
  hhApiKey?: string;
  hhApiPassword?: string;
}

export interface LiveUsageOptions extends ElectraLinkCredentials {
  fetchImpl?: typeof fetch;
}

export interface EncryptedMeter {
  address: string;
  /** Encrypted meter token from the postcode search. Never return or log it. */
  encryptedMpan: string;
}

const STOP_WORDS = new Set(["THE", "FLAT", "APARTMENT", "APT", "UNIT"]);

/**
 * Server-only QuoteRight annual usage call.
 * Auth is the api-key and api-password headers. The returned object has a
 * masked meter reference and nothing else from the upstream payload.
 */
export async function fetchElectraLinkUsage(
  input: UsageLookupInput,
  options: LiveUsageOptions,
): Promise<UsageLookupResult> {
  const checked = assertUsageConsent(input);
  // Half-hourly credentials are reserved and must not be attached to these requests.
  const halfHourlyHeld = Boolean(options.hhApiKey?.trim() && options.hhApiPassword?.trim());
  if (halfHourlyHeld) {
    void 0;
  }
  const apiKey = options.apiKey.trim();
  const apiPassword = options.apiPassword.trim();
  if (!options.baseUrl.trim() || !apiKey || !apiPassword) {
    throw new EstimatorError("USAGE_CONFIG", "ElectraLink credentials are not set on the server.");
  }
  const fetchImpl = options.fetchImpl ?? fetch;
  const base = quoteRightBase(options.baseUrl);
  const headers = {
    accept: "application/json",
    "api-key": apiKey,
    "api-password": apiPassword,
  };

  const searchUrl = new URL(`${base}/encmpanpostcodesearch`);
  searchUrl.searchParams.set("postcode", checked.postcode);
  const searchPayload = await getJson(fetchImpl, searchUrl, headers);
  const meters = parsePostcodeSearch(searchPayload);
  const matched = matchElectraLinkAddress(input.addressLabel, meters);
  if (!matched) {
    throw new EstimatorError(
      "USAGE_ADDRESS_MATCH",
      "We couldn't match this address to a single meter. Enter the annual kWh from a bill instead.",
    );
  }

  const usageUrl = new URL(`${base}/encmpaneacfulltpr`);
  usageUrl.searchParams.set("mpan", matched.encryptedMpan);
  const usagePayload = await getJson(fetchImpl, usageUrl, headers);
  const parsed = parseEacPayload(usagePayload);
  return {
    eacKwh: parsed.eacKwh,
    meterType: parsed.meterType,
    maskedMpan: maskMpan(parsed.mpan),
    source: "electralink_live",
    postcode: checked.postcode,
    addressLabel: input.addressLabel.trim(),
  };
}

/** Join a configured host to the v1 QuoteRight paths without doubling /v1. */
export function quoteRightBase(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (/\/v1$/i.test(trimmed)) return trimmed;
  return `${trimmed}/v1`;
}

/**
 * Fixed match: house number, or otherwise the property name, as a whole word.
 * Prefer the single shortest address that starts with that token.
 * Returns null when the match is missing or tied.
 */
export function matchElectraLinkAddress(addressLabel: string, meters: EncryptedMeter[]): EncryptedMeter | null {
  const token = addressMatchToken(addressLabel);
  if (!token) return null;
  const starters = meters.filter((meter) => addressStartsWithToken(meter.address, token));
  if (starters.length === 0) return null;
  const lengths = starters.map((meter) => normaliseAddress(meter.address).length);
  const shortest = Math.min(...lengths);
  const tied = starters.filter((meter) => normaliseAddress(meter.address).length === shortest);
  return tied.length === 1 ? tied[0] : null;
}

export function addressMatchToken(addressLabel: string): string | null {
  const tokens = normaliseAddress(addressLabel).split(" ").filter(Boolean);
  const house = tokens.find((token) => /^\d+[A-Z]?$/.test(token));
  if (house) return house;
  return tokens.find((token) => token.length > 1 && !STOP_WORDS.has(token) && !/^\d/.test(token)) ?? null;
}

function addressStartsWithToken(address: string, token: string): boolean {
  const text = normaliseAddress(address);
  return startsWithWord(text, token) || startsWithWord(text, `THE ${token}`);
}

function startsWithWord(text: string, token: string): boolean {
  return text === token || text.startsWith(`${token} `);
}

function normaliseAddress(value: string): string {
  return value
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function parsePostcodeSearch(payload: unknown): EncryptedMeter[] {
  if (!Array.isArray(payload)) {
    throw new EstimatorError("USAGE_UPSTREAM", "ElectraLink did not return an address list.");
  }
  const meters: EncryptedMeter[] = [];
  for (const item of payload) {
    if (!isRecord(item)) continue;
    const address = typeof item.address === "string" ? item.address.trim() : "";
    const encryptedMpan = typeof item.mpan === "string" ? item.mpan.trim() : "";
    if (!address || !encryptedMpan) continue;
    meters.push({ address, encryptedMpan });
  }
  return meters;
}

function parseEacPayload(payload: unknown): { eacKwh: number; meterType: MeterType; mpan: string } {
  if (!isRecord(payload)) {
    throw new EstimatorError("USAGE_UPSTREAM", "ElectraLink usage result was empty.");
  }
  const eac = readNumber(payload.total_eac);
  if (eac === undefined || eac <= 0) {
    throw new EstimatorError(
      "USAGE_NO_EAC",
      "ElectraLink did not return an annual consumption figure. Enter the kWh from a bill instead.",
    );
  }
  const mpan = typeof payload.mpan === "string" ? payload.mpan.trim() : "";
  if (!mpan) {
    throw new EstimatorError("USAGE_UPSTREAM", "ElectraLink did not return a meter reference.");
  }
  return {
    eacKwh: Math.round(eac),
    meterType: meterTypeFromTpr(payload.tpr_data, typeof payload.et === "string" ? payload.et : ""),
    mpan,
  };
}

function meterTypeFromTpr(tprData: unknown, et: string): MeterType {
  const registers = Array.isArray(tprData) ? tprData.filter(isRecord) : [];
  if (registers.length > 1) return "economy_7";
  if (/\bsmart\b/i.test(et)) return "smart";
  return "single_rate";
}

async function getJson(fetchImpl: typeof fetch, url: URL, headers: Record<string, string>): Promise<unknown> {
  let response: Response;
  try {
    response = await fetchImpl(url, { method: "GET", headers });
  } catch {
    throw new EstimatorError("USAGE_UPSTREAM", "ElectraLink did not respond.");
  }
  if (!response.ok) {
    throw new EstimatorError("USAGE_UPSTREAM", `ElectraLink returned ${response.status}.`);
  }
  try {
    return await response.json();
  } catch {
    throw new EstimatorError("USAGE_UPSTREAM", "ElectraLink returned a response we could not read.");
  }
}

function readNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
  return undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function safeUsageError(error: unknown): EstimatorError {
  if (error instanceof EstimatorError) {
    return new EstimatorError(error.code, sanitiseUsageError(error.message));
  }
  return new EstimatorError("USAGE_UPSTREAM", "ElectraLink usage lookup failed.");
}

function sanitiseUsageError(message: string): string {
  return redactSensitive(message)
    .replace(/https?:\/\/\S+/gi, "[redacted]")
    .replace(/\b(api-key|api-password|authorization)\b\s*[:=]\s*\S+/gi, "$1 [redacted]");
}
