import type { AddressRecord } from "@luminasset/estimator-core";
import { customerCopy } from "@luminasset/estimator-core";
import { useState, type FormEvent } from "react";
import { Chip, GoldButton, inputClass } from "../ui";

const SAMPLES = ["SE12 0QA", "ME14 4HH", "ME14 5DY"];

export function StartStep({
  searching,
  error,
  addresses,
  onSearch,
  onChoose,
}: {
  searching: boolean;
  error: string | null;
  addresses: AddressRecord[];
  onSearch: (query: string) => void;
  onChoose: (address: AddressRecord) => void;
}) {
  const [query, setQuery] = useState("");

  function submit(event: FormEvent) {
    event.preventDefault();
    onSearch(query);
  }

  return (
    <div className="rise">
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-gold-deep">Solar estimate</p>
      <h1 className="mt-3 font-display text-4xl leading-[1.05] text-ink sm:text-5xl">
        Get an <span className="text-gold-deep">AI-powered</span> solar estimate in seconds
      </h1>
      <p className="mt-4 text-lg text-stone">Enter your postcode. No sign-up and no personal details.</p>

      <form onSubmit={submit} className="mt-6 flex gap-2">
        <label className="sr-only" htmlFor="postcode">
          Postcode
        </label>
        <input
          id="postcode"
          data-testid="postcode-input"
          className={inputClass}
          autoComplete="postal-code"
          inputMode="text"
          placeholder="Search for your postcode"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <GoldButton type="submit" data-testid="postcode-go" disabled={searching} className="shrink-0 px-5">
          {searching ? "..." : "Go"}
        </GoldButton>
      </form>

      <div className="mt-3 flex flex-wrap gap-2">
        {SAMPLES.map((postcode) => (
          <button
            key={postcode}
            type="button"
            className="rounded-full border border-line px-3 py-1 text-sm text-stone hover:border-gold hover:text-ink"
            onClick={() => {
              setQuery(postcode);
              onSearch(postcode);
            }}
          >
            {postcode}
          </button>
        ))}
      </div>

      {error ? (
        <p className="mt-4 text-sm text-gold-deep" role="alert">
          {error}
        </p>
      ) : null}

      {addresses.length > 0 ? (
        <ul className="mt-5 space-y-2" aria-label="Addresses">
          {addresses.map((address) => (
            <li key={address.id}>
              <button
                type="button"
                data-testid="address-option"
                className="w-full rounded-2xl border border-line bg-card px-4 py-3 text-left transition hover:border-gold"
                onClick={() => onChoose(address)}
              >
                <span className="block font-semibold text-ink">{address.label}</span>
                <span className="mt-1 block text-sm text-stone">
                  {address.bedrooms} bedroom sample home, about {address.suggestedAnnualUsageKwh.toLocaleString("en-GB")} kWh a year
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="mt-6 flex flex-wrap gap-2">
        <Chip>No personal details</Chip>
        <Chip>Market price range</Chip>
        <Chip>About a minute</Chip>
      </div>

      <p className="mt-8 text-sm leading-relaxed text-stone">
        {customerCopy.estimateDisclaimer} {customerCopy.independence}
      </p>
    </div>
  );
}
