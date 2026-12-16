import { EstimatorError } from "@luminasset/estimator-core";
import { runSiteChecks } from "@luminasset/estimator-core/live";
import { errorResponse } from "@/lib/http";

/**
 * Desktop site checks for a UK home. EPC credentials stay on the server.
 * Planning and flood data are public registers. Nothing here calls a model.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const postcode = url.searchParams.get("postcode") ?? "";
  const address = url.searchParams.get("address") ?? undefined;
  const certificateNumber = url.searchParams.get("certificate") ?? undefined;
  const latitude = readCoord(url.searchParams.get("lat"));
  const longitude = readCoord(url.searchParams.get("lng"));

  try {
    const checks = await runSiteChecks(
      { postcode, address, certificateNumber, latitude, longitude },
      { env: { EPC_API_TOKEN: process.env.EPC_API_TOKEN } },
    );
    return Response.json(checks);
  } catch (error) {
    return errorResponse(error instanceof EstimatorError ? error : new EstimatorError("SITE_CHECKS", "Site checks did not respond."));
  }
}

function readCoord(value: string | null): number | null {
  if (!value || !value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}
