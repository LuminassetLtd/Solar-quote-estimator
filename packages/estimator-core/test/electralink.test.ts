import { describe, expect, it } from "vitest";
import { customerCopy } from "../src/copy.js";
import { EstimatorError } from "../src/errors.js";
import { createQuote } from "../src/pricing/quote.js";
import { buildInsights, getRoofProfile } from "../src/solar/mock.js";
import { fetchElectraLinkUsage } from "../src/usage/liveFetch.js";
import { lookupMockUsage } from "../src/usage/lookup.js";
import { maskMpan, redactSensitive, verifiedUsageLabel } from "../src/usage/mask.js";

const FULL_MPAN = "19000012344821";

describe("meter masking", () => {
  it("keeps only the last four digits", () => {
    expect(maskMpan(FULL_MPAN)).toBe("•••• •••• 4821");
    expect(maskMpan("19-0000 1234 4821")).toBe("•••• •••• 4821");
    expect(verifiedUsageLabel(FULL_MPAN)).toBe("Verified annual usage (meter ending 4821)");
    expect(verifiedUsageLabel(maskMpan(FULL_MPAN))).not.toContain(FULL_MPAN);
  });

  it("redacts long numbers from text that might be logged", () => {
    const leaked = `failed for ${FULL_MPAN} secret super-secret-value`;
    const safe = redactSensitive(leaked);
    expect(safe).not.toContain(FULL_MPAN);
    expect(safe).toContain("[redacted]");
  });
});

describe("usage consent", () => {
  it("refuses a lookup without consent", () => {
    expect(() =>
      lookupMockUsage({
        postcode: "SE12 0QA",
        addressLabel: "2 Coopers Lane, London, SE12 0QA",
        consent: false,
        email: "ada@example.co.uk",
        requireEmail: true,
      }),
    ).toThrow(EstimatorError);
  });

  it("refuses a paid lookup when email is required and missing", () => {
    expect(() =>
      lookupMockUsage({
        postcode: "SE12 0QA",
        addressLabel: "2 Coopers Lane, London, SE12 0QA",
        consent: true,
        requireEmail: true,
      }),
    ).toThrow(/email/i);
  });

  it("returns a masked demo reading for SE12 0QA", () => {
    const result = lookupMockUsage({
      postcode: "se120qa",
      addressLabel: "2 Coopers Lane, London, SE12 0QA",
      consent: true,
      email: "ada@example.co.uk",
      requireEmail: true,
    });
    expect(result.eacKwh).toBe(3840);
    expect(result.meterType).toBe("smart");
    expect(result.source).toBe("electralink_mock");
    expect(result.maskedMpan).toBe("•••• •••• 4821");
    expect(JSON.stringify(result)).not.toContain(FULL_MPAN);
  });
});

describe("EAC feeds the sizing engine", () => {
  it("sizes a larger array when the verified usage is higher", () => {
    const insights = buildInsights(getRoofProfile("london-semi"), {
      latitude: 51.43598,
      longitude: 0.02155,
    });
    const verified = lookupMockUsage({
      postcode: "SE12 0QA",
      addressLabel: "2 Coopers Lane, London, SE12 0QA",
      consent: true,
      email: "ada@example.co.uk",
    });
    const typical = createQuote({
      insights,
      annualUsageKwh: 3700,
      includeBattery: true,
      batteryOnly: false,
      smartOffPeak: false,
      asOf: "2026-12-12",
    });
    const fromMeter = createQuote({
      insights,
      annualUsageKwh: verified.eacKwh,
      includeBattery: true,
      batteryOnly: false,
      smartOffPeak: false,
      asOf: "2026-12-12",
    });
    expect(fromMeter.usageKwh).toBe(verified.eacKwh);
    expect(fromMeter.roof?.panelCount).toBeGreaterThanOrEqual(typical.roof?.panelCount ?? 0);
    expect(fromMeter.savings.firstYearSavingPounds).not.toBe(typical.savings.firstYearSavingPounds);
  });
});

describe("live QuoteRight adapter", () => {
  it("masks the meter number from a live payload and does not return it", async () => {
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/oauth/token")) {
        return new Response(JSON.stringify({ access_token: "token-value" }), { status: 200 });
      }
      return new Response(
        JSON.stringify({ eac_kwh: 4100, meter_type: "smart", mpan: FULL_MPAN }),
        { status: 200 },
      );
    }) as typeof fetch;

    const result = await fetchElectraLinkUsage(
      {
        postcode: "SE12 0QA",
        addressLabel: "2 Coopers Lane, London, SE12 0QA",
        consent: true,
        email: "ada@example.co.uk",
        requireEmail: true,
      },
      {
        apiUrl: "https://usage.example.test",
        clientId: "client",
        clientSecret: "super-secret",
        fetchImpl,
      },
    );

    expect(result.source).toBe("electralink_live");
    expect(result.eacKwh).toBe(4100);
    expect(result.maskedMpan).toBe("•••• •••• 4821");
    expect(JSON.stringify(result)).not.toContain(FULL_MPAN);
    expect(JSON.stringify(result)).not.toContain("super-secret");
    expect(JSON.stringify(result)).not.toContain("token-value");
  });

  it("does not echo the upstream body when the lookup fails", async () => {
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/oauth/token")) {
        return new Response(JSON.stringify({ access_token: "token-value" }), { status: 200 });
      }
      return new Response(JSON.stringify({ mpan: FULL_MPAN, client_secret: "super-secret" }), { status: 502 });
    }) as typeof fetch;

    await expect(
      fetchElectraLinkUsage(
        {
          postcode: "SE12 0QA",
          addressLabel: "2 Coopers Lane",
          consent: true,
          email: "ada@example.co.uk",
        },
        {
          apiUrl: "https://usage.example.test",
          clientId: "client",
          clientSecret: "super-secret",
          fetchImpl,
        },
      ),
    ).rejects.toThrow(/502/);

    try {
      await fetchElectraLinkUsage(
        {
          postcode: "SE12 0QA",
          addressLabel: "2 Coopers Lane",
          consent: true,
          email: "ada@example.co.uk",
        },
        {
          apiUrl: "https://usage.example.test",
          clientId: "client",
          clientSecret: "super-secret",
          fetchImpl,
        },
      );
    } catch (error) {
      const text = String(error);
      expect(text).not.toContain(FULL_MPAN);
      expect(text).not.toContain("super-secret");
    }
  });
});

describe("consent wording", () => {
  it("names ElectraLink in the consent line and does not print a meter number", () => {
    expect(customerCopy.usageConsent).toContain("ElectraLink");
    expect(customerCopy.usageConsent).toContain("bill payer");
    expect(customerCopy.usageConsent).not.toMatch(/\d{8,}/);
  });
});
