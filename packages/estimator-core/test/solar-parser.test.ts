import { describe, expect, it } from "vitest";
import { EstimatorError } from "../src/errors.js";
import { fetchClosestBuilding } from "../src/live.js";
import { buildInsights, getRoofProfile } from "../src/solar/mock.js";
import { parseBuildingInsights } from "../src/solar/parse.js";

const minimal = {
  name: "buildings/test",
  center: { latitude: 51.5, longitude: 0.1 },
  postalCode: "SE12 0QA",
  regionCode: "GB",
  imageryQuality: "HIGH",
  extraFieldIgnored: true,
  solarPotential: {
    maxArrayPanelsCount: 1,
    panelCapacityWatts: 450,
    panelHeightMeters: 1.7,
    panelWidthMeters: 1.1,
    panelLifetimeYears: 25,
    maxArrayAreaMeters2: 2,
    maxSunshineHoursPerYear: 1000,
    carbonOffsetFactorKgPerMwh: 180,
    wholeRoofStats: {
      areaMeters2: 40,
      sunshineQuantiles: [100, 800, 1100],
      groundAreaMeters2: 36,
    },
    roofSegmentStats: [
      {
        pitchDegrees: 35,
        azimuthDegrees: 180,
        stats: { areaMeters2: 20, sunshineQuantiles: [400, 800, 1100], groundAreaMeters2: 16 },
        center: { latitude: 51.5, longitude: 0.1 },
        boundingBox: {
          sw: { latitude: 51.49, longitude: 0.09 },
          ne: { latitude: 51.51, longitude: 0.11 },
        },
        planeHeightAtCenterMeters: 6,
      },
    ],
    solarPanels: [
      {
        center: { latitude: 51.5, longitude: 0.1 },
        orientation: "LANDSCAPE",
        yearlyEnergyDcKwh: 450,
        segmentIndex: 0,
      },
    ],
    solarPanelConfigs: [
      {
        panelsCount: 1,
        yearlyEnergyDcKwh: 450,
        roofSegmentSummaries: [
          {
            pitchDegrees: 35,
            azimuthDegrees: 180,
            panelsCount: 1,
            yearlyEnergyDcKwh: 450,
            segmentIndex: 0,
          },
        ],
      },
    ],
    financialAnalyses: [{ ignored: true }],
  },
};

describe("Google Solar API parser", () => {
  it("accepts a buildingInsights payload and ignores finance fields", () => {
    const insights = parseBuildingInsights(minimal);
    expect(insights.name).toBe("buildings/test");
    expect(insights.solarPotential.panelCapacityWatts).toBe(450);
    expect(insights.solarPotential.maxArrayPanelsCount).toBe(1);
    expect(insights.solarPotential.roofSegmentStats).toHaveLength(1);
    expect(insights.solarPotential.solarPanels[0]?.segmentIndex).toBe(0);
    expect(insights.imageryQuality).toBe("HIGH");
    expect(insights.postalCode).toBe("SE12 0QA");
  });

  it("rejects a panel that points at a missing roof segment", () => {
    const broken = structuredClone(minimal);
    broken.solarPotential.solarPanels[0].segmentIndex = 4;
    expect(() => parseBuildingInsights(broken)).toThrow(EstimatorError);
  });

  it("rejects a payload without panel capacity", () => {
    const broken = structuredClone(minimal) as { solarPotential: { panelCapacityWatts?: number } };
    delete broken.solarPotential.panelCapacityWatts;
    expect(() => parseBuildingInsights(broken)).toThrow(/panelCapacityWatts/);
  });

  it("round-trips every demo profile through the parser", () => {
    for (const id of ["london-semi", "kent-detached", "kent-terrace"]) {
      const insights = buildInsights(getRoofProfile(id), { latitude: 51.4, longitude: 0.2 });
      const again = parseBuildingInsights(JSON.parse(JSON.stringify(insights)));
      expect(again.solarPotential.solarPanels.length).toBe(insights.solarPotential.maxArrayPanelsCount);
      expect(again.solarPotential.solarPanelConfigs.at(-1)?.panelsCount).toBe(
        insights.solarPotential.solarPanels.length,
      );
      expect(again.center.latitude).toBe(51.4);
    }
  });
});

describe("live Solar API adapter", () => {
  it("falls through imagery quality and parses the first success", async () => {
    const seen: string[] = [];
    const fetchImpl = (async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      seen.push(url.searchParams.get("requiredQuality") ?? "");
      expect(url.searchParams.get("key")).toBe("test-key");
      if (url.searchParams.get("requiredQuality") === "HIGH") {
        return new Response("missing", { status: 404 });
      }
      return new Response(JSON.stringify(minimal), { status: 200 });
    }) as typeof fetch;

    const insights = await fetchClosestBuilding(51.5, 0.1, {
      apiKey: "test-key",
      fetchImpl,
    });
    expect(seen).toEqual(["HIGH", "MEDIUM"]);
    expect(insights.solarPotential.panelCapacityWatts).toBe(450);
  });

  it("reports missing coverage without echoing the API key", async () => {
    const fetchImpl = (async () => new Response("no", { status: 404 })) as typeof fetch;
    await expect(
      fetchClosestBuilding(51, 0, { apiKey: "super-secret-key", fetchImpl }),
    ).rejects.toMatchObject({ code: "SOLAR_NOT_FOUND" });
    try {
      await fetchClosestBuilding(51, 0, { apiKey: "super-secret-key", fetchImpl });
    } catch (error) {
      expect(String(error)).not.toContain("super-secret-key");
    }
  });
});
