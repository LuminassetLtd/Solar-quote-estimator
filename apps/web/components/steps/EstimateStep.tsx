"use client";

import {
  DEFAULT_CONFIG,
  customerCopy,
  type BatteryBandId,
  type Quote,
} from "@luminasset/estimator-core";
import { useState, type ReactNode } from "react";
import { gbp, kwh, yearsLabel } from "@/lib/format";
import { GhostButton, GoldButton } from "../ui";

export function EstimateStep({
  quote,
  panelTouched,
  bedrooms,
  onPanelCount,
  onIncludeBattery,
  onBatteryKwh,
  onSmartOffPeak,
  onBedrooms,
  onBack,
  onSurvey,
  onQuoteCheck,
  onSave,
  savePrompt,
}: {
  quote: Quote;
  panelTouched: boolean;
  bedrooms: number;
  onPanelCount: (count: number | null) => void;
  onIncludeBattery: (include: boolean) => void;
  onBatteryKwh: (kwh: number | null) => void;
  onSmartOffPeak: (on: boolean) => void;
  onBedrooms: (bedrooms: number) => void;
  onBack: () => void;
  onSurvey: () => void;
  onQuoteCheck: () => void;
  onSave: () => void;
  savePrompt?: ReactNode;
}) {
  const [explain, setExplain] = useState(false);
  const roof = quote.roof;
  const batteryOn = Boolean(quote.battery);
  const payback = quote.savings.payback;

  return (
    <div className="rise">
      <button type="button" className="text-sm font-semibold text-gold-deep" onClick={onBack}>
        ← Back
      </button>
      <p className="mt-3 text-sm font-semibold uppercase tracking-[0.16em] text-gold-deep">Your estimate</p>
      <h1 className="mt-2 font-display text-4xl leading-tight text-ink">{quote.summary}</h1>

      <section className="mt-5 rounded-3xl bg-ink px-5 py-5 text-paper">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-bright">Estimated market price</p>
        <p className="mt-2 font-display text-4xl leading-none" data-testid="price-range">
          {gbp(quote.price.displayLowIncVat)} to {gbp(quote.price.displayHighIncVat)}
        </p>
        <p className="mt-3 text-sm text-paper/80">
          Central estimate {gbp(quote.price.displayCentralIncVat)}, including VAT at {Math.round(quote.vatRate * 100)}%.
        </p>
        <p className="mt-3 text-sm text-gold-bright">{customerCopy.estimateDisclaimer}</p>
      </section>

      {savePrompt}

      <p className="mt-4 text-lg text-ink" data-testid="saving-line">
        {quote.savings.firstYearSavingPounds > 0
          ? `About ${gbp(quote.savings.firstYearSavingPounds)} off the electricity bill in year one.`
          : "Turn on smart off-peak charging to see a bill saving for this battery."}
      </p>
      {payback.centralYears !== null ? (
        <p className="mt-1 text-sm text-stone">
          Payback is about {yearsLabel(payback.goodYears)} to {yearsLabel(payback.cautiousYears)}, with a central estimate of {yearsLabel(payback.centralYears)}.
        </p>
      ) : null}

      {quote.mode === "solar" && roof ? (
        <div className="mt-6">
          <div className="flex items-center justify-between">
            <p className="font-semibold">Panels</p>
            <p className="text-sm text-stone">
              {roof.panelCount} panels, {roof.kwp} kWp
            </p>
          </div>
          <div className="mt-2 flex items-center gap-3">
            <button
              type="button"
              aria-label="Fewer panels"
              data-testid="panel-decrement"
              className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-line bg-card text-xl disabled:opacity-40"
              disabled={roof.panelCount <= 1}
              onClick={() => onPanelCount(roof.panelCount - 1)}
            >
              −
            </button>
            <p className="min-w-16 text-center font-display text-3xl">{roof.panelCount}</p>
            <button
              type="button"
              aria-label="More panels"
              data-testid="panel-increment"
              className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-line bg-card text-xl disabled:opacity-40"
              disabled={roof.panelCount >= roof.usablePanelCount}
              onClick={() => onPanelCount(roof.panelCount + 1)}
            >
              +
            </button>
            <p className="text-sm text-stone">Up to {roof.usablePanelCount} on the sunny slopes.</p>
          </div>
          {panelTouched ? (
            <button type="button" className="mt-2 text-sm font-semibold text-gold-deep" onClick={() => onPanelCount(null)}>
              Reset to the suggested number
            </button>
          ) : null}
          {roof.limitedByRoof ? (
            <p className="mt-2 text-sm text-stone">That is every panel we would place on a worthwhile slope.</p>
          ) : null}
        </div>
      ) : (
        <BedroomPicker bedrooms={bedrooms} onBedrooms={onBedrooms} />
      )}

      {quote.mode === "solar" ? (
        <div className="mt-5 grid grid-cols-2 gap-2" role="group" aria-label="Battery">
          <button
            type="button"
            data-testid="with-battery"
            aria-pressed={batteryOn}
            className={`h-12 rounded-full text-sm font-semibold ${batteryOn ? "bg-ink text-paper" : "bg-card text-ink ring-1 ring-line"}`}
            onClick={() => onIncludeBattery(true)}
          >
            With battery
          </button>
          <button
            type="button"
            data-testid="panels-only"
            aria-pressed={!batteryOn}
            className={`h-12 rounded-full text-sm font-semibold ${!batteryOn ? "bg-ink text-paper" : "bg-card text-ink ring-1 ring-line"}`}
            onClick={() => onIncludeBattery(false)}
          >
            Panels only
          </button>
        </div>
      ) : null}

      {quote.battery ? (
        <div className="mt-5">
          <p className="font-semibold">Battery size</p>
          <p className="mt-1 text-sm text-stone">
            {batterySuggestion(quote.battery)}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {DEFAULT_CONFIG.batteryOptions.map((option) => {
              const selected = option.kwh === quote.battery?.usableKwh;
              return (
                <button
                  key={option.kwh}
                  type="button"
                  aria-pressed={selected}
                  className={`h-10 rounded-full px-3 text-sm font-semibold ${selected ? "bg-gold text-ink" : "bg-card text-ink ring-1 ring-line"}`}
                  onClick={() => onBatteryKwh(option.kwh)}
                >
                  {formatKwh(option.kwh)} kWh
                </button>
              );
            })}
          </div>
          {quote.battery.usableKwh !== quote.battery.recommendedKwh ? (
            <button type="button" className="mt-2 text-sm font-semibold text-gold-deep" onClick={() => onBatteryKwh(null)}>
              Use the suggested {formatKwh(quote.battery.recommendedKwh)} kWh
            </button>
          ) : null}
        </div>
      ) : null}

      {batteryOn ? (
        <label className="mt-5 flex items-start gap-3 rounded-2xl border border-line bg-card p-4 text-sm">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4 accent-gold-deep"
            checked={quote.savings.smartOffPeak}
            onChange={(event) => onSmartOffPeak(event.target.checked)}
          />
          <span>
            <span className="block font-semibold text-ink">Smart off-peak charging</span>
            <span className="text-stone">
              Charge spare battery capacity overnight at {pence(DEFAULT_CONFIG.tariffs.offPeakPoundsPerKwh)} and count only the saving against the {pence(DEFAULT_CONFIG.tariffs.importPoundsPerKwh)} import rate.
            </span>
          </span>
        </label>
      ) : null}

      <button
        type="button"
        className="mt-5 text-sm font-semibold text-gold-deep underline decoration-gold underline-offset-4"
        aria-expanded={explain}
        data-testid="explain-savings"
        onClick={() => setExplain((open) => !open)}
      >
        {explain ? "Hide the savings" : "Explain the savings"}
      </button>
      {explain ? <Explain quote={quote} /> : null}

      <div className="mt-8 space-y-3">
        <GoldButton type="button" className="w-full" data-testid="book-survey" onClick={onSurvey}>
          Book the £120 site survey
        </GoldButton>
        <p className="text-sm leading-relaxed text-stone">{customerCopy.surveySuitability}</p>
        <GhostButton type="button" className="w-full" data-testid="quote-check" onClick={onQuoteCheck}>
          Check a quote I already have
        </GhostButton>
        <button type="button" className="w-full text-sm font-semibold text-gold-deep" onClick={onSave}>
          Save your estimate
        </button>
      </div>

      <p className="mt-6 text-sm leading-relaxed text-stone">{customerCopy.independence}</p>
    </div>
  );
}

function BedroomPicker({ bedrooms, onBedrooms }: { bedrooms: number; onBedrooms: (bedrooms: number) => void }) {
  return (
    <div className="mt-6">
      <p className="font-semibold">Bedrooms</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {[1, 2, 3, 4, 5, 6].map((count) => (
          <button
            key={count}
            type="button"
            aria-pressed={bedrooms === count}
            className={`h-10 rounded-full px-3 text-sm font-semibold ${bedrooms === count ? "bg-ink text-paper" : "bg-card ring-1 ring-line"}`}
            onClick={() => onBedrooms(count)}
          >
            {count === 6 ? "6+" : count}
          </button>
        ))}
      </div>
    </div>
  );
}

function Explain({ quote }: { quote: Quote }) {
  const savings = quote.savings;
  return (
    <div className="mt-3 space-y-4 rounded-3xl border border-line bg-card p-4 text-sm leading-relaxed">
      <dl className="space-y-2">
        <Row label="Estimated generation" value={quote.mode === "battery-only" ? "No new panels" : kwh(savings.annualGenerationKwh)} />
        <Row label="Used in the home" value={`${kwh(savings.selfConsumedKwh)} (${Math.round(savings.selfConsumptionRate * 100)}%)`} />
        <Row label="Exported" value={kwh(savings.exportedKwh)} />
        <Row label="Import bill avoided" value={gbp(savings.importAvoidedPounds)} />
        <Row label="Export income" value={gbp(savings.exportIncomePounds)} />
        {savings.smartOffPeak ? <Row label="Off-peak charging" value={gbp(savings.offPeakSavingPounds)} /> : null}
        <Row label="First-year saving" value={gbp(savings.firstYearSavingPounds)} />
        <Row label={`${savings.projectionYears}-year cumulative`} value={gbp(savings.cumulativeSavingPounds)} />
        <Row label="Solar, before VAT" value={gbp(quote.price.solarExVat)} />
        <Row label="Battery, before VAT" value={gbp(quote.price.batteryExVat)} />
      </dl>
      <p className="text-stone">{quote.hardwareNote}</p>
      <ul className="list-disc space-y-1 pl-4 text-stone">
        {quote.assumptions.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-stone">{label}</dt>
      <dd className="font-semibold text-ink">{value}</dd>
    </div>
  );
}

function formatKwh(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function pence(pounds: number): string {
  const penceValue = Math.round(pounds * 1000) / 10;
  return Number.isInteger(penceValue) ? `${penceValue}p` : `${penceValue.toFixed(1)}p`;
}

function bandRange(id: BatteryBandId): string {
  return DEFAULT_CONFIG.bands.find((band) => band.id === id)?.rangeLabel ?? "";
}

function batterySuggestion(battery: NonNullable<Quote["battery"]>): string {
  const size = `${battery.bandLabel.toLowerCase()}, ${formatKwh(battery.recommendedKwh)} kWh`;
  const range = bandRange(battery.recommendedBandId);
  const duplicatesSize = range.toLowerCase() === `about ${formatKwh(battery.recommendedKwh)} kwh`;
  const rangeText = duplicatesSize ? "" : `, in the ${range} band`;
  return `Suggested for this home: ${size}${rangeText}. The installer confirms the final size at survey.`;
}
