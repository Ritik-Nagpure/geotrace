import { eq } from "drizzle-orm";
import { db, isDatabaseConfigured } from "@/db";
import { users } from "@/db/schema";

export async function upsertUserProfile(input: {
  id: string;
  email: string;
  username?: string | null;
  avatarUrl?: string | null;
}) {
  if (!isDatabaseConfigured()) {
    return null;
  }

  const fallbackUsername =
    input.username?.trim() || input.email.split("@")[0] || "Explorer";

  const [record] = await db
    .insert(users)
    .values({
      id: input.id,
      email: input.email,
      username: fallbackUsername,
      avatarUrl: input.avatarUrl ?? null,
    })
    .onConflictDoUpdate({
      target: users.id,
      set: {
        email: input.email,
        username: fallbackUsername,
        avatarUrl: input.avatarUrl ?? null,
      },
    })
    .returning();

  return record;
}

export async function getUserById(id: string) {
  if (!isDatabaseConfigured()) {
    return null;
  }

  return db.query.users.findFirst({
    where: eq(users.id, id),
  });
}
