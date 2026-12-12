import { EstimatorError } from "./errors.js";

export type LeadKind = "save-estimate" | "site-survey" | "quote-check";

export interface LeadEstimateSummary {
  panelCount: number;
  batteryKwh: number | null;
  centralIncVatPounds: number;
  annualUsageKwh: number;
  mode: "solar" | "battery-only";
}

export interface LeadRequest {
  kind: LeadKind;
  email: string;
  name?: string;
  phone?: string;
  postcode?: string;
  addressLabel?: string;
  preferredTime?: string;
  quotedPricePounds?: number;
  notes?: string;
  estimate?: LeadEstimateSummary;
}

export interface ValidatedLead extends LeadRequest {
  email: string;
  receivedAt: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function optionalText(value: unknown, field: string, max: number): string | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value !== "string") {
    throw new EstimatorError("LEAD", `${field} must be text.`);
  }
  const trimmed = value.trim();
  if (trimmed.length > max) {
    throw new EstimatorError("LEAD", `${field} is too long.`);
  }
  return trimmed;
}

export function validateLead(raw: unknown, now = new Date()): ValidatedLead {
  if (typeof raw !== "object" || raw === null) {
    throw new EstimatorError("LEAD", "Lead body must be an object.");
  }
  const body = raw as Record<string, unknown>;
  const kind = body.kind;
  if (kind !== "save-estimate" && kind !== "site-survey" && kind !== "quote-check") {
    throw new EstimatorError("LEAD", "Lead kind is not recognised.");
  }
  if (typeof body.email !== "string" || !EMAIL.test(body.email.trim())) {
    throw new EstimatorError("LEAD", "Enter a valid email address.");
  }
  const name = optionalText(body.name, "Name", 120);
  const phone = optionalText(body.phone, "Phone", 40);
  if (kind === "site-survey") {
    if (!name) throw new EstimatorError("LEAD", "Enter your name so we can book the survey.");
    if (!phone) throw new EstimatorError("LEAD", "Enter a phone number so we can confirm the survey.");
  }
  if (kind === "quote-check" && !name) {
    throw new EstimatorError("LEAD", "Enter your name so we can return the quote check.");
  }

  let quotedPricePounds: number | undefined;
  if (body.quotedPricePounds !== undefined && body.quotedPricePounds !== null && body.quotedPricePounds !== "") {
    if (typeof body.quotedPricePounds !== "number" || !Number.isFinite(body.quotedPricePounds) || body.quotedPricePounds < 0) {
      throw new EstimatorError("LEAD", "Quoted price must be a number of pounds.");
    }
    quotedPricePounds = Math.round(body.quotedPricePounds);
  }

  let estimate: LeadEstimateSummary | undefined;
  if (body.estimate !== undefined) {
    if (typeof body.estimate !== "object" || body.estimate === null) {
      throw new EstimatorError("LEAD", "Estimate summary must be an object.");
    }
    const summary = body.estimate as Record<string, unknown>;
    if (summary.mode !== "solar" && summary.mode !== "battery-only") {
      throw new EstimatorError("LEAD", "Estimate mode is not recognised.");
    }
    const panelCount = summary.panelCount;
    const central = summary.centralIncVatPounds;
    const usage = summary.annualUsageKwh;
    if (typeof panelCount !== "number" || typeof central !== "number" || typeof usage !== "number") {
      throw new EstimatorError("LEAD", "Estimate summary is incomplete.");
    }
    const batteryKwh = summary.batteryKwh;
    estimate = {
      panelCount,
      batteryKwh: typeof batteryKwh === "number" ? batteryKwh : null,
      centralIncVatPounds: central,
      annualUsageKwh: usage,
      mode: summary.mode,
    };
  }

  return {
    kind,
    email: body.email.trim(),
    name,
    phone,
    postcode: optionalText(body.postcode, "Postcode", 12),
    addressLabel: optionalText(body.addressLabel, "Address", 180),
    preferredTime: optionalText(body.preferredTime, "Preferred time", 160),
    notes: optionalText(body.notes, "Notes", 2000),
    quotedPricePounds,
    estimate,
    receivedAt: now.toISOString(),
  };
}
