import { describe, expect, it, vi } from "vitest";
import { EstimatorError } from "../src/errors.js";
import { epcAuthorizationHeader, runSiteChecks } from "../src/site/lookup.js";
import {
  EPC_UNCONFIGURED_NOTE,
  FLOOD_ZONES,
  applyCertificateDetail,
  bandFromSap,
  displayedEpc,
  matchEpcAddress,
  parseEpcSearch,
  summariseFlood,
  summariseHeritage,
} from "../src/site/model.js";

const TOKEN = "super-secret-epc-token";
const EPC_HOST = "api.get-energy-performance-data.communities.gov.uk";

const SEARCH = {
  data: [
    {
      addressLine1: "2 Coopers Lane",
      addressLine2: "",
      postTown: "London",
      postcode: "SE12 0QA",
      certificateNumber: "LMK-2",
      currentEnergyEfficiencyBand: "D",
      registrationDate: "2021-04-12",
    },
    {
      addressLine1: "4 Coopers Lane",
      postTown: "London",
      postcode: "SE12 0QA",
      certificateNumber: "LMK-4",
      currentEnergyEfficiencyBand: "C",
      registrationDate: "2019-01-02",
    },
  ],
  pagination: { total: 2 },
};

const CERTIFICATE = {
  data: {
    current_energy_efficiency_band: "D",
    energy_rating_current: 62,
    energy_rating_potential: 84,
    dwelling_type: "House",
    built_form: "Semi-Detached",
    total_floor_area: 98.5,
    roof_description: "Pitched, 270 mm loft insulation",
    mainheat_description: "Boiler and radiators, mains gas",
    photo_supply: "0",
  },
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

function mockFetch(
  routes: { test: (url: string) => boolean; body: unknown; status?: number; onRequest?: (init?: RequestInit) => void }[],
) {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const route = routes.find((item) => item.test(url));
    if (!route) return jsonResponse({ missing: true }, 404);
    route.onRequest?.(init);
    return jsonResponse(route.body, route.status ?? 200);
  }) as typeof fetch;
}

describe("EPC parsing and address matching", () => {
  it("maps a GOV.UK search row and a certificate, including the derived potential band", () => {
    const [first] = parseEpcSearch(SEARCH);
    expect(first.address).toBe("2 Coopers Lane, London, SE12 0QA");
    expect(first.currentEnergyRating).toBe("D");
    expect(first.lmkKey).toBe("LMK-2");
    expect(first.lodgementDate).toBe("2021-04-12");

    const detailed = applyCertificateDetail(first, CERTIFICATE);
    expect(detailed.currentEnergyEfficiency).toBe(62);
    expect(detailed.potentialEnergyEfficiency).toBe(84);
    expect(detailed.potentialEnergyRating).toBe("B");
    expect(detailed.propertyType).toBe("House");
    expect(detailed.builtForm).toBe("Semi-Detached");
    expect(detailed.totalFloorAreaSqm).toBe(98.5);
    expect(detailed.roofDescription).toContain("Pitched");
    expect(detailed.mainheatDescription).toContain("mains gas");
    expect(detailed.solarPvRecorded).toBe(false);

    const withSolar = applyCertificateDetail(first, { data: { photo_supply: "Solar photovoltaic panels, 2.5 kWp", energy_rating_potential: 20 } });
    expect(withSolar.solarPvRecorded).toBe(true);
    expect(withSolar.potentialEnergyRating).toBe("G");
    expect(bandFromSap(92)).toBe("A");
    expect(bandFromSap(81)).toBe("B");
    expect(bandFromSap(69)).toBe("C");
    expect(bandFromSap(55)).toBe("D");
    expect(bandFromSap(39)).toBe("E");
    expect(bandFromSap(21)).toBe("F");
    expect(bandFromSap(20)).toBe("G");
  });

  it("picks the house number and ignores a neighbour at the same postcode", () => {
    const certificates = parseEpcSearch(SEARCH);
    const match = matchEpcAddress("2 Coopers Lane, London, SE12 0QA", certificates);
    expect(match?.lmkKey).toBe("LMK-2");
    expect(matchEpcAddress("9 Nowhere Street", certificates)).toBeNull();
    expect(displayedEpc({ status: "ok", note: null, match, addresses: certificates }, "LMK-4")?.currentEnergyRating).toBe("C");
  });
});

describe("heritage and flood notes", () => {
  it("names a conservation area and a nearby listed building", () => {
    const heritage = summariseHeritage(
      { entities: [{ dataset: "conservation-area", name: "Lee Manor" }, { dataset: "article-4-direction-area", name: "Small HMOs" }] },
      { entities: [{ dataset: "listed-building", name: "Church of St Margaret" }] },
    );
    expect(heritage.inConservationArea).toBe(true);
    expect(heritage.conservationAreaNames).toEqual(["Lee Manor"]);
    expect(heritage.isListedOrNearListed).toBe(true);
    expect(heritage.listedBuildingNames).toEqual(["Church of St Margaret"]);
    expect(heritage.hasArticle4).toBe(true);
    expect(heritage.inNationalPark).toBe(false);
    expect(heritage.inAonb).toBe(false);
    expect(heritage.planningNote).toContain("Conservation area or listed building detected.");
    expect(heritage.planningNote).toContain("Article 4");
    expect(heritage.planningNote).not.toContain("\u2014");
  });

  it("says when no conservation or listed constraint was found", () => {
    const heritage = summariseHeritage({ entities: [] }, { entities: [] });
    expect(heritage.planningNote).toBe("No conservation area or listed building constraints detected at this postcode.");
  });

  it("flags flood zone 3 and the mounting note", () => {
    const flood = summariseFlood(
      { entities: [{ dataset: "flood-risk-zone", name: "Flood Zone 2" }, { dataset: "flood-risk-zone", name: "Flood Zone 3" }] },
      { items: [{ label: "River Quaggy at Chinbrook" }, { label: "River Quaggy at Chinbrook" }] },
    );
    expect(flood.floodZone).toBe(FLOOD_ZONES.zone3);
    expect(flood.floodNote).toContain("above ground-floor flood level");
    expect(flood.nearbyFloodAreas).toEqual({ count: 1, names: ["River Quaggy at Chinbrook"] });
  });

  it("treats an empty flood-zone result as zone 1", () => {
    const flood = summariseFlood({ entities: [] }, { items: [] });
    expect(flood.floodZone).toBe(FLOOD_ZONES.zone1);
    expect(flood.floodNote).toContain("Flood Zone 1");
  });
});

describe("site check lookup", () => {
  it("skips the EPC register when no token is configured and still returns the other checks", async () => {
    const called: string[] = [];
    const fetchImpl = mockFetch([
      {
        test: (url) => url.includes("postcodes.io"),
        body: { result: { latitude: 51.436, longitude: 0.021 } },
        onRequest: () => called.push("geo"),
      },
      {
        test: (url) => url.includes("planning.data.gov.uk") && url.includes("flood-risk-zone"),
        body: { entities: [] },
      },
      {
        test: (url) => url.includes("planning.data.gov.uk") && url.includes("listed-building") && url.includes("POLYGON"),
        body: { entities: [{ dataset: "listed-building", name: "The Lodge" }] },
      },
      {
        test: (url) => url.includes("planning.data.gov.uk"),
        body: { entities: [{ dataset: "conservation-area", name: "Lee Manor" }] },
      },
      {
        test: (url) => url.includes("flood-monitoring"),
        body: { items: [{ label: "River Quaggy at Chinbrook" }] },
      },
      {
        test: (url) => url.includes(EPC_HOST),
        body: SEARCH,
        onRequest: () => called.push("epc"),
      },
    ]);

    const result = await runSiteChecks(
      { postcode: "se120qa" },
      { fetchImpl, env: {}, timeoutMs: 1000 },
    );

    expect(called).not.toContain("epc");
    expect(result.epc).toMatchObject({ status: "unconfigured", note: EPC_UNCONFIGURED_NOTE, match: null, addresses: [] });
    expect(result.heritage.inConservationArea).toBe(true);
    expect(result.heritage.isListedOrNearListed).toBe(true);
    expect(result.flood.floodZone).toBe(FLOOD_ZONES.zone1);
    expect(result.flood.nearbyFloodAreas.count).toBe(1);
    expect(JSON.stringify(result)).not.toContain(TOKEN);
    expect(result.attribution).toContain("DLUHC");
  });

  it("sends a bearer token and does not echo it when the register fails", async () => {
    let authorization = "";
    let userAgent = "";
    const errors: unknown[][] = [];
    const errorSpy = vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
      errors.push(args);
    });
    const fetchImpl = mockFetch([
      { test: (url) => url.includes("postcodes.io"), body: { result: { latitude: 51.4, longitude: 0.02 } } },
      { test: (url) => url.includes("planning.data.gov.uk"), body: { entities: [] } },
      { test: (url) => url.includes("flood-monitoring"), body: { items: [] } },
      {
        test: (url) => url.includes(EPC_HOST),
        status: 401,
        body: { token: TOKEN, detail: "denied" },
        onRequest: (init) => {
          const headers = new Headers(init?.headers);
          authorization = headers.get("authorization") ?? "";
          userAgent = headers.get("user-agent") ?? "";
        },
      },
    ]);

    const header = epcAuthorizationHeader({ EPC_API_TOKEN: TOKEN });
    const result = await runSiteChecks(
      { postcode: "SE12 0QA", address: "2 Coopers Lane", latitude: 51.436, longitude: 0.021 },
      { fetchImpl, env: { EPC_API_TOKEN: TOKEN }, timeoutMs: 1000 },
    );

    expect(header).toBe(`Bearer ${TOKEN}`);
    expect(authorization).toBe(header);
    expect(userAgent).toBe("LuminAsset-SiteChecks/1.0");
    expect(result.epc.status).toBe("unavailable");
    expect(JSON.stringify(result)).not.toContain(TOKEN);
    expect(errors.some((args) => args[0] === "[site-checks] EPC fetch failed" && JSON.stringify(args[1]) === JSON.stringify({ status: 401 }))).toBe(true);
    expect(JSON.stringify(errors)).not.toContain(TOKEN);
    expect(JSON.stringify(errors)).not.toContain("Authorization");
    expect(result.latitude).toBe(51.436);
    errorSpy.mockRestore();
  });

  it("best-matches the address and loads that certificate", async () => {
    const requested: string[] = [];
    const fetchImpl = mockFetch([
      { test: (url) => url.includes("planning.data.gov.uk"), body: { entities: [] } },
      { test: (url) => url.includes("flood-monitoring"), body: { items: [] } },
      {
        test: (url) => url.includes("/api/certificate"),
        body: CERTIFICATE,
        onRequest: () => requested.push("certificate"),
      },
      {
        test: (url) => url.includes("/api/domestic/search"),
        body: SEARCH,
        onRequest: (init) => {
          const headers = new Headers(init?.headers);
          requested.push(headers.get("accept") ?? "");
          requested.push(headers.get("user-agent") ?? "");
        },
      },
    ]);
    const result = await runSiteChecks(
      { postcode: "SE12 0QA", address: "2 Coopers Lane, London", latitude: 51.436, longitude: 0.021 },
      { fetchImpl, env: { EPC_API_TOKEN: TOKEN }, timeoutMs: 1000 },
    );
    expect(requested).toContain("application/json");
    expect(requested).toContain("LuminAsset-SiteChecks/1.0");
    expect(requested).toContain("certificate");
    expect(result.epc.status).toBe("ok");
    expect(result.epc.match?.lmkKey).toBe("LMK-2");
    expect(result.epc.match?.potentialEnergyRating).toBe("B");
    expect(result.epc.match?.totalFloorAreaSqm).toBe(98.5);
    expect(result.epc.addresses).toHaveLength(2);
    expect(result.epc.addresses.find((item) => item.lmkKey === "LMK-4")?.totalFloorAreaSqm).toBeNull();
    expect(JSON.stringify(result)).not.toContain(TOKEN);
  });

  it("loads the certificate the homeowner selected", async () => {
    const fetchImpl = mockFetch([
      { test: (url) => url.includes("planning.data.gov.uk"), body: { entities: [] } },
      { test: (url) => url.includes("flood-monitoring"), body: { items: [] } },
      {
        test: (url) => url.includes("certificate_number=LMK-4"),
        body: { data: { current_energy_efficiency_band: "C", energy_rating_current: 71, energy_rating_potential: 85, dwelling_type: "House" } },
      },
      { test: (url) => url.includes("/api/domestic/search"), body: SEARCH },
    ]);
    const result = await runSiteChecks(
      { postcode: "SE12 0QA", certificateNumber: "LMK-4", latitude: 51.436, longitude: 0.021 },
      { fetchImpl, env: { EPC_API_TOKEN: TOKEN }, timeoutMs: 1000 },
    );
    expect(result.epc.match?.lmkKey).toBe("LMK-4");
    expect(result.epc.match?.currentEnergyEfficiency).toBe(71);
    expect(result.epc.match?.potentialEnergyRating).toBe("B");
  });

  it("keeps flood and heritage when one register times out", async () => {
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("flood-risk-zone")) throw new Error("timeout");
      if (url.includes("planning.data.gov.uk")) {
        return jsonResponse({ entities: [{ dataset: "national-park", name: "Lake District" }] });
      }
      if (url.includes("flood-monitoring")) return jsonResponse({ items: [{ label: "Kentish coast" }] });
      return jsonResponse({}, 404);
    }) as typeof fetch;

    const result = await runSiteChecks(
      { postcode: "SE12 0QA", latitude: 51.4, longitude: 0.1 },
      { fetchImpl, env: {}, timeoutMs: 1000 },
    );
    expect(result.flood.floodZone).toBe(FLOOD_ZONES.manual);
    expect(result.flood.nearbyFloodAreas.names).toEqual(["Kentish coast"]);
    expect(result.heritage.inNationalPark).toBe(true);
    expect(result.epc.status).toBe("unconfigured");
  });

  it("rejects a partial postcode", async () => {
    await expect(runSiteChecks({ postcode: "SE12" }, { env: {} })).rejects.toBeInstanceOf(EstimatorError);
  });
});
