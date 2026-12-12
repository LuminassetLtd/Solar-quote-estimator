import { describe, expect, it } from "vitest";
import { EstimatorError } from "../src/errors.js";
import { epcAuthorizationHeader, runSiteChecks } from "../src/site/lookup.js";
import {
  EPC_UNCONFIGURED_NOTE,
  FLOOD_ZONES,
  displayedEpc,
  matchEpcAddress,
  parseEpcPayload,
  summariseFlood,
  summariseHeritage,
} from "../src/site/model.js";

const TOKEN = "super-secret-epc-token";

const EPC_ROW = {
  address: "2, Coopers Lane, London, SE12 0QA",
  "current-energy-rating": "D",
  "potential-energy-rating": "B",
  "current-energy-efficiency": "62",
  "potential-energy-efficiency": "84",
  "property-type": "House",
  "built-form": "Semi-Detached",
  "total-floor-area": "98.5",
  "roof-description": "Pitched, 270 mm loft insulation",
  "mainheat-description": "Boiler and radiators, mains gas",
  "photo-supply": "0",
  "lodgement-date": "2021-04-12",
  "lmk-key": "LMK-2",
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
  it("maps register fields and treats a zero photo supply as no solar", () => {
    const [certificate] = parseEpcPayload({ rows: [EPC_ROW, { ...EPC_ROW, address: "4 Coopers Lane", "lmk-key": "LMK-4", "photo-supply": "Solar photovoltaic panels, 2.5 kWp" }] });
    expect(certificate.currentEnergyRating).toBe("D");
    expect(certificate.potentialEnergyRating).toBe("B");
    expect(certificate.currentEnergyEfficiency).toBe(62);
    expect(certificate.potentialEnergyEfficiency).toBe(84);
    expect(certificate.propertyType).toBe("House");
    expect(certificate.builtForm).toBe("Semi-Detached");
    expect(certificate.totalFloorAreaSqm).toBe(98.5);
    expect(certificate.roofDescription).toContain("Pitched");
    expect(certificate.mainheatDescription).toContain("mains gas");
    expect(certificate.solarPvRecorded).toBe(false);
    expect(certificate.lodgementDate).toBe("2021-04-12");
    expect(certificate.lmkKey).toBe("LMK-2");
  });

  it("picks the house number and ignores a neighbour at the same postcode", () => {
    const certificates = parseEpcPayload({
      rows: [EPC_ROW, { ...EPC_ROW, address: "4, Coopers Lane, London, SE12 0QA", "lmk-key": "LMK-4", "current-energy-rating": "C" }],
    });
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
        test: (url) => url.includes("epc.opendatacommunities.org"),
        body: { rows: [EPC_ROW] },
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

  it("sends a basic credential and does not echo the token when the register fails", async () => {
    let authorization = "";
    const fetchImpl = mockFetch([
      { test: (url) => url.includes("postcodes.io"), body: { result: { latitude: 51.4, longitude: 0.02 } } },
      { test: (url) => url.includes("planning.data.gov.uk"), body: { entities: [] } },
      { test: (url) => url.includes("flood-monitoring"), body: { items: [] } },
      {
        test: (url) => url.includes("epc.opendatacommunities.org"),
        status: 401,
        body: { token: TOKEN, detail: "denied" },
        onRequest: (init) => {
          authorization = new Headers(init?.headers).get("authorization") ?? "";
        },
      },
    ]);

    const header = epcAuthorizationHeader({ EPC_API_EMAIL: "surveyor@luminasset.co.uk", EPC_API_TOKEN: TOKEN });
    const result = await runSiteChecks(
      { postcode: "SE12 0QA", address: "2 Coopers Lane", latitude: 51.436, longitude: 0.021 },
      { fetchImpl, env: { EPC_API_EMAIL: "surveyor@luminasset.co.uk", EPC_API_TOKEN: TOKEN }, timeoutMs: 1000 },
    );

    expect(header).toBe(`Basic ${Buffer.from(`surveyor@luminasset.co.uk:${TOKEN}`).toString("base64")}`);
    expect(authorization).toBe(header);
    expect(result.epc.status).toBe("unavailable");
    expect(JSON.stringify(result)).not.toContain(TOKEN);
    expect(result.latitude).toBe(51.436);
  });

  it("best-matches the selected address when the register responds", async () => {
    const fetchImpl = mockFetch([
      { test: (url) => url.includes("planning.data.gov.uk"), body: { entities: [] } },
      { test: (url) => url.includes("flood-monitoring"), body: { items: [] } },
      {
        test: (url) => url.includes("epc.opendatacommunities.org"),
        body: { rows: [EPC_ROW, { ...EPC_ROW, address: "6, Coopers Lane, London", "lmk-key": "LMK-6", "current-energy-rating": "E" }] },
      },
    ]);
    const result = await runSiteChecks(
      { postcode: "SE12 0QA", address: "2 Coopers Lane, London", latitude: 51.436, longitude: 0.021 },
      { fetchImpl, env: { EPC_API_TOKEN: "already-base64-credential" }, timeoutMs: 1000 },
    );
    expect(result.epc.status).toBe("ok");
    expect(result.epc.match?.lmkKey).toBe("LMK-2");
    expect(result.epc.addresses).toHaveLength(2);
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
