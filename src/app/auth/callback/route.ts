import { NextResponse } from "next/server";
import { upsertUserProfile } from "@/db/queries/users";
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

        await upsertUserProfile({
          id: data.user.id,
          email: resolvedEmail,
          username: resolvedUsername,
          avatarUrl:
            (data.user.user_metadata?.avatar_url as string | undefined) ?? null,
        }).catch((err) => {
          console.error("Profile sync failed during OAuth callback:", err);
        });

        return NextResponse.redirect(`${publicOrigin}${next}`);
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
