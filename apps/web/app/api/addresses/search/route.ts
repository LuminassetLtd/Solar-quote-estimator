import { searchAddresses } from "@luminasset/estimator-core";
import { readJson } from "@/lib/http";

export async function POST(request: Request) {
  const body = await readJson(request);
  const query =
    typeof body === "object" && body !== null && "query" in body && typeof body.query === "string"
      ? body.query
      : "";
  return Response.json(searchAddresses(query));
}
