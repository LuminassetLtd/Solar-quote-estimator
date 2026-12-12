import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../src/config.js";
import { createQuote } from "../src/pricing/quote.js";
import { calculateSavings } from "../src/pricing/savings.js";
import { buildInsights, getRoofProfile } from "../src/solar/mock.js";

describe("savings model", () => {
  it("splits generation into self-use and export, then prices both", () => {
    const savings = calculateSavings(
      {
        annualGenerationKwh: 10000,
        annualUsageKwh: 10000,
        batteryKwh: 0,
        smartOffPeak: false,
        batteryOnly: false,
      },
      { low: 9000, central: 10000, high: 11400 },
      DEFAULT_CONFIG,
    );

    expect(savings.selfConsumedKwh).toBe(3500);
    expect(savings.exportedKwh).toBe(6500);
    expect(savings.importAvoidedPounds).toBe(857.5);
    expect(savings.exportIncomePounds).toBe(975);
    expect(savings.firstYearSavingPounds).toBe(1832.5);
    expect(savings.payback.goodYears).toBeLessThan(savings.payback.centralYears ?? 0);
    expect(savings.payback.centralYears).toBeLessThan(savings.payback.cautiousYears ?? 0);
    expect(savings.cumulativeSavingPounds).toBeGreaterThan(savings.firstYearSavingPounds);
    expect(savings.projectionYears).toBe(25);
  });

  it("stores surplus in a battery up to evening demand", () => {
    const without = calculateSavings(
      {
        annualGenerationKwh: 4000,
        annualUsageKwh: 3700,
        batteryKwh: 0,
        smartOffPeak: false,
        batteryOnly: false,
      },
      { low: 1, central: 1, high: 1 },
      DEFAULT_CONFIG,
    );
    const withBattery = calculateSavings(
      {
        annualGenerationKwh: 4000,
        annualUsageKwh: 3700,
        batteryKwh: 5,
        smartOffPeak: false,
        batteryOnly: false,
      },
      { low: 1, central: 1, high: 1 },
      DEFAULT_CONFIG,
    );
    expect(withBattery.selfConsumedKwh).toBeGreaterThan(without.selfConsumedKwh);
    expect(withBattery.exportedKwh).toBeLessThan(without.exportedKwh);
    expect(withBattery.firstYearSavingPounds).toBeGreaterThan(without.firstYearSavingPounds);
  });

  it("values off-peak charging only as the gap against the import rate", () => {
    const savings = calculateSavings(
      {
        annualGenerationKwh: 0,
        annualUsageKwh: 3650,
        batteryKwh: 10,
        smartOffPeak: true,
        batteryOnly: true,
      },
      { low: 4000, central: 5000, high: 6000 },
      DEFAULT_CONFIG,
    );
    expect(savings.offPeakKwh).toBeCloseTo(4.5 * 365, 5);
    expect(savings.offPeakSavingPounds).toBeCloseTo(4.5 * 365 * 0.16, 1);
    expect(savings.importAvoidedPounds).toBe(0);
    expect(savings.exportIncomePounds).toBe(0);
  });

  it("does not invent a battery-only saving when off-peak charging is off", () => {
    const savings = calculateSavings(
      {
        annualGenerationKwh: 0,
        annualUsageKwh: 3650,
        batteryKwh: 10,
        smartOffPeak: false,
        batteryOnly: true,
      },
      { low: 4000, central: 5000, high: 6000 },
      DEFAULT_CONFIG,
    );
    expect(savings.firstYearSavingPounds).toBe(0);
    expect(savings.payback.centralYears).toBeNull();
  });
});

describe("worked solar quote", () => {
  const insights = buildInsights(getRoofProfile("london-semi"), {
    latitude: 51.43598,
    longitude: 0.02155,
  });

  it("prices 2 Coopers Lane as new solar plus a small battery at 0% VAT", () => {
    const quote = createQuote({
      insights,
      annualUsageKwh: 3700,
      includeBattery: true,
      batteryOnly: false,
      smartOffPeak: false,
      asOf: "2026-12-12",
    });

    expect(quote.roof?.panelCount).toBe(8);
    expect(quote.roof?.kwp).toBe(3.6);
    expect(quote.roof?.slopeCount).toBe(2);
    expect(quote.battery?.bandId).toBe("small");
    expect(quote.battery?.usableKwh).toBe(5);
    expect(quote.battery?.pricingMode).toBe("with-new-solar");
    expect(quote.price.solarExVat).toBe(7260);
    expect(quote.price.batteryExVat).toBe(1750);
    expect(quote.price.totalIncVat).toBe(9010);
    expect(quote.vatRate).toBe(0);
    expect(quote.price.displayLowIncVat).toBe(8100);
    expect(quote.price.displayCentralIncVat).toBe(9010);
    expect(quote.price.displayHighIncVat).toBe(10250);
    expect(quote.savings.annualGenerationKwh).toBe(3474.28);
    expect(quote.savings.selfConsumptionRate).toBe(0.69);
    expect(quote.savings.firstYearSavingPounds).toBe(749.53);
    expect(quote.savings.payback).toEqual({ goodYears: 10, centralYears: 12, cautiousYears: 16.1 });
    expect(quote.summary).toContain("8 panels");
    expect(quote.summary).toContain("3,700");
    expect(quote.disclosures.join(" ")).toContain("firm price");
    expect(quote.disclosures.join(" ")).toContain("We may receive a fee from our partner installer.");
  });

  it("applies 5% VAT after the zero-rate period", () => {
    const quote = createQuote({
      insights,
      annualUsageKwh: 3700,
      includeBattery: false,
      batteryOnly: false,
      smartOffPeak: false,
      asOf: "2027-04-01",
    });
    expect(quote.vatRate).toBe(0.05);
    expect(quote.price.totalIncVat).toBe(Math.round(quote.price.solarExVat * 1.05 * 100) / 100);
    expect(quote.battery).toBeNull();
  });

  it("moves into the medium battery band when the array passes 4 kWp", () => {
    const quote = createQuote({
      insights,
      annualUsageKwh: 3700,
      panelCount: 10,
      includeBattery: true,
      batteryOnly: false,
      smartOffPeak: false,
      asOf: "2026-12-12",
    });
    expect(quote.roof?.panelCount).toBe(10);
    expect(quote.roof?.kwp).toBe(4.5);
    expect(quote.battery?.recommendedBandId).toBe("medium");
    expect(quote.battery?.usableKwh).toBe(10);
  });
});
