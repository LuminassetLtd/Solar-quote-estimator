/**
 * Customer-facing sentences live here so the app, the API and the tests
 * share one wording. UK English. No em dashes.
 */
export const customerCopy = {
  estimateDisclaimer:
    "These figures are estimates. The installer's site survey gives the firm price.",
  independence:
    "LuminAsset is installer-neutral. We may receive a fee from our partner installer.",
  surveyTitle: "Book our £120 site survey and contractor recommendation.",
  surveySuitability:
    "No charge if your home isn't suitable, and the installer's follow-up site survey is free.",
  quoteCheck:
    "If you already have a solar quote, we can check it for free.",
  demoMode:
    "Demo mode uses sample roof geometry, so you can try the full flow with no API key.",
  liveMode:
    "Roof geometry comes from the Google Solar API. Prices are still LuminAsset estimates.",
  hardwareNote:
    "The range reflects Tier-1 monocrystalline panels, mounting, electrical work and scaffolding. Brands such as LONGi, JA Solar, Trina, Canadian Solar, Tesla, Sigenergy, Fox ESS and SolarEdge are examples of hardware installers fit. They are not a fixed package, and your installer confirms the specification.",
  financeDisclaimer:
    "These monthly figures are illustrative examples only. They are not a finance offer, and LuminAsset does not arrange or advise on finance directly.",
  usageConsent:
    "I confirm I'm the bill payer or authorised at this address and consent to LuminAsset checking my annual electricity usage via ElectraLink",
} as const;

export const ILLUSTRATIVE_PANEL_BRANDS = [
  "LONGi",
  "JA Solar",
  "Trina",
  "Canadian Solar",
] as const;

export const ILLUSTRATIVE_BATTERY_BRANDS = [
  "Tesla",
  "Sigenergy",
  "Fox ESS",
  "SolarEdge",
] as const;

export const FORBIDDEN_CUSTOMER_TERMS = ["Reonic", "GivEnergy", "\u2014"] as const;
