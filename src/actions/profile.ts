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
import {
  e2eUpdatePassword,
  e2eUpsertUserProfile,
  isE2EMockActive,
} from "@/lib/e2e-store";
import { logger } from "@/lib/logger";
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
    if (isE2EMockActive()) {
      e2eUpsertUserProfile({
        id: user.id,
        email: user.email,
        username: cleanName,
        avatarUrl: cleanAvatar,
      });
    } else {
      if (!isDatabaseConfigured()) {
        return {
          success: false as const,
          error: "Database is not configured.",
        };
      }

      await ensureDatabaseSchema();
      await db
        .update(users)
        .set({
          username: cleanName,
          avatarUrl: cleanAvatar,
        })
        .where(eq(users.id, user.id));
    }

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

    logger.info("profile.updated", "Updated user profile", {
      userId: user.id,
      route: "action:updateProfileAction",
    });

    return {
      success: true as const,
      user: { ...user, username: cleanName, avatarUrl: cleanAvatar },
    };
  } catch (err) {
    logger.error("profile.update_failed", "Failed updating user profile", {
      userId: user.id,
      route: "action:updateProfileAction",
      error: err,
    });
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
    if (isE2EMockActive()) {
      const outcome = e2eUpdatePassword({
        userId: user.id,
        currentPassword: input.currentPassword,
        newPassword: input.newPassword,
      });
      if (outcome.success) {
        logger.info("profile.password_updated", "User changed password (E2E store)", {
          userId: user.id,
          route: "action:updatePasswordAction",
        });
      } else {
        logger.warn("profile.password_rejected", outcome.error, {
          userId: user.id,
          route: "action:updatePasswordAction",
        });
      }
      return outcome;
    }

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
      logger.warn("profile.password_rejected", "Password update rejected due to incorrect current password", {
        userId: user.id,
        route: "action:updatePasswordAction",
      });
      return {
        success: false as const,
        error: "Current password is incorrect.",
      };
    }

    const nextHash = hashPassword(input.newPassword);
    await sql`
      UPDATE local_accounts SET password_hash = ${nextHash} WHERE user_id = ${user.id}
    `;

    logger.info("profile.password_updated", "User updated account password", {
      userId: user.id,
      route: "action:updatePasswordAction",
    });

    return { success: true as const };
  } catch (err) {
    logger.error("profile.password_failed", "Failed updating password", {
      userId: user.id,
      route: "action:updatePasswordAction",
      error: err,
    });
    return {
      success: false as const,
      error: err instanceof Error ? err.message : "Failed to update password.",
    };
  }
}
