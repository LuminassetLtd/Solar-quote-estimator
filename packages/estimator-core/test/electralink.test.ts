import { describe, expect, it } from "vitest";
import { customerCopy } from "../src/copy.js";
import { EstimatorError } from "../src/errors.js";
import { createQuote } from "../src/pricing/quote.js";
import { buildInsights, getRoofProfile } from "../src/solar/mock.js";
import { fetchElectraLinkUsage, matchElectraLinkAddress, quoteRightBase } from "../src/usage/liveFetch.js";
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

const ENCRYPTED = "enc-token-not-a-meter";
const NHH_KEY = "test-nhh-key";
const NHH_PASSWORD = "test-nhh-password";
const HH_KEY = "test-hh-key";
const HH_PASSWORD = "test-hh-password";

const LIVE_INPUT = {
  postcode: "SE12 0QA",
  addressLabel: "2 Coopers Lane, London, SE12 0QA",
  consent: true,
  email: "ada@example.co.uk",
  requireEmail: true,
};

function liveOptions(fetchImpl: typeof fetch) {
  return {
    baseUrl: "https://api.electralink.co.uk/v1/",
    apiKey: NHH_KEY,
    apiPassword: NHH_PASSWORD,
    hhApiKey: HH_KEY,
    hhApiPassword: HH_PASSWORD,
    fetchImpl,
  };
}

describe("address matching", () => {
  const meters = [
    { address: "12, COOPERS LANE, LONDON", encryptedMpan: "enc-12" },
    { address: "2, COOPERS LANE, LONDON, SE12 0QA", encryptedMpan: "enc-long" },
    { address: "2 COOPERS LANE", encryptedMpan: ENCRYPTED },
    { address: "2A, COOPERS LANE, LONDON", encryptedMpan: "enc-2a" },
  ];

  it("picks the shortest address that starts with the house number", () => {
    expect(matchElectraLinkAddress("2 Coopers Lane, London, SE12 0QA", meters)?.encryptedMpan).toBe(ENCRYPTED);
    expect(matchElectraLinkAddress("2A Coopers Lane", meters)?.encryptedMpan).toBe("enc-2a");
  });

  it("matches a property name as a whole word, with a leading The", () => {
    const named = [
      { address: "NORTHDOWN, THE STREET", encryptedMpan: "enc-north" },
      { address: "THE WILLOWS, THE STREET, BEARSTED", encryptedMpan: "enc-willows" },
    ];
    expect(matchElectraLinkAddress("The Willows, The Street, Bearsted, ME14 4HH", named)?.encryptedMpan).toBe(
      "enc-willows",
    );
  });

  it("refuses a tie instead of guessing", () => {
    const tied = [
      { address: "2 HIGH STREET", encryptedMpan: "enc-a" },
      { address: "2 MAIN STREET", encryptedMpan: "enc-b" },
    ];
    expect(matchElectraLinkAddress("2 High Street", tied)).toBeNull();
  });
});

describe("live QuoteRight adapter", () => {
  it("uses header auth, masks the meter, and does not return secrets", async () => {
    const calls: { url: string; headers: Headers }[] = [];
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push({ url, headers: new Headers(init?.headers) });
      if (url.includes("/encmpanpostcodesearch")) {
        return new Response(
          JSON.stringify([
            { address: "4, COOPERS LANE, LONDON", mpan: "enc-other" },
            { address: "2, COOPERS LANE, LONDON, SE12 0QA", mpan: ENCRYPTED },
          ]),
          { status: 200 },
        );
      }
      return new Response(
        JSON.stringify({
          mpan: FULL_MPAN,
          total_eac: 4100.4,
          et: "legacy",
          supplier_name: "Example Energy",
          tpr_data: [{ eac_tpr: "00001", tpr_eac: 4100.4 }],
        }),
        { status: 200 },
      );
    }) as typeof fetch;

    const result = await fetchElectraLinkUsage(LIVE_INPUT, liveOptions(fetchImpl));

    expect(calls).toHaveLength(2);
    expect(calls[0].url).toBe(
      "https://api.electralink.co.uk/v1/encmpanpostcodesearch?postcode=SE12+0QA",
    );
    expect(calls[1].url).toContain("/v1/encmpaneacfulltpr?mpan=");
    expect(calls[1].url).toContain(encodeURIComponent(ENCRYPTED));
    expect(calls[1].url).not.toContain("/v1/v1/");
    for (const call of calls) {
      expect(call.headers.get("api-key")).toBe(NHH_KEY);
      expect(call.headers.get("api-password")).toBe(NHH_PASSWORD);
      expect(call.headers.get("authorization")).toBeNull();
      expect(call.headers.get("api-key")).not.toBe(HH_KEY);
    }
    expect(result.source).toBe("electralink_live");
    expect(result.eacKwh).toBe(4100);
    expect(result.meterType).toBe("single_rate");
    expect(result.maskedMpan).toBe("•••• •••• 4821");
    const json = JSON.stringify(result);
    expect(json).not.toContain(FULL_MPAN);
    expect(json).not.toContain(ENCRYPTED);
    expect(json).not.toContain(NHH_KEY);
    expect(json).not.toContain(NHH_PASSWORD);
    expect(json).not.toContain(HH_KEY);
    expect(json).not.toContain("Example Energy");
  });

  it("treats more than one register as Economy 7 and a smart flag only when the text says so", async () => {
    const economy = await fetchElectraLinkUsage(
      LIVE_INPUT,
      liveOptions(scriptedFetch({ tpr_data: [{ eac_tpr: "00043" }, { eac_tpr: "00210" }], et: "smart meter" })),
    );
    expect(economy.meterType).toBe("economy_7");

    const smart = await fetchElectraLinkUsage(
      LIVE_INPUT,
      liveOptions(scriptedFetch({ tpr_data: [{ eac_tpr: "00001" }], et: "Smart" })),
    );
    expect(smart.meterType).toBe("smart");
  });

  it("does not call the usage endpoint when the address is not a single match", async () => {
    let calls = 0;
    const fetchImpl = (async (input: RequestInfo | URL) => {
      calls += 1;
      const url = String(input);
      expect(url).toContain("/encmpanpostcodesearch");
      return new Response(
        JSON.stringify([
          { address: "2 HIGH STREET", mpan: ENCRYPTED },
          { address: "2 MAIN STREET", mpan: "enc-other" },
        ]),
        { status: 200 },
      );
    }) as typeof fetch;

    await expect(fetchElectraLinkUsage(LIVE_INPUT, liveOptions(fetchImpl))).rejects.toThrow(/single meter/i);
    expect(calls).toBe(1);
  });

  it("asks the homeowner to type usage when annual consumption is missing", async () => {
    await expect(
      fetchElectraLinkUsage(LIVE_INPUT, liveOptions(scriptedFetch({ total_eac: null, tpr_data: [] }))),
    ).rejects.toThrow(/bill/i);
  });

  it("does not call ElectraLink before consent", async () => {
    const fetchImpl = (async () => {
      throw new Error("should not be called");
    }) as typeof fetch;
    await expect(
      fetchElectraLinkUsage({ ...LIVE_INPUT, consent: false }, liveOptions(fetchImpl)),
    ).rejects.toThrow(EstimatorError);
  });

  it("does not echo credentials, the request, or a meter number when the lookup fails", async () => {
    const fetchImpl = (async () => {
      return new Response(JSON.stringify({ mpan: FULL_MPAN, api_password: NHH_PASSWORD, detail: ENCRYPTED }), {
        status: 502,
      });
    }) as typeof fetch;

    await expect(fetchElectraLinkUsage(LIVE_INPUT, liveOptions(fetchImpl))).rejects.toThrow(/502/);

    try {
      await fetchElectraLinkUsage(LIVE_INPUT, liveOptions(fetchImpl));
    } catch (error) {
      const text = String(error);
      expect(text).not.toContain(FULL_MPAN);
      expect(text).not.toContain(ENCRYPTED);
      expect(text).not.toContain(NHH_KEY);
      expect(text).not.toContain(NHH_PASSWORD);
      expect(text).not.toContain("encmpanpostcodesearch");
      expect(text).not.toContain("?");
    }
  });

  it("adds /v1 once when the base omits it", () => {
    expect(quoteRightBase("https://api.electralink.co.uk/v1/")).toBe("https://api.electralink.co.uk/v1");
    expect(quoteRightBase("https://api.electralink.co.uk")).toBe("https://api.electralink.co.uk/v1");
    expect(quoteRightBase("https://eac-api-staging.electralink.co.uk")).toBe(
      "https://eac-api-staging.electralink.co.uk/v1",
    );
  });
});

function scriptedFetch(usage: Record<string, unknown>): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes("/encmpanpostcodesearch")) {
      return new Response(JSON.stringify([{ address: "2 COOPERS LANE", mpan: ENCRYPTED }]), { status: 200 });
    }
    return new Response(
      JSON.stringify({ mpan: FULL_MPAN, total_eac: 4100, et: "", tpr_data: [{ eac_tpr: "00001" }], ...usage }),
      { status: 200 },
    );
  }) as typeof fetch;
}

describe("consent wording", () => {
  it("names ElectraLink in the consent line and does not print a meter number", () => {
    expect(customerCopy.usageConsent).toContain("ElectraLink");
    expect(customerCopy.usageConsent).toContain("bill payer");
    expect(customerCopy.usageConsent).not.toMatch(/\d{8,}/);
  });
});
