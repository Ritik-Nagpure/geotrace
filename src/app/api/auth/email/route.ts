import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { neon } from "@neondatabase/serverless";
import { getDatabaseUrl, isDatabaseConfigured } from "@/db";
import { ensureDatabaseSchema } from "@/db/ensure-schema";
import { createFamilyForAdmin } from "@/db/queries/family";
import { upsertUserProfile } from "@/db/queries/users";
import { e2eSignupOrLogin, isE2EMockActive } from "@/lib/e2e-store";
import { extractRequestLogContext, logger } from "@/lib/logger";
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
import {
  adminSignupSchema,
  loginSchema,
  signupSchema,
} from "@/lib/validations/media";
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
  const startMs = Date.now();
  const reqCtx = extractRequestLogContext(request);
  try {
    const body = (await request.json()) as {
      mode?: "login" | "signup" | "admin-login" | "admin-signup";
      email?: string;
      password?: string;
      username?: string;
      familyName?: string;
    };

    const mode = body.mode ?? "login";
    const normalizedEmail = (body.email ?? "").trim().toLowerCase();

    let password = "";
    let username = normalizedEmail.split("@")[0] || "Explorer";
    let familyName = "";

    if (mode === "admin-signup") {
      const parsed = adminSignupSchema.safeParse({
        email: normalizedEmail,
        password: body.password ?? "",
        username: body.username ?? "",
        familyName: body.familyName ?? "",
      });
      if (!parsed.success) {
        return NextResponse.json(
          { error: parsed.error.issues[0]?.message ?? "Invalid input." },
          { status: 400 }
        );
      }
      password = parsed.data.password;
      username = parsed.data.username.trim();
      familyName = parsed.data.familyName.trim();
    } else if (mode === "signup") {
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

    if (isE2EMockActive()) {
      const outcome = e2eSignupOrLogin({
        mode,
        email: normalizedEmail,
        password,
        username,
        familyName,
      });
      if (!outcome.ok) {
        logger.warn("auth.failed", outcome.error, {
          ...reqCtx,
          durationMs: Date.now() - startMs,
          meta: { mode, status: outcome.status },
        });
        return NextResponse.json(
          { error: outcome.error },
          { status: outcome.status }
        );
      }
      logger.info("auth.success", `User authenticated via ${mode}`, {
        ...reqCtx,
        userId: outcome.user.id,
        durationMs: Date.now() - startMs,
        meta: { mode, role: outcome.user.role },
      });
      return attachSessionCookie(
        NextResponse.json({ user: outcome.user }),
        outcome.user
      );
    }

    // --- SIGNUP / ADMIN-SIGNUP ---
    if (mode === "signup" || mode === "admin-signup") {
      const isAdminSignup = mode === "admin-signup";

      // 1. Try Supabase Admin auto-confirm if service role key is set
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

            let familyId: string | null = null;
            if (isDatabaseConfigured()) {
              await ensureDatabaseSchema();
              await upsertUserProfile({
                id: created.user.id,
                email: normalizedEmail,
                username,
                role: isAdminSignup ? "admin" : "member",
              });

              if (isAdminSignup) {
                const fam = await createFamilyForAdmin({
                  adminUserId: created.user.id,
                  familyName,
                });
                familyId = fam.id;
              }
            }

            const userSummary: AuthUserSummary = {
              id: created.user.id,
              email: normalizedEmail,
              username,
              avatarUrl: null,
              role: isAdminSignup ? "admin" : "member",
              familyId,
            };

            return attachSessionCookie(
              NextResponse.json({ user: userSummary }),
              userSummary
            );
          }
        } catch {
          // Fall through to standard / Neon local account creation
        }
      }

      // 2. Try standard Supabase signup (if email confirmation is disabled)
      if (isSupabaseConfigured() && !isAdminSignup) {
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
              role: "member",
              familyId: null,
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

      // 3. Neon + JWT local account (supports test emails & instant Admin family creation)
      if (!isDatabaseConfigured()) {
        return NextResponse.json(
          {
            error:
              "Database is not configured (set NEON_DB or DATABASE_URL).",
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
        SELECT id, username, avatar_url, role, family_id
        FROM users WHERE email = ${normalizedEmail} LIMIT 1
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
        role: isAdminSignup ? "admin" : "member",
      });

      let familyId: string | null =
        (existingUser[0]?.family_id as string | null) ?? null;
      if (isAdminSignup) {
        const fam = await createFamilyForAdmin({
          adminUserId: userId,
          familyName,
        });
        familyId = fam.id;
      }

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
        role: isAdminSignup ? "admin" : "member",
        familyId,
      };

      return attachSessionCookie(
        NextResponse.json({ user: userSummary }),
        userSummary
      );
    }

    // --- LOGIN / ADMIN-LOGIN ---
    const requireAdmin = mode === "admin-login";

    if (isDatabaseConfigured()) {
      await ensureDatabaseSchema();
      const sql = neon(getDatabaseUrl()!);
      const rows = await sql`
        SELECT la.user_id, la.password_hash, u.username, u.avatar_url, u.role, u.family_id
        FROM local_accounts la
        JOIN users u ON u.id = la.user_id
        WHERE la.email = ${normalizedEmail}
        LIMIT 1
      `;

      if (rows.length > 0) {
        const record = rows[0];
        if (!verifyPassword(password, String(record.password_hash))) {
          return NextResponse.json(
            { error: "Invalid email or password." },
            { status: 401 }
          );
        }

        const role = record.role === "admin" ? "admin" : "member";
        if (requireAdmin && role !== "admin") {
          return NextResponse.json(
            {
              error:
                "This account is a Member account. Use standard Sign In or create a Family Admin account.",
            },
            { status: 403 }
          );
        }

        const userSummary: AuthUserSummary = {
          id: String(record.user_id),
          email: normalizedEmail,
          username: String(record.username),
          avatarUrl: (record.avatar_url as string | null) ?? null,
          role,
          familyId: (record.family_id as string | null) ?? null,
        };
        return attachSessionCookie(
          NextResponse.json({ user: userSummary }),
          userSummary
        );
      }
    }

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

        let role: "admin" | "member" = "member";
        let familyId: string | null = null;

        if (isDatabaseConfigured()) {
          await ensureDatabaseSchema();
          const profile = await upsertUserProfile({
            id: data.user.id,
            email: normalizedEmail,
            username: resolvedUsername,
            avatarUrl:
              (data.user.user_metadata?.avatar_url as string | undefined) ??
              null,
          });
          if (profile) {
            role = profile.role === "admin" ? "admin" : "member";
            familyId = profile.familyId ?? null;
          }
        }

        if (requireAdmin && role !== "admin") {
          return NextResponse.json(
            { error: "This account does not have Family Admin privileges." },
            { status: 403 }
          );
        }

        const userSummary: AuthUserSummary = {
          id: data.user.id,
          email: normalizedEmail,
          username: resolvedUsername,
          avatarUrl:
            (data.user.user_metadata?.avatar_url as string | undefined) ?? null,
          role,
          familyId,
        };

        return attachSessionCookie(
          NextResponse.json({ user: userSummary }),
          userSummary
        );
      }

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 401 });
      }
    }

    logger.warn("auth.failed", "Invalid email or password attempt", {
      ...reqCtx,
      durationMs: Date.now() - startMs,
      meta: { mode },
    });
    return NextResponse.json(
      { error: "Invalid email or password." },
      { status: 401 }
    );
  } catch (err) {
    logger.error("auth.error", "Authentication handler error", {
      ...reqCtx,
      durationMs: Date.now() - startMs,
      error: err,
    });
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
