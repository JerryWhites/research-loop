/**
 * POST /api/ask — repository Q&A with cited quotes.
 * Body: { question } → AskResult ({ answerMd, citations }). This is our own UI
 * consumer, so we keep the camelCase AskResult shape as-is (the MCP tool is
 * where snake_case stable keys matter, not here).
 */

import { z } from "zod";
import { askRepository } from "@/lib/search/ask";
import { rateLimit, serverError } from "@/lib/api/http";

export const runtime = "nodejs";

const bodySchema = z.object({ question: z.string().min(1).max(1000) });

export async function POST(req: Request): Promise<Response> {
  const limited = rateLimit(req);
  if (limited) return limited;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "invalid JSON body" }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "invalid body" },
      { status: 400 },
    );
  }

  try {
    const result = await askRepository(parsed.data.question);
    return Response.json(result);
  } catch (e) {
    return serverError("api/ask", e);
  }
}
