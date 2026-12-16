import { normalisePostcode } from "../address/search.js";
import { customerCopy } from "../copy.js";
import { EstimatorError } from "../errors.js";
import { maskMpan } from "./mask.js";

export type MeterType = "smart" | "single_rate" | "economy_7";
export type UsageSource = "electralink_mock" | "electralink_live";

export interface UsageLookupInput {
  postcode: string;
  addressLabel: string;
  consent: boolean;
  email?: string;
  requireEmail?: boolean;
}

export interface UsageLookupResult {
  eacKwh: number;
  meterType: MeterType;
  maskedMpan: string;
  source: UsageSource;
  postcode: string;
  addressLabel: string;
}

interface MockReading {
  postcode: string;
  eacKwh: number;
  meterType: MeterType;
  /** Kept on the server. Callers only receive maskMpan(). */
  mpan: string;
}

/**
 * Demo readings. The full meter numbers stay in this module.
 * lookupMockUsage returns the masked form only.
 */
const MOCK_READINGS: MockReading[] = [
  { postcode: "SE12 0QA", eacKwh: 3840, meterType: "smart", mpan: "19000012344821" },
  { postcode: "ME14 4HH", eacKwh: 5280, meterType: "economy_7", mpan: "19000098761904" },
  { postcode: "ME14 5DY", eacKwh: 2460, meterType: "single_rate", mpan: "19000055557736" },
];

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const USAGE_LOOKUP_PRICE_PENCE = 114;

export function assertUsageConsent(input: UsageLookupInput): { postcode: string; email?: string } {
  if (input.consent !== true) {
    throw new EstimatorError(
      "USAGE_CONSENT",
      "Tick the consent box before we check annual electricity usage.",
    );
  }
  const postcode = normalisePostcode(input.postcode);
  if (!postcode) {
    throw new EstimatorError("USAGE_POSTCODE", "Enter the property postcode before checking usage.");
  }
  if (!input.addressLabel.trim()) {
    throw new EstimatorError("USAGE_ADDRESS", "Choose the address before checking usage.");
  }
  const requireEmail = input.requireEmail !== false;
  const email = input.email?.trim();
  if (requireEmail) {
    if (!email || !EMAIL.test(email)) {
      throw new EstimatorError(
        "USAGE_EMAIL",
        "Enter your email before we check usage. This stops a casual visit from running a paid lookup.",
      );
    }
  }
  return { postcode, email };
}

export function lookupMockUsage(input: UsageLookupInput): UsageLookupResult {
  const checked = assertUsageConsent(input);
  const reading = MOCK_READINGS.find((item) => item.postcode === checked.postcode);
  if (!reading) {
    throw new EstimatorError(
      "USAGE_NOT_IN_DEMO",
      "This demo has a sample electricity reading for SE12 0QA, ME14 4HH and ME14 5DY.",
    );
  }
  return {
    eacKwh: reading.eacKwh,
    meterType: reading.meterType,
    maskedMpan: maskMpan(reading.mpan),
    source: "electralink_mock",
    postcode: checked.postcode,
    addressLabel: input.addressLabel.trim(),
  };
}

export function usageConsentText(): string {
  return customerCopy.usageConsent;
}
