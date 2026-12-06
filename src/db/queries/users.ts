import { eq } from "drizzle-orm";
import { db, isDatabaseConfigured } from "@/db";
import { ensureDatabaseSchema } from "@/db/ensure-schema";
import { users } from "@/db/schema";
import {
  e2eGetUserById,
  e2eUpsertUserProfile,
  isE2EMockActive,
} from "@/lib/e2e-store";
import type { UserRole } from "@/types/geoorbit";

export async function upsertUserProfile(input: {
  id: string;
  email: string;
  username?: string | null;
  avatarUrl?: string | null;
  role?: UserRole;
  familyId?: string | null;
}) {
  if (isE2EMockActive()) {
    return e2eUpsertUserProfile(input);
  }

  if (!isDatabaseConfigured()) {
    return null;
  }

  await ensureDatabaseSchema();

  const fallbackUsername =
    input.username?.trim() || input.email.split("@")[0] || "Explorer";

  const updateSet: {
    email: string;
    username: string;
    avatarUrl: string | null;
    role?: string;
    familyId?: string | null;
  } = {
    email: input.email,
    username: fallbackUsername,
    avatarUrl: input.avatarUrl ?? null,
  };

  if (input.role !== undefined) {
    updateSet.role = input.role;
  }
  if (input.familyId !== undefined) {
    updateSet.familyId = input.familyId;
  }

  const [record] = await db
    .insert(users)
    .values({
      id: input.id,
      email: input.email,
      username: fallbackUsername,
      avatarUrl: input.avatarUrl ?? null,
      role: input.role ?? "member",
      familyId: input.familyId ?? null,
    })
    .onConflictDoUpdate({
      target: users.id,
      set: updateSet,
    })
    .returning();

  return record;
}

export async function getUserById(id: string) {
  if (isE2EMockActive()) {
    return e2eGetUserById(id);
  }

  if (!isDatabaseConfigured()) {
    return null;
  }

  await ensureDatabaseSchema();
  return db.query.users.findFirst({
    where: eq(users.id, id),
  });
}
