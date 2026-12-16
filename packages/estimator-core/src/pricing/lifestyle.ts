/** Extra yearly electricity for a typical home charger or heat pump. */
export const LIFESTYLE_LOADS = {
  evChargerKwh: 2500,
  heatPumpKwh: 3500,
} as const;

export interface LifestyleFlags {
  evCharger?: boolean;
  heatPump?: boolean;
}

/** Bill usage plus the selected home loads. Work from home does not add kWh. */
export function lifestyleAnnualUsage(baseKwh: number, flags: LifestyleFlags = {}): number {
  const extra =
    (flags.evCharger ? LIFESTYLE_LOADS.evChargerKwh : 0) +
    (flags.heatPump ? LIFESTYLE_LOADS.heatPumpKwh : 0);
  return Math.round(baseKwh + extra);
}
