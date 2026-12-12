import { DEMO_POSTCODES, SAMPLE_ADDRESSES, type SampleAddress } from "../solar/mock.js";

export interface AddressRecord {
  id: string;
  label: string;
  postcode: string;
  latitude: number;
  longitude: number;
  bedrooms: number;
  suggestedAnnualUsageKwh: number;
}

export interface AddressSearchResult {
  query: string;
  normalisedPostcode: string | null;
  addresses: AddressRecord[];
  demoPostcodes: string[];
}

const POSTCODE_BODY = /^([A-Z]{1,2}\d[A-Z\d]?)[\s]*(\d[A-Z]{2})$/;
const OUTWARD_CODE = /^[A-Z]{1,2}\d[A-Z\d]?$/;

/** Insert the conventional space. Returns null when the text is not a UK postcode. */
export function normalisePostcode(input: string): string | null {
  const compact = input.trim().toUpperCase().replace(/\s+/g, "");
  const match = POSTCODE_BODY.exec(compact);
  if (!match) return null;
  return `${match[1]} ${match[2]}`;
}

function toRecord(address: SampleAddress): AddressRecord {
  return {
    id: address.id,
    label: address.label,
    postcode: address.postcode,
    latitude: address.latitude,
    longitude: address.longitude,
    bedrooms: address.bedrooms,
    suggestedAnnualUsageKwh: address.suggestedAnnualUsageKwh,
  };
}

/**
 * Demo address book. Hotshot Labs can replace this with their own provider
 * (Ideal Postcodes, OS Places, or the app's existing address lookup) as long
 * as the response matches `AddressSearchResult`.
 */
export function searchAddresses(query: string): AddressSearchResult {
  const trimmed = query.trim();
  const normalised = normalisePostcode(trimmed);
  const compact = trimmed.toUpperCase().replace(/\s+/g, "");
  const needle = trimmed.toLowerCase();

  const matches = SAMPLE_ADDRESSES.filter((address) => {
    if (normalised && address.postcode === normalised) return true;
    if (!normalised && OUTWARD_CODE.test(compact) && address.postcode.startsWith(`${compact} `)) {
      return true;
    }
    if (needle.length >= 3 && address.label.toLowerCase().includes(needle)) return true;
    return false;
  });

  const unique = new Map<string, SampleAddress>();
  for (const address of matches) unique.set(address.id, address);

  return {
    query: trimmed,
    normalisedPostcode: normalised,
    addresses: [...unique.values()].map(toRecord),
    demoPostcodes: [...DEMO_POSTCODES],
  };
}

export function typicalUsageForBedrooms(bedrooms: number): number {
  if (bedrooms <= 1) return 1800;
  if (bedrooms === 2) return 2700;
  if (bedrooms === 3) return 3700;
  if (bedrooms === 4) return 4500;
  return 5200;
}
