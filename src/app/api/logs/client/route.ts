import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSessionUser } from "@/lib/auth";
import { extractRequestLogContext, logger } from "@/lib/logger";

const clientLogSchema = z.object({
  message: z.string().trim().min(1).max(400),
  route: z.string().trim().max(200).optional(),
  digest: z.string().trim().max(80).optional(),
});

export async function POST(request: Request) {
  const reqCtx = extractRequestLogContext(request);

  try {
    const body = await request.json();
    const parsed = clientLogSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid log payload" }, { status: 400 });
    }

    const user = await getServerSessionUser().catch(() => null);
    logger.error("client.runtime.error", parsed.data.message, {
      requestId: reqCtx.requestId,
      userId: user?.id ?? null,
      route: parsed.data.route || reqCtx.route,
      meta: {
        digest: parsed.data.digest ?? null,
        source: "client-boundary",
      },
    });

    return NextResponse.json({ recorded: true });
  } catch {
    return NextResponse.json({ error: "Malformed request" }, { status: 400 });
  }
}
