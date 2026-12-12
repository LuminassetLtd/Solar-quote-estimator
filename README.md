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

`estimator-core` is safe to import in a browser. The Google Solar call and the ElectraLink QuoteRight call live in `@luminasset/estimator-core/live` and are only used by the server routes, so those credentials never reach the client.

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
| `ELECTRALINK_ENABLED` | No | `true` turns `POST /api/usage/electralink` from free demo readings to a live QuoteRight call. Default is demo. |
| `ELECTRALINK_API_URL` | Live only | QuoteRight host. Server only. |
| `ELECTRALINK_CLIENT_ID` | Live only | QuoteRight client id. Server only. |
| `ELECTRALINK_CLIENT_SECRET` | Live only | QuoteRight client secret. Server only. Never commit it. |
| `REQUIRE_EMAIL_BEFORE_ELECTRALINK` | No | Defaults to true. A lookup also needs the homeowner consent tick. |
| `EPC_API_TOKEN` | No | Domestic EPC search on `GET /api/site-checks`. Server only. Unset: the EPC block says it is not configured, and planning and flood checks still run. |
| `EPC_API_EMAIL` | No | With `EPC_API_TOKEN`, sent as the Basic user. Omit it when the token is already the base64 credential. |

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
- Annual use is typed by the homeowner, taken from a typical figure for the number of bedrooms, or filled from ElectraLink QuoteRight after consent. The lookup is server-side (`POST /api/usage/electralink`). Demo mode returns sample readings for the three postcodes and does not spend the £1.14 live fee. The kWh figure goes only into the rules-based quote. The full meter number is never returned, logged, or printed. The screen and the PDF say "meter ending" plus the last four digits. Deploy the live route in a UK region.
- `GET /api/site-checks` adds the energy certificate, conservation and listed-building constraints, and flood zone. Planning Data and the Environment Agency need no key. The EPC register runs only when `EPC_API_TOKEN` is set on the server. The same summary is on the estimate and the printed page.
- Customer-facing copy is UK English and does not use an em dash. It does not name third-party design software.

## Next steps in the flow

1. Book the £120 site survey and contractor recommendation.
2. Or send an existing quote for a free check.

Both forms post to `POST /api/leads`. The demo keeps those requests in memory and does not send email.

The integration contract, JSON examples, and embed notes are in [docs/HOTSHOT_INTEGRATION.md](docs/HOTSHOT_INTEGRATION.md).
