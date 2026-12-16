import { customerCopy } from "@luminasset/estimator-core";

export function HelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-40 grid place-items-end bg-ink/50 p-3 sm:place-items-center"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-title"
        className="max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-3xl bg-card p-6 text-ink shadow-card"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="help-title" className="font-display text-3xl leading-tight">
            How this estimate works
          </h2>
          <button type="button" className="h-10 rounded-full px-3 text-sm font-semibold" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="mt-4 space-y-3 text-sm leading-relaxed text-stone">
          <p>Enter a postcode, pick the address, then drag the map so the crosshair sits on the roof. No sign-up and no personal details are needed to see the numbers.</p>
          <p>We read the roof slopes, keep the ones that face the sun, and size the panels to the yearly electricity use you enter. Tap a sunny slope to leave it out. North-facing slopes stay unused. You can add an EV charger, a heat pump, or work from home, then compare a standard tariff with a smart overnight battery tariff.</p>
          <p>A postcode also starts desktop checks for the energy certificate, conservation and listed-building constraints, and flood zone. They are indicative. The site survey confirms the property.</p>
          <p>{customerCopy.estimateDisclaimer}</p>
          <p>{customerCopy.independence}</p>
          <p>
            <strong className="font-semibold text-ink">{customerCopy.surveyTitle}</strong> {customerCopy.surveySuitability}
          </p>
          <p>{customerCopy.quoteCheck}</p>
          <p>{customerCopy.demoMode}</p>
        </div>
      </div>
    </div>
  );
}
