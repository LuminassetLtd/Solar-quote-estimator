# LuminAsset solar quote estimator

Installer-neutral solar estimates for LuminAsset App v2 and luminasset.co.uk. A homeowner enters a postcode, pins the roof, and sees a plain-English panel suggestion with a market price range. The installer's site survey gives the firm price.

This repository is the January 2027 handover for Hotshot Labs. The calculation engine is a typed package they can import. The Next.js app is the same flow, ready to embed in a WebView.

## What you can run with no API key

Demo mode is the default. It uses three UK sample homes and does not call Google:

- 2 Coopers Lane, London, SE12 0QA (and two neighbouring semis on the same sample roof shape)
- The Willows and Northdown, The Street, Bearsted, ME14 4HH (Kent detached)
- 3, 7 and 15 Albion Place, Maidstone, ME14 5DY (Kent terrace)

Roof geometry is sample data placed on the pin the homeowner confirms. It is not a live scan of those houses until `GOOGLE_SOLAR_API_KEY` is set.

## Repository layout

```text
packages/estimator-core   Typed engine: Solar API types, roof logic, pricing, savings
apps/web                  Next.js flow and the JSON API
docs/HOTSHOT_INTEGRATION.md
```

`estimator-core` is safe to import in a browser. The Google call lives in `@luminasset/estimator-core/live` and is only used by the server routes, so the key never reaches the client.

## Run locally

```bash
npm install
npm test
npm run dev
```

Open http://localhost:3000 and try `SE12 0QA`.

```bash
npm run typecheck
npm run build
```

## Environment

Copy `.env.example` to `apps/web/.env.local`.

| Variable | Required | Purpose |
| --- | --- | --- |
| `GOOGLE_SOLAR_API_KEY` | No | Switches `POST /api/solar/insights` from sample roofs to Google Solar API `buildingInsights:findClosest`. Read on the server only. |
| `SOLAR_API_BASE_URL` | No | Override the Google base URL. Defaults to `https://solar.googleapis.com/v1`. The live client accepts `baseUrl` per call. |

There is no address-lookup key. The demo postcode book lives in `packages/estimator-core`. Swap that route for Ideal Postcodes, OS Places, or the app's existing address service. The response shape is `AddressSearchResult`.

## Product rules baked into the engine

- Battery fitted with new solar: £400 + £270 per usable kWh, on top of the solar base.
- Battery on its own, or added to solar already on the roof: £2,200 + £300 per usable kWh.
- Solar size bands: up to 4 kWp small (about 5 kWh), over 4 to 6 kWp medium (8 to 10 kWh), over 6 to 8 kWp large (13 to 16 kWh), over 8 kWp extra large (20 kWh and above).
- Battery-only by bedrooms: 1 small, 2 to 3 medium, 4 to 5 large, 6 or more extra large.
- VAT is 0% through 31 March 2027 (Europe/London), then 5%. The date and both rates are config.
- Import 24.5p/kWh, export 15p/kWh, optional overnight rate 8.5p/kWh. All configurable in `packages/estimator-core/src/config.ts`.
- Prices are a central estimate with a low and high market range. Copy always says the installer's site survey gives the firm price.
- Where the product says it is installer-neutral, it also says: "We may receive a fee from our partner installer."
- The £120 site survey is never described as free. If the home is not suitable there is no charge, and the installer's own follow-up survey is free.
- Hardware examples are illustrative brands only. GivEnergy is excluded. No installer is named.
- The engine does not call ElectraLink and does not use MPAN data. Usage is typed by the homeowner, or a typical figure for the number of bedrooms.
- Customer-facing copy is UK English and does not use an em dash. It does not name third-party design software.

## Next steps in the flow

1. Book the £120 site survey and contractor recommendation.
2. Or send an existing quote for a free check.

Both forms post to `POST /api/leads`. The demo keeps those requests in memory and does not send email.

The integration contract, JSON examples, and embed notes are in [docs/HOTSHOT_INTEGRATION.md](docs/HOTSHOT_INTEGRATION.md).
