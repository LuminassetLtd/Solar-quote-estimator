import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "../src/config.js";
import {
  batteryBandForBedrooms,
  batteryBandForKwp,
  batteryInstallPrice,
  solarInstallPrice,
} from "../src/pricing/battery.js";

const config = DEFAULT_CONFIG;

describe("battery size bands", () => {
  it("sizes a new solar system at the stated kWp boundaries", () => {
    expect(batteryBandForKwp(0, config).id).toBe("small");
    expect(batteryBandForKwp(4, config).id).toBe("small");
    expect(batteryBandForKwp(4.01, config).id).toBe("medium");
    expect(batteryBandForKwp(6, config).id).toBe("medium");
    expect(batteryBandForKwp(6.01, config).id).toBe("large");
    expect(batteryBandForKwp(8, config).id).toBe("large");
    expect(batteryBandForKwp(8.01, config).id).toBe("extra-large");
  });

  it("uses the published default usable kWh", () => {
    expect(batteryBandForKwp(3.6, config).defaultKwh).toBe(5);
    expect(batteryBandForKwp(4.5, config).defaultKwh).toBe(10);
    expect(batteryBandForKwp(7, config).defaultKwh).toBe(13.5);
    expect(batteryBandForKwp(10, config).defaultKwh).toBe(20);
  });

  it("sizes a battery-only home by bedrooms", () => {
    expect(batteryBandForBedrooms(1, config).id).toBe("small");
    expect(batteryBandForBedrooms(2, config).id).toBe("medium");
    expect(batteryBandForBedrooms(3, config).id).toBe("medium");
    expect(batteryBandForBedrooms(4, config).id).toBe("large");
    expect(batteryBandForBedrooms(5, config).id).toBe("large");
    expect(batteryBandForBedrooms(6, config).id).toBe("extra-large");
    expect(batteryBandForBedrooms(8, config).id).toBe("extra-large");
  });
});

describe("battery and solar prices", () => {
  const battery = config.battery;

  it("prices a retrofit battery as £2,200 plus £300 per kWh", () => {
    expect(batteryInstallPrice(5, "retrofit", battery)).toBe(2200 + 300 * 5);
    expect(batteryInstallPrice(10, "retrofit", battery)).toBe(2200 + 300 * 10);
    expect(batteryInstallPrice(13.5, "retrofit", battery)).toBe(2200 + 300 * 13.5);
  });

  it("prices a battery fitted with new solar as £400 plus £270 per kWh", () => {
    expect(batteryInstallPrice(5, "with-new-solar", battery)).toBe(400 + 270 * 5);
    expect(batteryInstallPrice(10, "with-new-solar", battery)).toBe(400 + 270 * 10);
  });

  it("prices solar as a fixed allowance plus a rate per kWp", () => {
    expect(solarInstallPrice(3.6, config.solar.fixedPounds, config.solar.perKwpPounds)).toBe(
      Math.round(2400 + 1350 * 3.6),
    );
    expect(solarInstallPrice(0, config.solar.fixedPounds, config.solar.perKwpPounds)).toBe(0);
  });
});
