"use client";

import {
  customerCopy,
  typicalUsageForBedrooms,
  type CompassOrientation,
  type OrientationGroup,
  type Quote,
} from "@luminasset/estimator-core";
import { useEffect, useState, type FormEvent } from "react";
import { kwh } from "@/lib/format";
import { LifestyleChips } from "../LifestyleChips";
import { RoofDiagram } from "../RoofDiagram";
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
  onToggleSlope,
  evCharger,
  heatPump,
  workFromHome,
  onEvCharger,
  onHeatPump,
  onWorkFromHome,
  baseUsageKwh,
  postcode,
  addressLabel,
  verifiedLabel,
  onVerifiedUsage,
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
  onToggleSlope: (orientation: CompassOrientation) => void;
  evCharger: boolean;
  heatPump: boolean;
  workFromHome: boolean;
  onEvCharger: () => void;
  onHeatPump: () => void;
  onWorkFromHome: () => void;
  baseUsageKwh: number;
  postcode: string | null;
  addressLabel: string | null;
  verifiedLabel: string | null;
  onVerifiedUsage: (kwhValue: number, maskedMpan: string) => void;
}) {
  const roof = quote.roof;
  const toggleable = roof?.groups.filter((group) => group.usable) ?? [];
  const unused = roof?.unusedGroups ?? [];

  return (
    <div className="rise">
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-gold-deep">Your roof</p>
      <h1 className="mt-3 font-display text-4xl leading-[1.1] text-ink">
        {roof && roof.panelCount > 0 ? roof.headline : "This roof has no worthwhile place for panels"}
      </h1>
      <UsageEditor
        usage={baseUsageKwh}
        totalUsage={quote.usageKwh}
        onUsage={onUsage}
        postcode={postcode}
        addressLabel={addressLabel}
        verifiedLabel={verifiedLabel}
        onVerifiedUsage={onVerifiedUsage}
      />
      <LifestyleChips
        evCharger={evCharger}
        heatPump={heatPump}
        workFromHome={workFromHome}
        onEvCharger={onEvCharger}
        onHeatPump={onHeatPump}
        onWorkFromHome={onWorkFromHome}
      />
      <p className="mt-2 text-sm text-stone">{sourceNote}</p>

      {roof && roof.panelCount >= 0 ? (
        <div className="mt-4 h-56 overflow-hidden rounded-3xl border border-line" data-testid="roof-plan">
          <RoofDiagram analysis={roof} onToggle={onToggleSlope} />
        </div>
      ) : null}
      <p className="mt-2 text-sm text-stone">Tap a sunny slope on the plan, or the row below, to include it or leave it out.</p>

      <ul className="mt-4 space-y-2">
        {toggleable.map((group) => (
          <SlopeRow key={group.orientation} group={group} onToggle={() => onToggleSlope(group.orientation)} />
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
          {showUnused ? "Hide unused slopes" : "Show unused slopes"}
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

function UsageEditor({
  usage,
  totalUsage,
  onUsage,
  postcode,
  addressLabel,
  verifiedLabel,
  onVerifiedUsage,
}: {
  usage: number;
  totalUsage: number;
  onUsage: (kwh: number) => void;
  postcode: string | null;
  addressLabel: string | null;
  verifiedLabel: string | null;
  onVerifiedUsage: (kwhValue: number, maskedMpan: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(String(usage));
  const [consentOpen, setConsentOpen] = useState(false);

  if (!editing) {
    return (
      <>
      <button
        type="button"
        data-testid="usage-edit"
        className="mt-3 text-left text-lg text-ink underline decoration-gold decoration-2 underline-offset-4"
        onClick={() => {
          setDraft(String(usage));
          setEditing(true);
        }}
      >
        For your ~{totalUsage.toLocaleString("en-GB")} kWh yearly electricity use
      </button>
      {verifiedLabel ? (
        <p className="mt-2 text-sm font-semibold text-gold-deep" data-testid="usage-badge">
          {verifiedLabel}
        </p>
      ) : null}
      <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="range"
          min={500}
          max={15000}
          step={10}
          value={Math.min(15000, Math.max(500, usage))}
          aria-label="Yearly electricity use"
          data-testid="usage-slider"
          className="w-full accent-gold-deep"
          onChange={(event) => onUsage(Number(event.target.value))}
        />
        <button
          type="button"
          data-testid="fetch-usage"
          className="h-10 shrink-0 rounded-full border border-line bg-card px-4 text-sm font-semibold"
          onClick={() => setConsentOpen((open) => !open)}
        >
          Fetch my real electricity usage
        </button>
      </div>
      {consentOpen ? (
        <UsageConsent
          postcode={postcode}
          addressLabel={addressLabel}
          onApply={(kwhValue, maskedMpan) => {
            onVerifiedUsage(kwhValue, maskedMpan);
            setConsentOpen(false);
          }}
        />
      ) : null}
    </>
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
        Yearly use from your bill (kWh)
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

function UsageConsent({
  postcode,
  addressLabel,
  onApply,
}: {
  postcode: string | null;
  addressLabel: string | null;
  onApply: (kwhValue: number, maskedMpan: string) => void;
}) {
  const [consent, setConsent] = useState(false);
  const [email, setEmail] = useState("");
  const [requireEmail, setRequireEmail] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<"electralink_mock" | "electralink_live" | null>(null);

  useEffect(() => {
    void fetch("/api/usage/electralink")
      .then((response) => response.json())
      .then((body: { requireEmail?: boolean; source?: "electralink_mock" | "electralink_live" }) => {
        if (typeof body.requireEmail === "boolean") setRequireEmail(body.requireEmail);
        if (body.source) setSource(body.source);
      })
      .catch(() => undefined);
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      const response = await fetch("/api/usage/electralink", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          postcode,
          addressLabel,
          consent,
          email: email || undefined,
        }),
      });
      const body = (await response.json()) as {
        eacKwh?: number;
        maskedMpan?: string;
        error?: { message?: string };
      };
      if (!response.ok || typeof body.eacKwh !== "number" || typeof body.maskedMpan !== "string") {
        setError(body.error?.message ?? "We couldn't check usage just now.");
        return;
      }
      onApply(body.eacKwh, body.maskedMpan);
    } catch {
      setError("We couldn't check usage just now.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form className="mt-3 rounded-2xl border border-line bg-card p-4" onSubmit={submit} data-testid="usage-consent-form">
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          className="mt-1 h-4 w-4 accent-gold-deep"
          checked={consent}
          data-testid="usage-consent"
          onChange={(event) => setConsent(event.target.checked)}
        />
        <span>{customerCopy.usageConsent}</span>
      </label>
      {requireEmail ? (
        <label className="mt-3 block text-sm font-medium">
          Email
          <input
            className={`${inputClass} mt-1`}
            type="email"
            required
            autoComplete="email"
            data-testid="usage-email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
      ) : null}
      <p className="mt-3 text-sm text-stone">
        {source === "electralink_live"
          ? "A live check costs £1.14. We only run it after this consent."
          : "This demo uses a sample reading and does not spend the £1.14 live lookup. Consent is still required."}
      </p>
      <p className="mt-2 text-xs text-stone">The reading goes only into the fixed savings maths, not into any generated text.</p>
      {error ? <p className="mt-2 text-sm text-gold-deep">{error}</p> : null}
      <GoldButton type="submit" className="mt-3 h-10" data-testid="usage-submit" disabled={pending || !consent}>
        {pending ? "Checking" : "Check usage"}
      </GoldButton>
    </form>
  );
}

function SlopeRow({ group, onToggle }: { group: OrientationGroup; onToggle?: () => void }) {
  const used = group.suggestedPanels > 0;
  const body = (
    <>
      <span
        className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full text-sm ${used ? "bg-gold/20 text-gold-deep" : "bg-paper text-stone"}`}
        aria-hidden="true"
      >
        {used ? "✓" : "·"}
      </span>
      <div className="text-left">
        <p className="font-semibold text-ink">
          {group.label}
          <span className="font-normal text-stone">
            {" "}
            · {used ? `${group.suggestedPanels} ${group.suggestedPanels === 1 ? "panel" : "panels"}` : group.usable ? "Left out" : "Not used"}
          </span>
        </p>
        <p className="text-sm text-stone">{group.usable && !group.selected ? "Switched off. Tap to add it back." : group.reason}</p>
      </div>
    </>
  );
  if (!onToggle) {
    return <li className="flex items-start gap-3 rounded-2xl border border-line bg-card px-4 py-3">{body}</li>;
  }
  return (
    <li>
      <button
        type="button"
        data-testid={`slope-${group.orientation}`}
        aria-pressed={group.selected}
        onClick={onToggle}
        className="flex w-full items-start gap-3 rounded-2xl border border-line bg-card px-4 py-3 text-left"
      >
        {body}
      </button>
    </li>
  );
}
