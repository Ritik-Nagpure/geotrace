import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { buildStructuredLogPayload, shouldEmitLog } from "@/lib/log-format";

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

function logEdgeWarning(
  event: string,
  message: string,
  requestId: string,
  route: string
) {
  if (!shouldEmitLog("warn")) return;
  console.warn(
    JSON.stringify(
      buildStructuredLogPayload({
        level: "warn",
        event,
        message,
        requestId,
        route,
      })
    )
  );
}

export async function updateSession(request: NextRequest) {
  const requestId =
    request.headers.get("x-request-id") || globalThis.crypto.randomUUID();
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-request-id", requestId);

  let supabaseResponse = NextResponse.next({
    request: { headers: requestHeaders },
  });
  supabaseResponse.headers.set("x-request-id", requestId);

  const isProtected =
    request.nextUrl.pathname.startsWith("/upload") ||
    request.nextUrl.pathname.startsWith("/family") ||
    request.nextUrl.pathname.startsWith("/profile") ||
    request.nextUrl.pathname.startsWith("/settings") ||
    request.nextUrl.pathname.startsWith("/logs") ||
    request.nextUrl.pathname.startsWith("/location");
  const hasLocalSession = Boolean(request.cookies.get("wv_session")?.value);

  // Allow protected route immediately if signed in via local JWT session cookie
  if (isProtected && hasLocalSession) {
    return supabaseResponse;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    if (isProtected) {
      logEdgeWarning(
        "auth.route.redirect",
        "Unauthenticated guest redirected from protected route",
        requestId,
        `${request.method} ${request.nextUrl.pathname}`
      );
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.searchParams.set("next", request.nextUrl.pathname);
      const redirectResp = NextResponse.redirect(loginUrl);
      redirectResp.headers.set("x-request-id", requestId);
      return redirectResp;
    }
    return supabaseResponse;
  }

  const hasAuthCookie = request.cookies
    .getAll()
    .some((cookie) => cookie.name.startsWith("sb-"));

  // Skip remote auth verification on public pages when no session cookie exists
  if (!isProtected && !hasAuthCookie) {
    return supabaseResponse;
  }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(
        cookiesToSet: {
          name: string;
          value: string;
          options?: CookieOptions;
        }[]
      ) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({
          request: { headers: requestHeaders },
        });
        supabaseResponse.headers.set("x-request-id", requestId);
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const user = await withTimeout(
    supabase.auth.getUser().then((res) => res.data.user),
    1500,
    null
  );

  if (!user && isProtected) {
    logEdgeWarning(
      "auth.route.redirect",
      "Expired or missing Supabase session redirected from protected route",
      requestId,
      `${request.method} ${request.nextUrl.pathname}`
    );
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", request.nextUrl.pathname);
    const redirectResp = NextResponse.redirect(loginUrl);
    redirectResp.headers.set("x-request-id", requestId);
    return redirectResp;
  }

  return supabaseResponse;
}
