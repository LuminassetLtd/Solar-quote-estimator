"use client";

import { customerCopy, type Quote } from "@luminasset/estimator-core";
import { useState, type FormEvent } from "react";
import { gbp } from "@/lib/format";
import { Field, GoldButton, inputClass } from "../ui";

interface LeadResponse {
  status?: string;
  error?: { message?: string };
}

async function postLead(body: unknown): Promise<string | null> {
  const response = await fetch("/api/leads", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await response.json()) as LeadResponse;
  if (!response.ok) return json.error?.message ?? "We couldn't save that. Please try again.";
  return null;
}

function estimatePayload(quote: Quote | null) {
  if (!quote) return undefined;
  return {
    panelCount: quote.roof?.panelCount ?? 0,
    batteryKwh: quote.battery?.usableKwh ?? null,
    centralIncVatPounds: quote.price.displayCentralIncVat,
    annualUsageKwh: quote.usageKwh,
    mode: quote.mode,
  };
}

export function SaveCard({
  quote,
  addressLabel,
  postcode,
  onDismiss,
}: {
  quote: Quote | null;
  addressLabel: string | null;
  postcode: string | null;
  onDismiss: () => void;
}) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const message = await postLead({
      kind: "save-estimate",
      email,
      addressLabel: addressLabel ?? undefined,
      postcode: postcode ?? undefined,
      estimate: estimatePayload(quote),
    });
    setPending(false);
    if (message) {
      setError(message);
      return;
    }
    setDone(true);
  }

  return (
    <aside id="save-estimate" className="mt-4" aria-label="Save your estimate">
      <div className="rounded-3xl border border-gold/40 bg-card p-4 text-ink">
        {done ? (
          <p className="text-sm leading-relaxed">Saved in this demo session. No email is sent until LuminAsset connects the form.</p>
        ) : (
          <form onSubmit={submit}>
            <p className="font-display text-2xl leading-tight">Save your estimate</p>
            <p className="mt-1 text-sm text-stone">Optional. The numbers stay on screen either way.</p>
            <input
              className={`${inputClass} mt-3`}
              type="email"
              required
              autoComplete="email"
              placeholder="Email address"
              aria-label="Email address"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
            {error ? <p className="mt-2 text-sm text-gold-deep">{error}</p> : null}
            <div className="mt-3 flex gap-2">
              <GoldButton type="submit" className="h-10 flex-1" disabled={pending}>
                {pending ? "Saving" : "Save"}
              </GoldButton>
              <button type="button" className="h-10 px-3 text-sm font-semibold" data-testid="save-dismiss" onClick={onDismiss}>
                Not now
              </button>
            </div>
          </form>
        )}
      </div>
    </aside>
  );
}

export function SurveyForm({
  quote,
  addressLabel,
  postcode,
  onBack,
  onDone,
}: {
  quote: Quote | null;
  addressLabel: string | null;
  postcode: string | null;
  onBack: () => void;
  onDone: () => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [preferredTime, setPreferredTime] = useState("No preference");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    const message = await postLead({
      kind: "site-survey",
      name,
      email,
      phone,
      preferredTime,
      addressLabel: addressLabel ?? undefined,
      postcode: postcode ?? undefined,
      estimate: estimatePayload(quote),
    });
    setPending(false);
    if (message) {
      setError(message);
      return;
    }
    onDone();
  }

  return (
    <form className="rise space-y-4" onSubmit={submit}>
      <button type="button" className="text-sm font-semibold text-gold-deep" onClick={onBack}>
        ← Back to the estimate
      </button>
      <h1 className="font-display text-4xl leading-tight">{customerCopy.surveyTitle}</h1>
      <p className="text-stone">{customerCopy.surveySuitability}</p>
      {quote ? (
        <p className="rounded-2xl bg-ink px-4 py-3 text-sm text-paper">
          Central estimate on screen: {gbp(quote.price.displayCentralIncVat)}. The survey is £120. The installer&apos;s follow-up visit is a separate free visit.
        </p>
      ) : null}
      <Field label="Name">
        <input className={inputClass} required autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} />
      </Field>
      <Field label="Email">
        <input className={inputClass} required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
      </Field>
      <Field label="Phone">
        <input className={inputClass} required type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} />
      </Field>
      <Field label="Preferred time">
        <select className={inputClass} value={preferredTime} onChange={(event) => setPreferredTime(event.target.value)}>
          <option>No preference</option>
          <option>Morning</option>
          <option>Afternoon</option>
        </select>
      </Field>
      {error ? <p className="text-sm text-gold-deep">{error}</p> : null}
      <GoldButton type="submit" className="w-full" data-testid="survey-submit" disabled={pending}>
        {pending ? "Sending" : "Request the £120 survey"}
      </GoldButton>
      <p className="text-sm text-stone">This demo stores the request in memory only. It does not send email or take payment.</p>
    </form>
  );
}

export function QuoteCheckForm({
  addressLabel,
  postcode,
  onBack,
  onDone,
}: {
  addressLabel: string | null;
  postcode: string | null;
  onBack: () => void;
  onDone: () => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [quoted, setQuoted] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    const price = quoted.trim() === "" ? undefined : Number(quoted);
    const message = await postLead({
      kind: "quote-check",
      name,
      email,
      notes: notes || undefined,
      quotedPricePounds: price,
      addressLabel: addressLabel ?? undefined,
      postcode: postcode ?? undefined,
    });
    setPending(false);
    if (message) {
      setError(message);
      return;
    }
    onDone();
  }

  return (
    <form className="rise space-y-4" onSubmit={submit}>
      <button type="button" className="text-sm font-semibold text-gold-deep" onClick={onBack}>
        ← Back to the estimate
      </button>
      <h1 className="font-display text-4xl leading-tight">Free existing-quote check</h1>
      <p className="text-stone">{customerCopy.quoteCheck} Send the headline price and any notes about the kit. This check is free, and it is separate from the £120 site survey.</p>
      <Field label="Name">
        <input className={inputClass} required autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} />
      </Field>
      <Field label="Email">
        <input className={inputClass} required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
      </Field>
      <Field label="Quoted price in pounds (optional)">
        <input className={inputClass} inputMode="decimal" value={quoted} onChange={(event) => setQuoted(event.target.value)} />
      </Field>
      <Field label="Notes">
        <textarea className={`${inputClass} h-28 py-3`} value={notes} onChange={(event) => setNotes(event.target.value)} />
      </Field>
      {error ? <p className="text-sm text-gold-deep">{error}</p> : null}
      <GoldButton type="submit" className="w-full" data-testid="quote-check-submit" disabled={pending}>
        {pending ? "Sending" : "Send my quote for a free check"}
      </GoldButton>
    </form>
  );
}

export function Thanks({ kind, onRestart }: { kind: "site-survey" | "quote-check"; onRestart: () => void }) {
  return (
    <div className="rise">
      <h1 className="font-display text-4xl leading-tight">Request received</h1>
      <p className="mt-3 text-stone">
        {kind === "site-survey"
          ? "The £120 site survey request is stored in this demo. No payment has been taken, and no email has been sent."
          : "The free quote check is stored in this demo. No email has been sent."}
      </p>
      <GoldButton type="button" className="mt-6" onClick={onRestart}>
        Start again
      </GoldButton>
    </div>
  );
}
