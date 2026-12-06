import { NextResponse } from "next/server";
import { ensureDatabaseSchema } from "@/db/ensure-schema";
import { upsertUserProfile } from "@/db/queries/users";
import { SESSION_COOKIE_NAME, signSessionToken } from "@/lib/auth";
import { extractRequestLogContext, logger } from "@/lib/logger";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function resolvePublicOrigin(request: Request): string {
  const url = new URL(request.url);
  const forwardedHost = request.headers.get("x-forwarded-host");
  const forwardedProto = request.headers.get("x-forwarded-proto") || "https";

  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`;
  }
  if (process.env.NEXT_PUBLIC_SITE_URL) {
    return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  }
  return url.origin;
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const oauthError =
    url.searchParams.get("error_description") ||
    url.searchParams.get("error");
  const rawNext = url.searchParams.get("next") ?? "/";
  const next = rawNext.startsWith("/") ? rawNext : "/";
  const publicOrigin = resolvePublicOrigin(request);

  if (oauthError) {
    return NextResponse.redirect(
      `${publicOrigin}/login?error=${encodeURIComponent(oauthError)}`
    );
  }

  if (code) {
    try {
      const supabase = await createSupabaseServerClient();
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);

      if (!error && data.user) {
        const resolvedEmail =
          data.user.email ||
          (data.user.user_metadata?.email as string | undefined) ||
          `${data.user.id}@users.noreply.wandervault.local`;

        const resolvedUsername =
          (data.user.user_metadata?.username as string | undefined) ||
          (data.user.user_metadata?.user_name as string | undefined) ||
          (data.user.user_metadata?.full_name as string | undefined) ||
          (data.user.user_metadata?.name as string | undefined) ||
          resolvedEmail.split("@")[0];

        await ensureDatabaseSchema().catch(() => {});
        await upsertUserProfile({
          id: data.user.id,
          email: resolvedEmail,
          username: resolvedUsername,
          avatarUrl:
            (data.user.user_metadata?.avatar_url as string | undefined) ?? null,
        }).catch((err) => {
          logger.error(
            "auth.oauth.profile_sync_failed",
            "Profile sync failed during OAuth callback",
            {
              ...extractRequestLogContext(request),
              userId: data.user.id,
              error: err,
            }
          );
        });

        logger.info("auth.oauth.success", "OAuth sign-in callback succeeded", {
          ...extractRequestLogContext(request),
          userId: data.user.id,
        });

        const response = NextResponse.redirect(`${publicOrigin}${next}`);
        const token = signSessionToken({
          id: data.user.id,
          email: resolvedEmail,
          username: resolvedUsername,
          avatarUrl:
            (data.user.user_metadata?.avatar_url as string | undefined) ?? null,
        });
        response.cookies.set(SESSION_COOKIE_NAME, token, {
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
          maxAge: 60 * 60 * 24 * 14,
        });
        return response;
      }

      if (error) {
        return NextResponse.redirect(
          `${publicOrigin}/login?error=${encodeURIComponent(error.message)}`
        );
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "OAuth session exchange failed";
      return NextResponse.redirect(
        `${publicOrigin}/login?error=${encodeURIComponent(message)}`
      );
    }
  }

  return NextResponse.redirect(
    `${publicOrigin}/login?error=auth_callback_failed`
  );
}
