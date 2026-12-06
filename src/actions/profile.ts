"use server";

import { revalidatePath } from "next/cache";
import { eq } from "drizzle-orm";
import { neon } from "@neondatabase/serverless";
import { db, getDatabaseUrl, isDatabaseConfigured } from "@/db";
import { ensureDatabaseSchema } from "@/db/ensure-schema";
import { users } from "@/db/schema";
import {
  getServerSessionUser,
  hashPassword,
  SESSION_COOKIE_NAME,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { cookies } from "next/headers";

export async function updateProfileAction(input: {
  username: string;
  avatarUrl?: string | null;
}) {
  const user = await getServerSessionUser();
  if (!user) {
    return { success: false as const, error: "Sign in required." };
  }

  const cleanName = input.username.trim();
  if (cleanName.length < 2 || cleanName.length > 40) {
    return {
      success: false as const,
      error: "Explorer name must be between 2 and 40 characters.",
    };
  }

  const cleanAvatar = input.avatarUrl?.trim() || null;
  if (cleanAvatar && !/^https?:\/\//.test(cleanAvatar)) {
    return {
      success: false as const,
      error: "Avatar URL must start with http:// or https://",
    };
  }

  try {
    if (!isDatabaseConfigured()) {
      return { success: false as const, error: "Database is not configured." };
    }

    await ensureDatabaseSchema();
    await db
      .update(users)
      .set({
        username: cleanName,
        avatarUrl: cleanAvatar,
      })
      .where(eq(users.id, user.id));

    // Refresh local JWT session cookie if present
    const cookieStore = await cookies();
    if (cookieStore.get(SESSION_COOKIE_NAME)?.value) {
      const updatedToken = signSessionToken({
        ...user,
        username: cleanName,
        avatarUrl: cleanAvatar,
      });
      cookieStore.set(SESSION_COOKIE_NAME, updatedToken, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 14,
      });
    }

    revalidatePath("/profile");
    revalidatePath("/family");
    revalidatePath("/");

    return {
      success: true as const,
      user: { ...user, username: cleanName, avatarUrl: cleanAvatar },
    };
  } catch (err) {
    return {
      success: false as const,
      error: err instanceof Error ? err.message : "Failed to update profile.",
    };
  }
}

export async function updatePasswordAction(input: {
  currentPassword: string;
  newPassword: string;
}) {
  const user = await getServerSessionUser();
  if (!user) {
    return { success: false as const, error: "Sign in required." };
  }

  if (input.newPassword.length < 6) {
    return {
      success: false as const,
      error: "New password must be at least 6 characters.",
    };
  }

  try {
    const dbUrl = getDatabaseUrl();
    if (!dbUrl) {
      return { success: false as const, error: "Database is not configured." };
    }

    await ensureDatabaseSchema();
    const sql = neon(dbUrl);
    const rows = await sql`
      SELECT password_hash FROM local_accounts WHERE user_id = ${user.id} LIMIT 1
    `;

    if (rows.length === 0) {
      return {
        success: false as const,
        error:
          "Password change is only available for email/password accounts (OAuth accounts are managed by Google/GitHub).",
      };
    }

    if (!verifyPassword(input.currentPassword, String(rows[0].password_hash))) {
      return {
        success: false as const,
        error: "Current password is incorrect.",
      };
    }

    const nextHash = hashPassword(input.newPassword);
    await sql`
      UPDATE local_accounts SET password_hash = ${nextHash} WHERE user_id = ${user.id}
    `;

    return { success: true as const };
  } catch (err) {
    return {
      success: false as const,
      error: err instanceof Error ? err.message : "Failed to update password.",
    };
  }
}
