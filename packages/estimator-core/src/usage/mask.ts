import { EstimatorError } from "../errors.js";

/** Last four digits only, for the screen and the printed summary. */
export function maskMpan(mpan: string): string {
  const digits = mpan.replace(/\D/g, "");
  if (digits.length < 4) {
    throw new EstimatorError("MPAN_MASK", "A usage result did not include a usable meter reference.");
  }
  return `•••• •••• ${digits.slice(-4)}`;
}

export function meterEnding(maskedOrRaw: string): string {
  const digits = maskedOrRaw.replace(/\D/g, "");
  return digits.slice(-4);
}

/** Homeowner line. It never includes more than the last four digits. */
export function verifiedUsageLabel(maskedOrRaw: string): string {
  return `Verified annual usage (meter ending ${meterEnding(maskedOrRaw)})`;
}

/** Strip long digit runs so logs and errors cannot carry a full meter number. */
export function redactSensitive(text: string): string {
  return text.replace(/\d{8,}/g, "[redacted]");
}
