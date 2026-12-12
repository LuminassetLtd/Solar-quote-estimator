"use client";

import {
  typicalUsageForBedrooms,
  type OrientationGroup,
  type Quote,
} from "@luminasset/estimator-core";
import { useState } from "react";
import { kwh } from "@/lib/format";
import { GoldButton, IconButton, inputClass } from "../ui";

export function RoofStep({
  quote,
  showUnused,
  sourceNote,
  onToggleUnused,
  onUsage,
  onBedrooms,
  bedrooms,
  onBatteryOnly,
  onBack,
  onNext,
}: {
  quote: Quote;
  showUnused: boolean;
  sourceNote: string;
  onToggleUnused: () => void;
  onUsage: (kwh: number) => void;
  onBedrooms: (bedrooms: number) => void;
  bedrooms: number;
  onBatteryOnly: () => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const roof = quote.roof;
  const used = roof?.usedGroups ?? [];
  const unused = roof?.unusedGroups ?? [];

  return (
    <div className="rise">
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-gold-deep">Your roof</p>
      <h1 className="mt-3 font-display text-4xl leading-[1.1] text-ink">
        {roof && roof.panelCount > 0 ? roof.headline : "This roof has no worthwhile place for panels"}
      </h1>
      <UsageEditor usage={quote.usageKwh} onUsage={onUsage} />
      <p className="mt-2 text-sm text-stone">{sourceNote}</p>

      <ul className="mt-5 space-y-2">
        {used.map((group) => (
          <SlopeRow key={group.orientation} group={group} />
        ))}
        {showUnused
          ? unused.map((group) => <SlopeRow key={group.orientation} group={group} />)
          : null}
      </ul>

      {unused.length > 0 ? (
        <button
          type="button"
          className="mt-3 text-sm font-semibold text-gold-deep underline-offset-4 hover:underline"
          onClick={onToggleUnused}
          data-testid="toggle-unused"
        >
          {showUnused ? "Hide unused roof space" : "Show unused roof space"}
        </button>
      ) : null}

      <section className="mt-6 rounded-3xl border border-line bg-card p-4">
        <h2 className="font-semibold text-ink">Already have solar, or no suitable roof?</h2>
        <p className="mt-1 text-sm text-stone">Size a battery on its own by the number of bedrooms. This uses the standalone battery price, not a new panel system.</p>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Bedrooms">
          {[1, 2, 3, 4, 5, 6].map((count) => (
            <button
              key={count}
              type="button"
              aria-pressed={bedrooms === count}
              className={`h-10 rounded-full px-3 text-sm font-semibold ${bedrooms === count ? "bg-ink text-paper" : "bg-paper text-ink"}`}
              onClick={() => onBedrooms(count)}
            >
              {count === 6 ? "6+" : count} bed
            </button>
          ))}
        </div>
        <button
          type="button"
          className="mt-3 text-sm font-semibold text-gold-deep underline-offset-4 hover:underline"
          onClick={onBatteryOnly}
          data-testid="battery-only"
        >
          See a battery-only estimate
        </button>
      </section>

      <div className="mt-6 flex items-center gap-3">
        <IconButton type="button" aria-label="Back to the roof pin" onClick={onBack}>
          ←
        </IconButton>
        <GoldButton type="button" className="flex-1" data-testid="next-estimate" onClick={onNext} disabled={!roof || roof.panelCount < 1}>
          Next, view your estimate
        </GoldButton>
      </div>
    </div>
  );
}

function UsageEditor({ usage, onUsage }: { usage: number; onUsage: (kwh: number) => void }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(usage));

  if (!editing) {
    return (
      <button
        type="button"
        data-testid="usage-edit"
        className="mt-3 text-left text-lg text-ink underline decoration-gold decoration-2 underline-offset-4"
        onClick={() => {
          setDraft(String(usage));
          setEditing(true);
        }}
      >
        For your ~{usage.toLocaleString("en-GB")} kWh yearly electricity use
      </button>
    );
  }

  return (
    <form
      className="mt-4 rounded-3xl border border-line bg-card p-4"
      onSubmit={(event) => {
        event.preventDefault();
        const next = Number(draft);
        if (Number.isFinite(next) && next >= 500 && next <= 25000) {
          onUsage(Math.round(next));
          setEditing(false);
        }
      }}
    >
      <label className="text-sm font-medium" htmlFor="usage">
        Yearly electricity use (kWh)
      </label>
      <input
        id="usage"
        className={`${inputClass} mt-2`}
        inputMode="numeric"
        type="number"
        min={500}
        max={25000}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
      />
      <p className="mt-3 text-sm text-stone">Or start from a typical home. You can still type the figure from a bill.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {[1, 2, 3, 4, 5].map((beds) => (
          <button
            key={beds}
            type="button"
            className="rounded-full bg-paper px-3 py-1 text-sm"
            onClick={() => setDraft(String(typicalUsageForBedrooms(beds)))}
          >
            {beds} bed, {kwh(typicalUsageForBedrooms(beds))}
          </button>
        ))}
      </div>
      <GoldButton type="submit" className="mt-4 h-10">
        Update use
      </GoldButton>
    </form>
  );
}

function SlopeRow({ group }: { group: OrientationGroup }) {
  const used = group.suggestedPanels > 0;
  return (
    <li className="flex items-start gap-3 rounded-2xl border border-line bg-card px-4 py-3">
      <span
        className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm ${used ? "bg-gold/20 text-gold-deep" : "bg-paper text-stone"}`}
        aria-hidden="true"
      >
        {used ? "✓" : "·"}
      </span>
      <div>
        <p className="font-semibold text-ink">
          {group.label}
          <span className="font-normal text-stone">
            {" "}
            · {used ? `${group.suggestedPanels} ${group.suggestedPanels === 1 ? "panel" : "panels"}` : "Not used"}
          </span>
        </p>
        <p className="text-sm text-stone">{group.reason}</p>
      </div>
    </li>
  );
}
