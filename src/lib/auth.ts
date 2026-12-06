import {
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db, isDatabaseConfigured } from "@/db";
import { ensureDatabaseSchema } from "@/db/ensure-schema";
import { users } from "@/db/schema";
import { e2eGetUserById, isE2EMockActive } from "./e2e-store";
import { isSupabaseConfigured } from "./supabase/client";
import { createSupabaseServerClient } from "./supabase/server";
import type { AuthUserSummary, UserRole } from "@/types/geoorbit";

export const SESSION_COOKIE_NAME = "wv_session";
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 14; // 14 days

function getJwtSecret(): string {
  const secret =
    process.env.JWT_SECRET ||
    process.env.SUPABASE_JWT_SECRET ||
    process.env.NEON_DB ||
    process.env.DATABASE_URL;

  if (!secret) {
    return "wandervault-dev-fallback-secret-change-in-prod";
  }
  return secret;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function base64UrlDecode(input: string): Buffer {
  const padLen = (4 - (input.length % 4)) % 4;
  const padded =
    input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat(padLen);
  return Buffer.from(padded, "base64");
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  const derived = scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== storedBuf.length) return false;
  return timingSafeEqual(derived, storedBuf);
}

interface JwtPayload extends AuthUserSummary {
  iat: number;
  exp: number;
}

export function signSessionToken(user: AuthUserSummary): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64UrlEncode(
    JSON.stringify({
      ...user,
      iat: now,
      exp: now + SESSION_MAX_AGE_SEC,
    } satisfies JwtPayload)
  );

  const signature = base64UrlEncode(
    createHmac("sha256", getJwtSecret())
      .update(`${header}.${payload}`)
      .digest()
  );

  return `${header}.${payload}.${signature}`;
}

export function verifySessionToken(token: string): AuthUserSummary | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;

  const [header, payload, signature] = parts;
  const expectedSig = base64UrlEncode(
    createHmac("sha256", getJwtSecret())
      .update(`${header}.${payload}`)
      .digest()
  );

  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      base64UrlDecode(payload).toString("utf8")
    ) as JwtPayload;
    if (
      !parsed.id ||
      !parsed.email ||
      parsed.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }
    return {
      id: parsed.id,
      email: parsed.email,
      username: parsed.username,
      avatarUrl: parsed.avatarUrl ?? null,
      role: parsed.role === "admin" ? "admin" : "member",
      familyId: parsed.familyId ?? null,
    };
  } catch {
    return null;
  }
}

async function hydrateUserRoleAndFamily(
  user: AuthUserSummary
): Promise<AuthUserSummary> {
  if (isE2EMockActive()) {
    const row = e2eGetUserById(user.id);
    if (!row) return user;
    return {
      ...user,
      username: row.username || user.username,
      avatarUrl: row.avatarUrl ?? user.avatarUrl,
      role: row.role,
      familyId: row.familyId ?? null,
    };
  }

  if (!isDatabaseConfigured()) {
    return user;
  }

  try {
    await ensureDatabaseSchema();
    const row = await db.query.users.findFirst({
      where: eq(users.id, user.id),
    });

    if (!row) return user;

    const role: UserRole = row.role === "admin" ? "admin" : "member";
    return {
      ...user,
      username: row.username || user.username,
      avatarUrl: row.avatarUrl ?? user.avatarUrl,
      role,
      familyId: row.familyId ?? null,
    };
  } catch {
    return user;
  }
}

export async function getServerSessionUser(): Promise<AuthUserSummary | null> {
  try {
    const cookieStore = await cookies();
    const localToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (localToken) {
      const localUser = verifySessionToken(localToken);
      if (localUser) {
        return hydrateUserRoleAndFamily(localUser);
      }
    }
  } catch {
    // Ignore cookie read error
  }

  if (!isSupabaseConfigured()) {
    return null;
  }

  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return null;

    const resolvedEmail =
      user.email ||
      (user.user_metadata?.email as string | undefined) ||
      `${user.id}@users.noreply.wandervault.local`;

    return hydrateUserRoleAndFamily({
      id: user.id,
      email: resolvedEmail,
      username:
        (user.user_metadata?.username as string | undefined) ||
        (user.user_metadata?.user_name as string | undefined) ||
        (user.user_metadata?.full_name as string | undefined) ||
        resolvedEmail.split("@")[0] ||
        "Explorer",
      avatarUrl: (user.user_metadata?.avatar_url as string | undefined) ?? null,
      role: "member",
      familyId: null,
    });
  } catch {
    return null;
  }
}

export async function getFastLayoutSessionUser(): Promise<AuthUserSummary | null> {
  try {
    const cookieStore = await cookies();
    const localToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (localToken) {
      const localUser = verifySessionToken(localToken);
      if (localUser) {
        return hydrateUserRoleAndFamily(localUser);
      }
    }
  } catch {
    // Ignore
  }

  if (!isSupabaseConfigured()) {
    return null;
  }

  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();

    const user = session?.user;
    if (!user) return null;

    const resolvedEmail =
      user.email ||
      (user.user_metadata?.email as string | undefined) ||
      `${user.id}@users.noreply.wandervault.local`;

    return hydrateUserRoleAndFamily({
      id: user.id,
      email: resolvedEmail,
      username:
        (user.user_metadata?.username as string | undefined) ||
        (user.user_metadata?.user_name as string | undefined) ||
        (user.user_metadata?.full_name as string | undefined) ||
        resolvedEmail.split("@")[0] ||
        "Explorer",
      avatarUrl: (user.user_metadata?.avatar_url as string | undefined) ?? null,
      role: "member",
      familyId: null,
    });
  } catch {
    return null;
  }
}
