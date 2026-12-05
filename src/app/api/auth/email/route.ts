import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { getDatabaseUrl, isDatabaseConfigured } from "@/db";
import { ensureDatabaseSchema } from "@/db/ensure-schema";
import { upsertUserProfile } from "@/db/queries/users";
import {
  hashPassword,
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import {
  createSupabaseAdminClient,
  createSupabaseServerClient,
} from "@/lib/supabase/server";
import { loginSchema, signupSchema } from "@/lib/validations/media";
import type { AuthUserSummary } from "@/types/geoorbit";

function attachSessionCookie(
  response: NextResponse,
  user: AuthUserSummary
): NextResponse {
  const token = signSessionToken(user);
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
  return response;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      mode?: "login" | "signup";
      email?: string;
      password?: string;
      username?: string;
    };

    const mode = body.mode === "signup" ? "signup" : "login";
    const normalizedEmail = (body.email ?? "").trim().toLowerCase();

    let password = "";
    let username = normalizedEmail.split("@")[0] || "Explorer";

    if (mode === "signup") {
      const parsed = signupSchema.safeParse({
        email: normalizedEmail,
        password: body.password ?? "",
        username: body.username ?? "",
      });
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid input." },
          { status: 400 }
        );
      }
      password = parsed.data.password;
      username = parsed.data.username.trim();
    } else {
      const parsed = loginSchema.safeParse({
        email: normalizedEmail,
        password: body.password ?? "",
      });
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid input." },
          { status: 400 }
        );
      }
      password = parsed.data.password;
    }

    if (mode === "signup") {
      // 1. If Supabase Admin key is configured, create an auto-confirmed Supabase user
      if (isSupabaseConfigured() && process.env.SUPABASE_SERVICE_ROLE_KEY) {
        try {
          const admin = createSupabaseAdminClient();
          const { data: created, error: adminErr } =
            await admin.auth.admin.createUser({
              email: normalizedEmail,
              password,
              email_confirm: true,
              user_metadata: { username },
            });

          if (!adminErr && created.user) {
            const supabase = await createSupabaseServerClient();
            await supabase.auth.signInWithPassword({
              email: normalizedEmail,
              password,
            });

            const userSummary: AuthUserSummary = {
              id: created.user.id,
              email: normalizedEmail,
              username,
              avatarUrl: null,
            };

            if (isDatabaseConfigured()) {
              await ensureDatabaseSchema();
              await upsertUserProfile(userSummary).catch(() => {});
            }

            return attachSessionCookie(
              NextResponse.json({ user: userSummary }),
              userSummary
            );
          }
        } catch {
          // Fall through to standard / Neon local account creation
        }
      }

      // 2. Try standard Supabase signup (if no email confirmation is required)
      if (isSupabaseConfigured()) {
        try {
          const supabase = await createSupabaseServerClient();
          const { data, error } = await supabase.auth.signUp({
            email: normalizedEmail,
            password,
            options: { data: { username } },
          });

          if (!error && data.user && data.session) {
            const userSummary: AuthUserSummary = {
              id: data.user.id,
              email: normalizedEmail,
              username,
              avatarUrl: null,
            };

            if (isDatabaseConfigured()) {
              await ensureDatabaseSchema();
              await upsertUserProfile(userSummary).catch(() => {});
            }

            return attachSessionCookie(
              NextResponse.json({ user: userSummary }),
              userSummary
            );
          }
        } catch {
          // Fall through to Neon local account creation
        }
      }

      // 3. Neon + JWT fallback (works immediately for any test email without inbox confirmation)
      if (!isDatabaseConfigured()) {
        return NextResponse.json(
          {
            error:
              "Database is not configured (set NEON_DB or DATABASE_URL) and Supabase could not complete signup.",
          },
          { status: 500 }
        );
      }

      await ensureDatabaseSchema();
      const sql = neon(getDatabaseUrl()!);

      const existing = await sql`
        SELECT user_id FROM local_accounts WHERE email = ${normalizedEmail} LIMIT 1
      `;
      if (existing.length > 0) {
        return NextResponse.json(
          { error: "An account with this email already exists. Please sign in." },
          { status: 409 }
        );
      }

      const existingUser = await sql`
        SELECT id, username, avatar_url FROM users WHERE email = ${normalizedEmail} LIMIT 1
      `;
      const userId =
        (existingUser[0]?.id as string | undefined) ?? randomUUID();
      const resolvedUsername =
        username ||
        (existingUser[0]?.username as string | undefined) ||
        normalizedEmail.split("@")[0];

      await upsertUserProfile({
        id: userId,
        email: normalizedEmail,
        username: resolvedUsername,
        avatarUrl: (existingUser[0]?.avatar_url as string | null) ?? null,
      });

      const passwordHash = hashPassword(password);
      await sql`
        INSERT INTO local_accounts (user_id, email, password_hash)
        VALUES (${userId}, ${normalizedEmail}, ${passwordHash})
        ON CONFLICT (email) DO NOTHING
      `;

      const userSummary: AuthUserSummary = {
        id: userId,
        email: normalizedEmail,
        username: resolvedUsername,
        avatarUrl: (existingUser[0]?.avatar_url as string | null) ?? null,
      };

      return attachSessionCookie(
        NextResponse.json({ user: userSummary }),
        userSummary
      );
    }

    // --- LOGIN FLOW ---
    // 1. Check Neon local_accounts first (handles test emails & instant JWT sessions)
    if (isDatabaseConfigured()) {
      await ensureDatabaseSchema();
      const sql = neon(getDatabaseUrl()!);
      const rows = await sql`
        SELECT la.user_id, la.password_hash, u.username, u.avatar_url
        FROM local_accounts la
        JOIN users u ON u.id = la.user_id
        WHERE la.email = ${normalizedEmail}
        LIMIT 1
      `;

      if (rows.length > 0) {
        const record = rows[0];
        if (verifyPassword(password, String(record.password_hash))) {
          const userSummary: AuthUserSummary = {
            id: String(record.user_id),
            email: normalizedEmail,
            username: String(record.username),
            avatarUrl: (record.avatar_url as string | null) ?? null,
          };
          return attachSessionCookie(
            NextResponse.json({ user: userSummary }),
            userSummary
          );
        }
        return NextResponse.json(
          { error: "Invalid email or password." },
          { status: 401 }
        );
      }
    }

    // 2. Otherwise verify with Supabase Auth
    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      if (!error && data.user) {
        const resolvedUsername =
          (data.user.user_metadata?.username as string | undefined) ||
          (data.user.user_metadata?.user_name as string | undefined) ||
          (data.user.user_metadata?.full_name as string | undefined) ||
          normalizedEmail.split("@")[0] ||
          "Explorer";

        const userSummary: AuthUserSummary = {
          id: data.user.id,
          email: normalizedEmail,
          username: resolvedUsername,
          avatarUrl:
            (data.user.user_metadata?.avatar_url as string | undefined) ?? null,
        };

        if (isDatabaseConfigured()) {
          await ensureDatabaseSchema();
          await upsertUserProfile(userSummary).catch(() => {});
        }

        return attachSessionCookie(
          NextResponse.json({ user: userSummary }),
          userSummary
        );
      }

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 401 });
      }
    }

    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 }
    );
  } catch (err) {
    console.error("Auth email error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Authentication failed. Check server environment configuration.",
      },
      { status: 500 }
    );
  }
}
