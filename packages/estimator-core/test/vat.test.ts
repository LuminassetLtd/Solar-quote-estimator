import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../src/config.js";
import { vatLabel, vatRateForDate, vatRateForInstant } from "../src/pricing/vat.js";

describe("VAT date logic", () => {
  const vat = DEFAULT_CONFIG.vat;

  it("keeps 0% through 31 March 2027", () => {
    expect(vatRateForDate("2026-12-12", vat)).toBe(0);
    expect(vatRateForDate("2027-03-31", vat)).toBe(0);
  });

  it("moves to 5% on 1 April 2027", () => {
    expect(vatRateForDate("2027-04-01", vat)).toBe(0.05);
    expect(vatRateForDate("2028-01-01", vat)).toBe(0.05);
  });

  it("uses the Europe/London civil date around the boundary", () => {
    expect(vatRateForInstant(new Date("2027-03-31T22:30:00Z"), vat)).toBe(0);
    expect(vatRateForInstant(new Date("2027-03-31T23:30:00Z"), vat)).toBe(0.05);
  });

  it("honours a replacement end date and rate", () => {
    const custom = { zeroRatedThrough: "2026-01-01", rateThroughZeroPeriod: 0, rateAfter: 0.2 };
    expect(vatRateForDate("2026-01-01", custom)).toBe(0);
    expect(vatRateForDate("2026-01-02", custom)).toBe(0.2);
  });

  it("describes the rate in UK English without an em dash", () => {
    const before = vatLabel(0, vat);
    const after = vatLabel(0.05, vat);
    expect(before).toContain("0%");
    expect(before).toContain("31 March 2027");
    expect(after).toContain("5%");
    expect(before + after).not.toContain("\u2014");
  });
});
