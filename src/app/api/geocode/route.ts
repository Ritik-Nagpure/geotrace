import { NextResponse } from "next/server";
import { extractRequestLogContext, logger } from "@/lib/logger";

const NOMINATIM_HEADERS = {
  "User-Agent": "WanderVault/1.0 (https://github.com/Ritik-Nagpure/geotrace)",
  "Accept-Language": "en",
};

export async function GET(request: Request) {
  const reqCtx = extractRequestLogContext(request);
  const { searchParams } = new URL(request.url);
  const query = searchParams.get("q")?.trim();
  const lat = searchParams.get("lat");
  const lon = searchParams.get("lon");

  try {
    if (query) {
      const upstream = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=6&q=${encodeURIComponent(
          query
        )}`,
        { headers: NOMINATIM_HEADERS, cache: "no-store" }
      );

      if (!upstream.ok) {
        logger.warn("geocode.upstream_error", "Nominatim search returned non-2xx", {
          ...reqCtx,
          meta: { status: upstream.status, query },
        });
        return NextResponse.json(
          { error: "Location search service unavailable." },
          { status: upstream.status }
        );
      }

      const data = await upstream.json();
      return NextResponse.json(data);
    }

    if (lat !== null && lon !== null) {
      const upstream = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&addressdetails=1&lat=${encodeURIComponent(
          lat
        )}&lon=${encodeURIComponent(lon)}`,
        { headers: NOMINATIM_HEADERS, cache: "no-store" }
      );

      if (!upstream.ok) {
        logger.warn("geocode.reverse_upstream_error", "Nominatim reverse geocode returned non-2xx", {
          ...reqCtx,
          meta: { status: upstream.status },
        });
        return NextResponse.json(
          { error: "Reverse geocoding failed." },
          { status: upstream.status }
        );
      }

      const data = await upstream.json();
      return NextResponse.json(data);
    }

    return NextResponse.json(
      { error: "Provide either 'q' or 'lat' and 'lon' query parameters." },
      { status: 400 }
    );
  } catch (err) {
    logger.error("geocode.proxy_error", "Unable to reach OpenStreetMap service", {
      ...reqCtx,
      error: err,
    });
    return NextResponse.json(
      { error: "Unable to reach OpenStreetMap geocoding service." },
      { status: 502 }
    );
  }
}
