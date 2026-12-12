"use client";

import { customerCopy, type Quote } from "@luminasset/estimator-core";
import type { ReactNode } from "react";
import { gbp, kwh, yearsLabel } from "@/lib/format";

export function SummarySheet({
  quote,
  addressLabel,
  postcode,
  onBack,
  onSurvey,
  onQuoteCheck,
  verifiedLabel,
  siteChecks,
}: {
  quote: Quote;
  addressLabel: string | null;
  postcode: string | null;
  onBack: () => void;
  onSurvey: () => void;
  onQuoteCheck: () => void;
  verifiedLabel?: string | null;
  siteChecks?: ReactNode;
}) {
  const roof = quote.roof;
  const payback = quote.savings.payback;
  const faces = roof
    ? [...roof.usedGroups, ...roof.offGroups].map((group) =>
        group.selected
          ? `${group.label}: ${group.suggestedPanels} ${group.suggestedPanels === 1 ? "panel" : "panels"}`
          : `${group.label}: left out`,
      )
    : [];

  return (
    <article id="estimate-summary" className="print-sheet bg-paper text-ink">
      <header className="flex items-center justify-between rounded-3xl bg-[#0b0b0c] px-5 py-4 text-paper print:rounded-none">
        <img src="/luminasset-logo.jpg" alt="LuminAsset" className="h-20 w-20 bg-[#0b0b0c] object-contain" />
        <p className="text-right text-sm text-gold-bright">Solar estimate summary</p>
      </header>

      <div className="mt-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-gold-deep">Prepared for</p>
          <h1 className="mt-1 font-display text-3xl leading-tight">{addressLabel ?? "Your home"}</h1>
          <p className="text-stone">{postcode}</p>
        </div>
        <button type="button" className="no-print text-sm font-semibold text-gold-deep" onClick={onBack}>
          Back to the estimate
        </button>
      </div>

      <p className="mt-4 text-lg">{quote.summary}</p>
      {verifiedLabel ? <p className="mt-2 text-sm font-semibold text-gold-deep">{verifiedLabel}</p> : null}

      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <section className="rounded-3xl border border-line bg-card p-4">
          <h2 className="font-semibold">Roof faces</h2>
          {faces.length > 0 ? (
            <ul className="mt-2 space-y-1 text-sm">
              {faces.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-stone">Battery only. No new panels in this estimate.</p>
          )}
          {roof?.unusedGroups.map((group) => (
            <p key={group.orientation} className="mt-2 text-sm text-stone">
              {group.label}: not used. {group.reason}
            </p>
          ))}
        </section>
        <section className="rounded-3xl border border-line bg-card p-4 text-sm">
          <h2 className="font-semibold">System</h2>
          <p className="mt-2">
            {roof && roof.panelCount > 0
              ? `${roof.panelCount} panels, ${roof.kwp} kWp, about ${kwh(roof.annualGenerationKwh)} a year.`
              : "No new panels."}
          </p>
          <p className="mt-1">
            {quote.battery
              ? `${quote.battery.bandLabel} battery, ${quote.battery.usableKwh} kWh usable.`
              : "Panels only, no battery."}
          </p>
          <p className="mt-1 text-stone">Yearly electricity use sized to {kwh(quote.usageKwh)}.</p>
        </section>
      </div>

      <section className="mt-4 rounded-3xl bg-ink px-5 py-5 text-paper">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-gold-bright">Estimated market price</p>
        <p className="mt-2 font-display text-4xl">
          {gbp(quote.price.displayLowIncVat)} to {gbp(quote.price.displayHighIncVat)}
        </p>
        <p className="mt-2 text-sm text-paper/80">
          Central estimate {gbp(quote.price.displayCentralIncVat)}, including VAT at {Math.round(quote.vatRate * 100)}%.
        </p>
      </section>

      <section className="mt-4 text-sm leading-relaxed">
        <p>
          About {gbp(quote.savings.firstYearSavingPounds)} off the electricity bill in year one
          {quote.savings.smartOffPeak ? " on a smart off-peak battery tariff." : " on a standard tariff with SEG export."}
        </p>
        {payback.centralYears !== null ? (
          <p className="mt-1 text-stone">
            Payback is about {yearsLabel(payback.goodYears)} to {yearsLabel(payback.cautiousYears)}, with a central estimate of {yearsLabel(payback.centralYears)}.
          </p>
        ) : null}
      </section>

      {siteChecks}

      <section className="mt-5 space-y-2 text-sm">
        <p className="font-semibold">{customerCopy.surveyTitle}</p>
        <p className="text-stone">{customerCopy.surveySuitability}</p>
        <p>{customerCopy.quoteCheck}</p>
      </section>

      <div className="no-print mt-6 flex flex-col gap-3 sm:flex-row">
        <button type="button" className="h-12 rounded-full bg-gold px-5 font-semibold" onClick={() => window.print()} data-testid="print-summary">
          Print / Save PDF
        </button>
        <button type="button" className="h-12 rounded-full border border-line bg-card px-5 font-semibold" onClick={onSurvey}>
          Book the £120 site survey
        </button>
        <button type="button" className="h-12 rounded-full border border-line bg-card px-5 font-semibold" onClick={onQuoteCheck}>
          Check a quote I already have
        </button>
      </div>

      <footer className="mt-6 space-y-2 border-t border-line pt-4 text-sm text-stone">
        <p>{customerCopy.estimateDisclaimer}</p>
        <p>{customerCopy.independence}</p>
      </footer>
    </article>
  );
}
