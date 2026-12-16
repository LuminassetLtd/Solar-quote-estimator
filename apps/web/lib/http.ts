import { EstimatorError } from "@luminasset/estimator-core";

export async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export function errorResponse(error: unknown, fallbackStatus = 400): Response {
  if (error instanceof EstimatorError) {
    const status = error.code === "SOLAR_UPSTREAM" || error.code === "SOLAR_NOT_FOUND" ? 502 : fallbackStatus;
    return Response.json({ error: { code: error.code, message: error.message } }, { status });
  }
  return Response.json(
    { error: { code: "UNEXPECTED", message: "Something went wrong. Please try again." } },
    { status: 500 },
  );
}
