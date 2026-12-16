import { validateLead, type ValidatedLead } from "@luminasset/estimator-core";
import { errorResponse, readJson } from "@/lib/http";

/**
 * Demo inbox. Hotshot Labs should replace this with the App v2 lead store
 * or a webhook. Nothing here sends email.
 */
const inbox: ValidatedLead[] = [];

export async function POST(request: Request) {
  const body = await readJson(request);
  try {
    const lead = validateLead(body);
    inbox.push(lead);
    if (inbox.length > 200) inbox.shift();
    return Response.json({
      status: "accepted",
      kind: lead.kind,
      receivedAt: lead.receivedAt,
      delivery: "demo-only",
    });
  } catch (error) {
    return errorResponse(error);
  }
}
