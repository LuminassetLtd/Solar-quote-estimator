"use client";

import { LIFESTYLE_LOADS } from "@luminasset/estimator-core";

export function LifestyleChips({
  evCharger,
  heatPump,
  workFromHome,
  onEvCharger,
  onHeatPump,
  onWorkFromHome,
}: {
  evCharger: boolean;
  heatPump: boolean;
  workFromHome: boolean;
  onEvCharger: () => void;
  onHeatPump: () => void;
  onWorkFromHome: () => void;
}) {
  return (
    <div className="mt-3">
      <p className="text-sm font-semibold text-ink">Home lifestyle</p>
      <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label="Home lifestyle">
        <Chip pressed={evCharger} testId="lifestyle-ev" onClick={onEvCharger}>
          EV charger
        </Chip>
        <Chip pressed={heatPump} testId="lifestyle-heat-pump" onClick={onHeatPump}>
          Heat pump
        </Chip>
        <Chip pressed={workFromHome} testId="lifestyle-wfh" onClick={onWorkFromHome}>
          Work from home
        </Chip>
      </div>
      <p className="mt-2 text-sm text-stone">
        EV charger adds {LIFESTYLE_LOADS.evChargerKwh.toLocaleString("en-GB")} kWh a year. Heat pump adds{" "}
        {LIFESTYLE_LOADS.heatPumpKwh.toLocaleString("en-GB")} kWh a year. Work from home uses more of the solar during the day.
      </p>
    </div>
  );
}

function Chip({
  pressed,
  onClick,
  testId,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  testId: string;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      data-testid={testId}
      onClick={onClick}
      className={`h-10 rounded-full px-3 text-sm font-semibold ${pressed ? "bg-ink text-paper" : "bg-card text-ink ring-1 ring-line"}`}
    >
      {children}
    </button>
  );
}
