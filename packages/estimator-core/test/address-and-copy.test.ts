import { describe, expect, it } from "vitest";
import { normalisePostcode, searchAddresses, typicalUsageForBedrooms } from "../src/address/search.js";
import {
  customerCopy,
  FORBIDDEN_CUSTOMER_TERMS,
  ILLUSTRATIVE_BATTERY_BRANDS,
  ILLUSTRATIVE_PANEL_BRANDS,
} from "../src/copy.js";
import { EstimatorError } from "../src/errors.js";
import { validateLead } from "../src/leads.js";
import { createQuote } from "../src/pricing/quote.js";
import { resolveMockInsights } from "../src/solar/mock.js";

describe("address search", () => {
  it("normalises a UK postcode and returns 2 Coopers Lane", () => {
    expect(normalisePostcode("se120qa")).toBe("SE12 0QA");
    expect(normalisePostcode("not a postcode")).toBeNull();
    const result = searchAddresses("SE12 0QA");
    expect(result.addresses.map((address) => address.label)).toContain(
      "2 Coopers Lane, London, SE12 0QA",
    );
    expect(result.normalisedPostcode).toBe("SE12 0QA");
  });

  it("matches an outward code and a street name", () => {
    expect(searchAddresses("ME14").addresses.length).toBeGreaterThanOrEqual(4);
    expect(searchAddresses("albion place").addresses.every((address) => address.label.includes("Albion"))).toBe(
      true,
    );
  });

  it("offers typical yearly use by bedrooms", () => {
    expect(typicalUsageForBedrooms(1)).toBe(1800);
    expect(typicalUsageForBedrooms(3)).toBe(3700);
    expect(typicalUsageForBedrooms(6)).toBe(5200);
  });
});

describe("customer wording", () => {
  it("keeps forbidden names and em dashes out of homeowner copy", () => {
    const text = [
      ...Object.values(customerCopy),
      ...ILLUSTRATIVE_PANEL_BRANDS,
      ...ILLUSTRATIVE_BATTERY_BRANDS,
    ].join("\n");
    for (const term of FORBIDDEN_CUSTOMER_TERMS) {
      expect(text.toLowerCase()).not.toContain(term.toLowerCase());
    }
    expect(customerCopy.surveyTitle).toContain("£120");
    expect(customerCopy.surveySuitability).toContain("installer's follow-up site survey is free");
    expect(customerCopy.surveyTitle.toLowerCase()).not.toContain("free");
    expect(customerCopy.independence).toContain("We may receive a fee from our partner installer.");
  });
});

describe("leads and battery-only quotes", () => {
  it("requires a name and phone for the paid survey, and not for a saved estimate", () => {
    expect(() => validateLead({ kind: "site-survey", email: "a@b.co" })).toThrow(EstimatorError);
    const saved = validateLead({ kind: "save-estimate", email: "home@example.co.uk" });
    expect(saved.kind).toBe("save-estimate");
    const survey = validateLead({
      kind: "site-survey",
      email: "home@example.co.uk",
      name: "Ada Lovelace",
      phone: "07123 456789",
    });
    expect(survey.phone).toBe("07123 456789");
  });

  it("prices a 3 bedroom battery-only quote on the retrofit rule", () => {
    const quote = createQuote({
      annualUsageKwh: 3700,
      includeBattery: true,
      batteryOnly: true,
      bedrooms: 3,
      smartOffPeak: true,
      asOf: "2026-12-12",
    });
    expect(quote.mode).toBe("battery-only");
    expect(quote.battery?.bandId).toBe("medium");
    expect(quote.battery?.usableKwh).toBe(10);
    expect(quote.battery?.pricingMode).toBe("retrofit");
    expect(quote.price.solarExVat).toBe(0);
    expect(quote.price.batteryExVat).toBe(2200 + 300 * 10);
    expect(quote.savings.firstYearSavingPounds).toBeGreaterThan(0);
    expect(quote.roof).toBeNull();
  });

  it("keeps the mock centred on the pin the homeowner confirmed", () => {
    const envelope = resolveMockInsights({
      latitude: 51.4362,
      longitude: 0.0222,
      propertyId: "coopers-lane-2",
    });
    expect(envelope.insights.center).toEqual({ latitude: 51.4362, longitude: 0.0222 });
    expect(envelope.source).toBe("mock");
    expect(envelope.suggestedAnnualUsageKwh).toBe(3700);
  });
});
