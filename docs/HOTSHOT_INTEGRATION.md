# Hotshot Labs integration

This is the contract for dropping the LuminAsset solar estimate into App v2 and luminasset.co.uk in January 2027.

Two ways to take it:

1. Embed `apps/web` in a WebView, or host it on luminasset.co.uk.
2. Import `@luminasset/estimator-core` (and, on a server, `@luminasset/estimator-core/live`) and draw your own UI.

The web app already does both: sliders call `createQuote` in the browser, and the routes expose the same engine as JSON for a native client.

## Run and build

From the repository root:

```bash
npm install
npm test
npm run dev
```

`npm test` runs the estimator-core unit tests (pricing, VAT, battery bands, roof grouping, Solar API parser, live-client fallback).

`npm run typecheck` typechecks the core, emits `packages/estimator-core/dist`, then typechecks the web app.

`npm run build` produces the library and a Next.js production build.

Package entry points:

```json
{
  ".": "packages/estimator-core/dist/index.js",
  "./live": "packages/estimator-core/dist/live.js"
}
```

Do not import `./live` from a mobile or browser bundle. It holds the Google Solar fetch and the ElectraLink QuoteRight fetch. Both take credentials as arguments from the server environment.

## Environment variables

Set these on the Next.js server (or your own backend), never in the app binary.

| Name | Default | Effect |
| --- | --- | --- |
| `GOOGLE_SOLAR_API_KEY` | empty | Empty: sample roofs, no Google spend. Set: `buildingInsights:findClosest` for the pinned latitude and longitude. |
| `SOLAR_API_BASE_URL` | `https://solar.googleapis.com/v1` | Passed through only if you call `fetchClosestBuilding` with `baseUrl`. The route uses the default host. |
| `EPC_API_TOKEN` | empty | Empty: EPC block returns `status: "unconfigured"` and the other checks still run. Set: Bearer token for `api.get-energy-performance-data.communities.gov.uk`. Server only. Never send it to the browser. |

Enable the Solar API on the Google Cloud project, restrict the key to that API, and restrict it by server IP. The route never returns the key. Upstream errors are rewritten as `{ "error": { "code", "message" } }` and the message does not include the request URL.

Live behaviour:

1. Request imagery quality `HIGH`, then `MEDIUM`, then `LOW`.
2. `404` on every quality becomes `SOLAR_NOT_FOUND` (HTTP 502 from our route).
3. Any other non-OK status becomes `SOLAR_UPSTREAM`.
4. The JSON body is parsed with `parseBuildingInsights`. Extra Google fields, including `financialAnalyses`, are ignored. We do not price from Google's finance model.

Suggested yearly use in live solar mode is 3,700 kWh and 3 bedrooms, because the Solar API does not know the household. The homeowner can type a figure, or consent to a separate ElectraLink usage check. That check is described below. Its result is a number of kWh passed into `createQuote`. It is never placed in a generative prompt.

## ElectraLink QuoteRight usage lookup

`POST /api/usage/electralink` is the only place that talks to ElectraLink. It runs on the server. The browser sends a postcode, the selected address, a consent flag, and an email when email is required. It receives annual consumption, a meter type, and a meter reference masked to the last four digits.

```json
{
  "eacKwh": 3840,
  "meterType": "smart",
  "maskedMpan": "•••• •••• 4821",
  "source": "electralink_mock",
  "postcode": "SE12 0QA",
  "addressLabel": "2 Coopers Lane, London, SE12 0QA"
}
```

`source` is `electralink_mock` until `ELECTRALINK_ENABLED=true` and the domestic QuoteRight base, api key, and password are set. Then it is `electralink_live`. Demo postcodes `SE12 0QA`, `ME14 4HH`, and `ME14 5DY` return sample readings at no cost. A live lookup costs about £1.14 and runs only after the consent tick and, by default, an email.

Rules Hotshot must keep:

- Deploy this route in the UK. On Vercel the project root is `apps/web`, and `apps/web/vercel.json` installs the workspace from the repository root, builds `@luminasset/estimator-core` before `next build`, and pins serverless functions to London (`lhr1`). On AWS, use `eu-west-2`. Do not send the lookup through a non-UK host.
- The returned kWh is an input to `createQuote` only. Do not place ElectraLink fields, meter numbers, or the raw upstream body in a generative model prompt.
- Never log, return, or print a full meter number. `maskMpan` keeps the last four digits. The printed summary may say "meter ending 4821". It must not show the rest.
- A live lookup costs £1.14. `REQUIRE_EMAIL_BEFORE_ELECTRALINK` defaults to true so a casual visit cannot fire one. The homeowner also has to tick the consent line. Set the flag to `false` only for a local demo.
- The consent line is fixed: "I confirm I'm the bill payer or authorised at this address and consent to LuminAsset checking my annual electricity usage via ElectraLink".

`GET /api/usage/electralink` returns `{ requireEmail, source, lookupPricePence }` and does not call ElectraLink.

Live mode does not use OAuth. Every call sends two server-only headers, `api-key` (`ELECTRALINK_NHH_API_KEY`) and `api-password` (`ELECTRALINK_NHH_PASSWORD`). `ELECTRALINK_BASE` is the production host `https://api.electralink.co.uk/v1/`. A base without `/v1` has that suffix added once. Optional `ELECTRALINK_HH_API_KEY` and `ELECTRALINK_HH_PASSWORD` are Quote Right Plus half-hourly credentials and are not used by this lookup.

The flow is two GETs, and only after consent:

1. `GET {base}/encmpanpostcodesearch?postcode=` returns `{ address, mpan }`. The `mpan` value is an encrypted token.
2. A fixed string rule matches `addressLabel`: the house number, or otherwise the property name, as a whole word. The shortest address that starts with that token wins. A tie or no match returns an error and does not call the consumption endpoint.
3. `GET {base}/encmpaneacfulltpr?mpan=` reads `total_eac`. That becomes `eacKwh`, rounded. A null or non-positive figure returns an error so the homeowner can type a bill figure. More than one entry in `tpr_data` is `economy_7`. One register is `single_rate`, or `smart` only when the `et` text says smart. The plaintext meter number is masked to the last four digits and then discarded.

Do not log the raw payload, the request URL, the encrypted token, or the full meter number. Error text is status and a fixed sentence only.

## Site and property checks

`GET /api/site-checks?postcode=SE12%200QA&address=2%20Coopers%20Lane&lat=51.436&lng=0.021` runs when a postcode is looked up. `address`, `lat` and `lng` are optional. Missing coordinates are filled from `https://api.postcodes.io`. Each register has its own six-second timeout. A failure in one register does not blank the others. There is no generative step.

```json
{
  "postcode": "SE12 0QA",
  "latitude": 51.435976,
  "longitude": 0.021373,
  "epc": {
    "status": "unconfigured",
    "note": "EPC lookup activates automatically once EPC_API_TOKEN is set on the server",
    "match": null,
    "addresses": []
  },
  "heritage": {
    "status": "ok",
    "inConservationArea": false,
    "conservationAreaNames": [],
    "isListedOrNearListed": false,
    "listedBuildingNames": [],
    "inNationalPark": false,
    "inAonb": false,
    "hasArticle4": true,
    "planningNote": "An Article 4 direction applies here. Check permitted development and local planning rules before installation."
  },
  "flood": {
    "status": "ok",
    "floodZone": "Zone 1 (Low risk)",
    "nearbyFloodAreas": { "count": 1, "names": ["River Quaggy at Chinbrook, Mottingham and Eltham"] },
    "floodNote": "Flood Zone 1, a lower risk of flooding from rivers and the sea. The site survey still confirms the property."
  },
  "attribution": "Sources: UK EPC Register (DLUHC), Planning Data UK, Environment Agency. Indicative desktop checks only; partner installer site survey confirms final suitability."
}
```

When `EPC_API_TOKEN` is set, the server calls `GET /api/domestic/search` on `https://api.get-energy-performance-data.communities.gov.uk` with `Authorization: Bearer` and `Accept: application/json`, then `GET /api/certificate?certificate_number=` for the best match or the certificate the homeowner selected. `epc.status` becomes `ok`, `not_found` or `unavailable`. `epc.addresses` lists the search results so the homeowner can pick the right one. `lmkKey` is that certificate number. `epc.match` includes the certificate detail. The potential band is taken from the certificate when present, otherwise from the potential SAP score: 92 A, 81 B, 69 C, 55 D, 39 E, 21 F, and below that G. Each certificate includes `currentEnergyRating`, `potentialEnergyRating`, `currentEnergyEfficiency`, `potentialEnergyEfficiency`, `propertyType`, `builtForm`, `totalFloorAreaSqm`, `roofDescription`, `mainheatDescription`, `photoSupply`, `solarPvRecorded`, `lodgementDate`, `lmkKey` and `address`.

Heritage comes from Planning Data UK datasets for conservation areas, listed buildings (including a 30 metre buffer), national parks, Areas of Outstanding Natural Beauty and Article 4 directions. Flood zone comes from the `flood-risk-zone` dataset. An empty result is Zone 1. Nearby flood-area names come from the Environment Agency flood-monitoring API within 0.5 km. `floodZone` is `Zone 1 (Low risk)`, `Zone 2 (Medium risk)`, `Zone 3 (High risk)` or `Check manually`.

The same object is shown on the estimate and on the printed summary. Hotshot can store this JSON beside the quote. Do not send it to a generative model.

## Embed in App v2 or the website

Host the Next app and open it in a WebView, or iframe it on luminasset.co.uk.

Suggested WebView URL for a known property, once you add query handling (not required for the demo, which starts at the postcode field):

```text
https://estimates.luminasset.co.uk/
```

The flow is one page:

1. Postcode and address. No account.
2. Aerial map with a fixed centre crosshair. Dragging moves the photo, not the crosshair.
3. A short "Finding your home / Reading the roof slopes" sequence while `/api/solar/insights` runs.
4. Plain-English slopes the homeowner can switch on or off, an inline kWh editor, an optional ElectraLink usage check, lifestyle chips (EV, heat pump, work from home), unused north-facing slopes behind a toggle, and a battery-only path by bedrooms.
5. Panel count, with or without battery, battery size, standard tariff versus a smart off-peak battery tariff, cash or indicative monthly figures, and "Explain the savings".
6. A dismissible "Save your estimate" card. It does not cover the price with a blocking overlay.
7. A one-page print summary: postcode, roof faces, system, price range, savings, the £120 survey, the free quote check, the estimate disclaimer, and the independence line.
8. £120 site survey, or a free check of a quote they already have.

The WebView does not need the Google key. The page talks to your origin, and the origin holds the key.

If the native app already has an address and a coordinate, skip the demo address book and post straight to `/api/solar/insights`, then either render your own screen from `createQuote` or keep using this UI.

Satellite tiles in the demo come from Esri World Imagery and need outbound network. If they fail, the pin step still works and the roof plan SVG still draws the panels. Attribution has to stay on the map if you keep those tiles. Swap the tile URL in `apps/web/components/RoofMap.tsx` if App v2 already has a map.

## Replace the address book

`searchAddresses` in `@luminasset/estimator-core` filters the sample list. Point `POST /api/addresses/search` at your provider and return the same JSON.

Request:

```json
{ "query": "SE12 0QA" }
```

Response:

```json
{
  "query": "SE12 0QA",
  "normalisedPostcode": "SE12 0QA",
  "demoPostcodes": ["SE12 0QA", "ME14 4HH", "ME14 5DY"],
  "addresses": [
    {
      "id": "coopers-lane-2",
      "label": "2 Coopers Lane, London, SE12 0QA",
      "postcode": "SE12 0QA",
      "latitude": 51.43598,
      "longitude": 0.02155,
      "bedrooms": 3,
      "suggestedAnnualUsageKwh": 3700
    }
  ]
}
```

`id` is your address id. In demo mode it also selects the sample roof profile. In live mode the roof comes from Google at the pinned coordinate, and `propertyId` is only echoed back.

## POST /api/solar/insights

Request:

```json
{
  "latitude": 51.4362,
  "longitude": 0.0222,
  "propertyId": "coopers-lane-2"
}
```

`propertyId` is optional. Without a Google key, the route recentres the nearest sample roof (or the given property's roof profile) on that pin.

Response (`source` is `"mock"` or `"live"`):

```json
{
  "source": "mock",
  "note": "Demo mode uses sample roof geometry, so you can try the full flow with no API key.",
  "propertyId": "coopers-lane-2",
  "addressLabel": "2 Coopers Lane, London, SE12 0QA",
  "bedrooms": 3,
  "suggestedAnnualUsageKwh": 3700,
  "distanceMetres": 48,
  "insights": {}
}
```

`insights` is a `BuildingInsights` object. The TypeScript type is the strict subset of Google's `buildingInsights:findClosest` response that we validate:

- `name`, `center.latitude`, `center.longitude`
- `solarPotential.maxArrayPanelsCount`
- `solarPotential.panelCapacityWatts`, `panelHeightMeters`, `panelWidthMeters`, `panelLifetimeYears`
- `solarPotential.maxArrayAreaMeters2`, `maxSunshineHoursPerYear`, `carbonOffsetFactorKgPerMwh`
- `solarPotential.wholeRoofStats` (`areaMeters2`, `sunshineQuantiles`, `groundAreaMeters2`)
- `solarPotential.roofSegmentStats[]` with `pitchDegrees`, `azimuthDegrees`, `stats`, `center`, `boundingBox`, `planeHeightAtCenterMeters`
- `solarPotential.solarPanels[]` with `center`, `orientation` (`LANDSCAPE` or `PORTRAIT`), `yearlyEnergyDcKwh`, `segmentIndex`
- `solarPotential.solarPanelConfigs[]` with `panelsCount`, `yearlyEnergyDcKwh`, `roofSegmentSummaries[]`
- Optional: `imageryDate`, `imageryQuality` (`HIGH`, `MEDIUM`, `LOW`), `postalCode`, `regionCode`, `boundingBox`

`segmentIndex` must point at a real roof segment or the parser throws `SOLAR_PARSE`.

Azimuth follows Google: degrees clockwise from north. We group into South, South-east, South-west, East, West, North-east, North-west and North. North, north-east and north-west are unused by default ("Faces the wrong way for panels."). A sun-facing slope whose median sunshine is under 60% of the best slope is also unused ("Too shaded for a worthwhile return.").

Panels are chosen best-first from the usable slopes until yearly generation covers 92% of the typed electricity use, or the usable roof runs out.

`roofSchematic(analysis)` returns north-up SVG polygons for an overlay. Each selected panel also has latitude, longitude, and metre offsets from `insights.center` for a map overlay.

## POST /api/estimate

Use this from the native app if you do not ship the TypeScript package. The web UI does not need it for the sliders, because it calls `createQuote` locally, but the numbers match.

Request, solar:

```json
{
  "propertyId": "coopers-lane-2",
  "latitude": 51.43598,
  "longitude": 0.02155,
  "annualUsageKwh": 3700,
  "panelCount": 8,
  "includeBattery": true,
  "batteryOnly": false,
  "batteryKwh": 5,
  "smartOffPeak": false,
  "asOf": "2026-12-12"
}
```

Omit `panelCount` to take the recommendation. Omit `batteryKwh` to take the band default. Pass `insights` (a full building payload) instead of latitude when you already have one. `asOf` is a civil `YYYY-MM-DD`. If you omit it, VAT uses today's date in Europe/London.

Request, battery only:

```json
{
  "batteryOnly": true,
  "includeBattery": true,
  "bedrooms": 3,
  "annualUsageKwh": 3700,
  "smartOffPeak": true,
  "asOf": "2026-12-12"
}
```

Response (fields trimmed):

```json
{
  "quote": {
    "mode": "solar",
    "asOf": "2026-12-12",
    "vatRate": 0,
    "summary": "We'd suggest 8 panels on 2 of your roof spaces, for your ~3,700 kWh yearly electricity use.",
    "price": {
      "solarExVat": 7260,
      "batteryExVat": 1750,
      "totalExVat": 9010,
      "totalIncVat": 9010,
      "displayCentralIncVat": 9010,
      "displayLowIncVat": 8100,
      "displayHighIncVat": 10250
    },
    "battery": {
      "bandId": "small",
      "usableKwh": 5,
      "pricingMode": "with-new-solar",
      "recommendedKwh": 5
    },
    "savings": {
      "annualGenerationKwh": 3474.28,
      "selfConsumedKwh": 2404.12,
      "exportedKwh": 1070.16,
      "selfConsumptionRate": 0.69,
      "firstYearSavingPounds": 749.53,
      "payback": { "goodYears": 10, "centralYears": 12, "cautiousYears": 16.1 },
      "cumulativeSavingPounds": 17655.89,
      "projectionYears": 25
    },
    "disclosures": [
      "These figures are estimates. The installer's site survey gives the firm price.",
      "LuminAsset is installer-neutral. We may receive a fee from our partner installer."
    ]
  }
}
```

Those Coopers Lane figures are locked in `test/savings.test.ts`: 8 panels, 3.6 kWp, generation 3,474.28 kWh, central price £9,010 (range £8,100 to £10,250), first-year saving £749.53, payback about 10 to 16.1 years. Re-run `npm test` after any change to `config.ts`.

`displayLowIncVat` and `displayHighIncVat` are the central ex-VAT total multiplied by 0.90 and 1.14, VAT added, then rounded to £50. The central display figure rounds to £10. Treat the range as the customer-facing market estimate.

Error body:

```json
{ "error": { "code": "USAGE", "message": "Yearly electricity use must be greater than 0 kWh." } }
```

## POST /api/leads

```json
{
  "kind": "site-survey",
  "name": "Ada Lovelace",
  "email": "ada@example.co.uk",
  "phone": "07123 456789",
  "postcode": "SE12 0QA",
  "addressLabel": "2 Coopers Lane, London, SE12 0QA",
  "preferredTime": "Morning",
  "estimate": {
    "mode": "solar",
    "panelCount": 8,
    "batteryKwh": 5,
    "centralIncVatPounds": 9010,
    "annualUsageKwh": 3700
  }
}
```

`kind` is `save-estimate`, `site-survey`, or `quote-check`.

- `save-estimate` needs a valid email only.
- `site-survey` also needs name and phone. This is the £120 product. Do not take the fee in this demo route, and do not describe that survey as free.
- `quote-check` needs name and email. `quotedPricePounds` and `notes` are optional. This check is free.

Response:

```json
{ "status": "accepted", "kind": "site-survey", "receivedAt": "2026-12-12T12:00:00.000Z", "delivery": "demo-only" }
```

Replace `apps/web/app/api/leads/route.ts` with the App v2 lead store or a webhook. The demo array is per server process and is not durable.

`GET /api/health` returns `{ "ok": true, "solar": "mock" | "live", "demoPostcodes": [...] }`.

## Calling the engine directly

```ts
import { createQuote, parseBuildingInsights, resolveMockInsights } from "@luminasset/estimator-core";
import { fetchClosestBuilding, solarApiKeyFromEnv } from "@luminasset/estimator-core/live";

const key = solarApiKeyFromEnv();
const insights = key
  ? await fetchClosestBuilding(lat, lng, { apiKey: key })
  : resolveMockInsights({ latitude: lat, longitude: lng, propertyId }).insights;

const quote = createQuote({
  insights,
  annualUsageKwh: 3700,
  includeBattery: true,
  batteryOnly: false,
  smartOffPeak: false,
  asOf: "2026-12-12",
});
```

`parseBuildingInsights` is the boundary for a payload you stored or received from Google yourself.

Override any planning assumption per call:

```ts
createQuote({
  insights,
  annualUsageKwh: 3700,
  includeBattery: true,
  batteryOnly: false,
  smartOffPeak: false,
  config: {
    vat: { zeroRatedThrough: "2027-03-31", rateAfter: 0.05 },
    tariffs: { importPoundsPerKwh: 0.26 },
  },
});
```

Defaults live in `packages/estimator-core/src/config.ts`. Review the solar £/kWp rate, the fixed installation allowance, and the tariff pence before go-live. They are 2026 planning assumptions, not a tender.

## Pricing and savings, in short

Solar base, ex VAT: £2,400 + £1,350 per kWp. A 3.6 kWp array is £7,260 before the battery.

Battery with that new solar: £400 + £270 per usable kWh. A 5 kWh battery is £1,750. Together, £9,010 including VAT at 0%.

Battery on its own (3 bedroom, 10 kWh): £2,200 + £300 per kWh = £5,200, and the bill saving only appears when smart off-peak charging is on. The model counts `(import rate - overnight rate)` on the energy shifted, not the whole import rate.

Self-consumption without a battery starts at 18% of generation and rises with the usage-to-generation ratio, capped at 55%. A battery can store surplus up to evening demand (45% of daily use) and 90% of its usable kWh. Only 70% of that yearly-average day is counted, so darker months are not treated like midsummer. The 25-year figure compounds a 0.5% yearly drop in panel output and holds tariffs flat, so it does not assume price inflation.

Payback is shown as a band: a lower price with a slightly higher saving, the central pair, and a higher price with a lower saving. Good is the shorter payback. Cautious is the longer one.

## Copy and compliance checklist

Keep these sentences, or import `customerCopy` so they cannot drift:

- "These figures are estimates. The installer's site survey gives the firm price."
- "LuminAsset is installer-neutral. We may receive a fee from our partner installer."
- "Book our £120 site survey and contractor recommendation."
- "No charge if your home isn't suitable, and the installer's follow-up site survey is free."

Do not:

- Call the £120 survey free.
- Name an installer, name GivEnergy, or present illustrative panel and battery brands as a fixed package.
- Name a third-party design tool in customer-facing text.
- Send ElectraLink or MPAN data into this estimate.
- Use an em dash in customer-facing copy. The unit test `customer wording` fails the build if the shared sentences pick up a forbidden term.

## Theme

The web UI is mobile-first: warm paper column, charcoal and gold chrome, white cards, Fraunces for headings and Outfit for UI text. Gold is the action colour. Keep that if the WebView sits inside App v2, or restyle the components without changing `createQuote`.

## Tests worth extending

| File | Covers |
| --- | --- |
| `test/vat.test.ts` | 31 March 2027 inclusive, London civil date, custom rates |
| `test/battery.test.ts` | kWp and bedroom boundaries, both battery price rules |
| `test/savings.test.ts` | Self-use, export, off-peak gap, payback order, Coopers Lane worked price |
| `test/roof.test.ts` | Compass boundaries, unused north slopes, shaded south slopes, the three sample homes |
| `test/solar-parser.test.ts` | Official response shape, bad segment index, imagery-quality fallback, key not echoed |
| `test/address-and-copy.test.ts` | Postcode search, lead validation, forbidden customer terms |
