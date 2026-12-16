import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../src/config.js";
import { illustrativeMonthlyPayment } from "../src/pricing/finance.js";
import { LIFESTYLE_LOADS, lifestyleAnnualUsage } from "../src/pricing/lifestyle.js";
import { createQuote } from "../src/pricing/quote.js";
import { calculateSavings } from "../src/pricing/savings.js";
import { analyseRoof } from "../src/roof/analyse.js";
import { buildInsights, getRoofProfile } from "../src/solar/mock.js";

const price = { low: 8000, central: 9000, high: 10000 };

describe("lifestyle presets", () => {
  it("adds an EV charger and a heat pump on top of the bill figure", () => {
    expect(lifestyleAnnualUsage(3700, {})).toBe(3700);
    expect(lifestyleAnnualUsage(3700, { evCharger: true })).toBe(3700 + LIFESTYLE_LOADS.evChargerKwh);
    expect(lifestyleAnnualUsage(3700, { heatPump: true })).toBe(3700 + LIFESTYLE_LOADS.heatPumpKwh);
    expect(lifestyleAnnualUsage(3700, { evCharger: true, heatPump: true })).toBe(
      3700 + LIFESTYLE_LOADS.evChargerKwh + LIFESTYLE_LOADS.heatPumpKwh,
    );
    expect(LIFESTYLE_LOADS.evChargerKwh).toBe(2500);
    expect(LIFESTYLE_LOADS.heatPumpKwh).toBe(3500);
  });

  it("raises daytime self-consumption when someone works from home", () => {
    const shared = {
      annualGenerationKwh: 3474.28,
      annualUsageKwh: 3700,
      batteryKwh: 5,
      smartOffPeak: false,
      batteryOnly: false,
    };
    const atWork = calculateSavings(shared, price, DEFAULT_CONFIG);
    const atHome = calculateSavings({ ...shared, workFromHome: true }, price, DEFAULT_CONFIG);
    expect(atHome.selfConsumedKwh).toBeGreaterThan(atWork.selfConsumedKwh);
    expect(atHome.annualGenerationKwh).toBe(atWork.annualGenerationKwh);
    expect(atHome.exportedKwh).toBeLessThan(atWork.exportedKwh);
  });
});

describe("smart off-peak comparison", () => {
  it("shows a higher yearly saving on the smart tariff when a battery is included", () => {
    const insights = buildInsights(getRoofProfile("london-semi"), {
      latitude: 51.43598,
      longitude: 0.02155,
    });
    const quote = createQuote({
      insights,
      annualUsageKwh: 3700,
      includeBattery: true,
      batteryOnly: false,
      smartOffPeak: false,
      asOf: "2026-12-12",
    });
    const smart = quote.tariffComparison.smartOffPeak;
    expect(smart).not.toBeNull();
    expect(quote.tariffComparison.extraAnnualSavingPounds).toBeGreaterThan(0);
    expect(smart?.firstYearSavingPounds).toBe(
      quote.tariffComparison.standard.firstYearSavingPounds + quote.tariffComparison.extraAnnualSavingPounds,
    );
    expect(quote.tariffComparison.paybackImprovementYears).toBeGreaterThan(0);
    expect(quote.savings.firstYearSavingPounds).toBe(quote.tariffComparison.standard.firstYearSavingPounds);
  });

  it("leaves the smart tariff out when there is no battery to charge", () => {
    const insights = buildInsights(getRoofProfile("london-semi"), {
      latitude: 51.43598,
      longitude: 0.02155,
    });
    const quote = createQuote({
      insights,
      annualUsageKwh: 3700,
      includeBattery: false,
      batteryOnly: false,
      smartOffPeak: true,
      asOf: "2026-12-12",
    });
    expect(quote.tariffComparison.smartOffPeak).toBeNull();
    expect(quote.tariffComparison.extraAnnualSavingPounds).toBe(0);
  });
});

describe("illustrative finance", () => {
  it("splits a zero-rate balance into equal months", () => {
    const example = illustrativeMonthlyPayment(12000, 0, 5);
    expect(example.monthlyPounds).toBe(200);
    expect(example.totalRepaidPounds).toBe(12000);
  });

  it("prices a 6.9% example above a straight split, and repays more than the balance", () => {
    const example = illustrativeMonthlyPayment(9010, 0.069, 10);
    const straight = Math.round(9010 / 120);
    expect(example.years).toBe(10);
    expect(example.apr).toBe(0.069);
    expect(example.monthlyPounds).toBeGreaterThan(straight);
    expect(example.totalRepaidPounds).toBe(example.monthlyPounds * 120);
    expect(example.totalRepaidPounds).toBeGreaterThan(9010);
  });

  it("attaches 5-year and 10-year examples to a quote, with the compliance line", () => {
    const insights = buildInsights(getRoofProfile("london-semi"), {
      latitude: 51.43598,
      longitude: 0.02155,
    });
    const quote = createQuote({
      insights,
      annualUsageKwh: 3700,
      includeBattery: true,
      batteryOnly: false,
      smartOffPeak: false,
      asOf: "2026-12-12",
    });
    expect(quote.finance.examples.map((item) => item.years)).toEqual([5, 10]);
    expect(quote.finance.apr).toBe(0.069);
    expect(quote.finance.disclaimer).toContain("does not arrange or advise on finance");
    expect(quote.finance.disclaimer).not.toContain("\u2014");
    const ten = quote.finance.examples[1];
    expect(ten?.monthlyPounds).toBe(illustrativeMonthlyPayment(quote.price.displayCentralIncVat, 0.069, 10).monthlyPounds);
  });
});

describe("roof slope toggles", () => {
  const insights = buildInsights(getRoofProfile("london-semi"), {
    latitude: 51.43598,
    longitude: 0.02155,
  });

  it("drops the west slope when the homeowner switches it off", () => {
    const full = analyseRoof(insights, 3700);
    const southOnly = analyseRoof(insights, 3700, undefined, undefined, {
      disabledOrientations: ["west"],
    });
    expect(full.panelCount).toBe(8);
    expect(southOnly.panelCount).toBe(6);
    expect(southOnly.usedGroups.map((group) => group.orientation)).toEqual(["south"]);
    expect(southOnly.offGroups.map((group) => group.orientation)).toEqual(["west"]);
    expect(southOnly.kwp).toBeLessThan(full.kwp);
    expect(southOnly.annualGenerationKwh).toBeLessThan(full.annualGenerationKwh);
    expect(southOnly.unusedGroups.map((group) => group.orientation)).toContain("north");
  });

  it("keeps a switched-off slope out of the priced quote", () => {
    const quote = createQuote({
      insights,
      annualUsageKwh: 3700,
      includeBattery: true,
      batteryOnly: false,
      smartOffPeak: false,
      disabledOrientations: ["west"],
      asOf: "2026-12-12",
    });
    expect(quote.roof?.panelCount).toBe(6);
    expect(quote.price.displayCentralIncVat).toBeLessThan(9010);
  });
});
