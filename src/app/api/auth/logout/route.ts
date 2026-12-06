import { NextResponse } from "next/server";
import { getServerSessionUser, SESSION_COOKIE_NAME } from "@/lib/auth";
import { extractRequestLogContext, logger } from "@/lib/logger";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const reqCtx = extractRequestLogContext(request);
  const currentUser = await getServerSessionUser().catch(() => null);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createSupabaseServerClient();
      await supabase.auth.signOut();
    } catch {
      // Ignore Supabase signout error
    }
  }

  logger.info("auth.logout", "User signed out", {
    ...reqCtx,
    userId: currentUser?.id ?? null,
  });

  const response = NextResponse.json({ success: true });
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return response;
}
