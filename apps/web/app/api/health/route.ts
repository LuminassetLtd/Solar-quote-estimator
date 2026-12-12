import { DEMO_POSTCODES } from "@luminasset/estimator-core";
import { solarApiKeyFromEnv } from "@luminasset/estimator-core/live";

export function GET() {
  return Response.json({
    ok: true,
    solar: solarApiKeyFromEnv() ? "live" : "mock",
    demoPostcodes: DEMO_POSTCODES,
  });
}
