import { NextResponse } from "next/server";
import { upsertUserProfile } from "@/db/queries/users";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "/";

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error && data.user?.email) {
      await upsertUserProfile({
        id: data.user.id,
        email: data.user.email,
        username:
          (data.user.user_metadata?.username as string | undefined) ||
          (data.user.user_metadata?.full_name as string | undefined) ||
          data.user.email.split("@")[0],
        avatarUrl:
          (data.user.user_metadata?.avatar_url as string | undefined) ?? null,
      }).catch((err) => {
        console.error("Profile sync failed during OAuth callback:", err);
      });

      return NextResponse.redirect(`${origin}${next}`);
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
