import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { getDatabaseUrl, isDatabaseConfigured } from "@/db";
import { e2eGetAsset, isE2EMockActive } from "@/lib/e2e-store";
import { extractRequestLogContext, logger } from "@/lib/logger";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!UUID_RE.test(id)) {
    return new NextResponse("Not Found", { status: 404 });
  }

  if (isE2EMockActive()) {
    const asset = e2eGetAsset(id);
    if (!asset) {
      return new NextResponse("Not Found", { status: 404 });
    }
    const buffer = Buffer.from(asset.dataBase64, "base64");
    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": asset.mimeType,
        "Content-Length": String(buffer.byteLength),
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  }

  if (!isDatabaseConfigured()) {
    return new NextResponse("Not Found", { status: 404 });
  }

  try {
    const sql = neon(getDatabaseUrl()!);
    const rows = await sql`
      SELECT mime_type, data_base64
      FROM stored_assets
      WHERE id = ${id}
      LIMIT 1
    `;

    if (rows.length === 0) {
      return new NextResponse("Not Found", { status: 404 });
    }

    const mimeType = String(rows[0].mime_type);
    const buffer = Buffer.from(String(rows[0].data_base64), "base64");

    return new NextResponse(buffer, {
      status: 200,
      headers: {
        "Content-Type": mimeType,
        "Content-Length": String(buffer.byteLength),
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (err) {
    logger.error("media.asset.serve_failed", "Failed serving media asset", {
      ...extractRequestLogContext(_request),
      meta: { assetId: id },
      error: err,
    });
    return new NextResponse("Internal Server Error", { status: 500 });
  }
}
