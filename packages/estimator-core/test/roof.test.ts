import { describe, expect, it } from "vitest";
import { analyseRoof } from "../src/roof/analyse.js";
import {
  compassBucket,
  compassLabel,
  orientationFacesSun,
  slopeReason,
} from "../src/solar/geometry.js";
import { buildInsights, getRoofProfile, resolveMockInsights } from "../src/solar/mock.js";
import { parseBuildingInsights } from "../src/solar/parse.js";
import type { BuildingInsights } from "../src/solar/types.js";

describe("compass grouping", () => {
  it("centres each 45 degree sector on the named direction", () => {
    expect(compassBucket(0)).toBe("north");
    expect(compassBucket(22.5)).toBe("north-east");
    expect(compassBucket(67.5)).toBe("east");
    expect(compassBucket(90)).toBe("east");
    expect(compassBucket(112.5)).toBe("south-east");
    expect(compassBucket(135)).toBe("south-east");
    expect(compassBucket(157.5)).toBe("south");
    expect(compassBucket(180)).toBe("south");
    expect(compassBucket(202.5)).toBe("south-west");
    expect(compassBucket(247.5)).toBe("west");
    expect(compassBucket(270)).toBe("west");
    expect(compassBucket(292.5)).toBe("north-west");
    expect(compassBucket(337.5)).toBe("north");
    expect(compassBucket(359.9)).toBe("north");
    expect(compassBucket(-10)).toBe("north");
    expect(compassBucket(360)).toBe("north");
  });

  it("leaves north-facing slopes unused and explains why", () => {
    expect(orientationFacesSun("south")).toBe(true);
    expect(orientationFacesSun("west")).toBe(true);
    expect(orientationFacesSun("north")).toBe(false);
    expect(orientationFacesSun("north-east")).toBe(false);
    expect(orientationFacesSun("north-west")).toBe(false);
    expect(slopeReason("north", false)).toBe("Faces the wrong way for panels.");
    expect(slopeReason("south", true)).toBe("Too shaded for a worthwhile return.");
    expect(compassLabel("south-east")).toBe("South-east");
  });
});

describe("sample roofs", () => {
  it("suggests 8 panels on two slopes at 2 Coopers Lane", () => {
    const envelope = resolveMockInsights({
      latitude: 51.43598,
      longitude: 0.02155,
      propertyId: "coopers-lane-2",
    });
    const roof = analyseRoof(envelope.insights, 3700);
    expect(envelope.addressLabel).toContain("2 Coopers Lane");
    expect(roof.panelCount).toBe(8);
    expect(roof.slopeCount).toBe(2);
    expect(roof.headline).toBe("We'd suggest 8 panels on 2 of your roof spaces");
    const south = roof.usedGroups.find((group) => group.orientation === "south");
    const west = roof.usedGroups.find((group) => group.orientation === "west");
    expect(south?.suggestedPanels).toBe(6);
    expect(west?.suggestedPanels).toBe(2);
    expect(roof.annualGenerationKwh).toBeCloseTo(3474.28, 2);
    expect(roof.unusedGroups.map((group) => group.orientation)).toContain("north");
    expect(roof.unusedGroups.find((group) => group.orientation === "north")?.reason).toBe(
      "Faces the wrong way for panels.",
    );
  });

  it("uses three slopes on the Kent detached sample and one on the terrace", () => {
    const detached = analyseRoof(
      buildInsights(getRoofProfile("kent-detached"), { latitude: 51.27, longitude: 0.58 }),
      4500,
    );
    expect(detached.panelCount).toBe(10);
    expect(detached.slopeCount).toBe(3);
    expect(detached.usedGroups.map((group) => group.label)).toEqual([
      "South",
      "South-east",
      "West",
    ]);

    const terrace = analyseRoof(
      buildInsights(getRoofProfile("kent-terrace"), { latitude: 51.27, longitude: 0.53 }),
      2700,
    );
    expect(terrace.panelCount).toBe(6);
    expect(terrace.slopeCount).toBe(1);
    expect(terrace.usedGroups[0]?.label).toBe("South");
    expect(terrace.unusedGroups[0]?.orientation).toBe("north");
  });

  it("clamps a requested panel count to the usable roof", () => {
    const insights = buildInsights(getRoofProfile("london-semi"), {
      latitude: 51.5,
      longitude: 0,
    });
    const roof = analyseRoof(insights, 3700, 40);
    expect(roof.panelCount).toBe(roof.usablePanelCount);
    expect(roof.limitedByRoof).toBe(true);
    expect(roof.panels.every((panel) => panel.orientation !== "north")).toBe(true);
  });

  it("drops a shaded south slope even though it faces the right way", () => {
    const insights = shadedFixture();
    const roof = analyseRoof(insights, 3000);
    const south = roof.groups.find((group) => group.orientation === "south");
    const west = roof.groups.find((group) => group.orientation === "west");
    expect(south?.usable).toBe(false);
    expect(south?.reason).toBe("Too shaded for a worthwhile return.");
    expect(south?.suggestedPanels).toBe(0);
    expect(west?.suggestedPanels).toBe(1);
  });
});

function shadedFixture(): BuildingInsights {
  return parseBuildingInsights({
    name: "buildings/shaded",
    center: { latitude: 51.5, longitude: -0.1 },
    solarPotential: {
      maxArrayPanelsCount: 2,
      panelCapacityWatts: 450,
      panelHeightMeters: 1.762,
      panelWidthMeters: 1.134,
      panelLifetimeYears: 25,
      maxArrayAreaMeters2: 4,
      maxSunshineHoursPerYear: 1100,
      carbonOffsetFactorKgPerMwh: 180,
      wholeRoofStats: {
        areaMeters2: 40,
        sunshineQuantiles: [200, 600, 1000],
        groundAreaMeters2: 36,
      },
      roofSegmentStats: [
        segment(180, [80, 100, 120], 51.499, -0.1),
        segment(270, [900, 1000, 1100], 51.5, -0.101),
      ],
      solarPanels: [
        panel(400, 1, 51.5, -0.101),
        panel(80, 0, 51.499, -0.1),
      ],
      solarPanelConfigs: [
        {
          panelsCount: 1,
          yearlyEnergyDcKwh: 400,
          roofSegmentSummaries: [
            {
              pitchDegrees: 35,
              azimuthDegrees: 270,
              panelsCount: 1,
              yearlyEnergyDcKwh: 400,
              segmentIndex: 1,
            },
          ],
        },
      ],
    },
  });
}

function segment(azimuth: number, quantiles: number[], latitude: number, longitude: number) {
  return {
    pitchDegrees: 35,
    azimuthDegrees: azimuth,
    stats: {
      areaMeters2: 20,
      sunshineQuantiles: quantiles,
      groundAreaMeters2: 16,
    },
    center: { latitude, longitude },
    boundingBox: {
      sw: { latitude: latitude - 0.0001, longitude: longitude - 0.0001 },
      ne: { latitude: latitude + 0.0001, longitude: longitude + 0.0001 },
    },
    planeHeightAtCenterMeters: 6,
  };
}

function panel(energy: number, segmentIndex: number, latitude: number, longitude: number) {
  return {
    center: { latitude, longitude },
    orientation: "LANDSCAPE",
    yearlyEnergyDcKwh: energy,
    segmentIndex,
  };
}
