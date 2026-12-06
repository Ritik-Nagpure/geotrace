import { randomUUID } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { neon } from "@neondatabase/serverless";
import { db, getDatabaseUrl, isDatabaseConfigured } from "@/db";
import { ensureDatabaseSchema } from "@/db/ensure-schema";
import { families, users } from "@/db/schema";
import { hashPassword } from "@/lib/auth";
import {
  e2eAddMemberToFamily,
  e2eCreateFamilyForAdmin,
  e2eGetFamilyForUser,
  e2eRemoveMemberFromFamily,
  isE2EMockActive,
} from "@/lib/e2e-store";
import type { FamilyInfoDTO } from "@/types/geoorbit";

export async function getFamilyForUser(
  userId: string
): Promise<FamilyInfoDTO | null> {
  if (isE2EMockActive()) return e2eGetFamilyForUser(userId);
  if (!isDatabaseConfigured()) return null;

  await ensureDatabaseSchema();

  const currentUser = await db.query.users.findFirst({
    where: eq(users.id, userId),
  });

  if (!currentUser?.familyId) return null;

  const family = await db.query.families.findFirst({
    where: eq(families.id, currentUser.familyId),
  });

  if (!family) return null;

  const members = await db.query.users.findMany({
    where: eq(users.familyId, family.id),
    orderBy: [asc(users.createdAt)],
  });

  return {
    id: family.id,
    name: family.name,
    adminUserId: family.adminUserId,
    members: members.map((m) => ({
      id: m.id,
      email: m.email,
      username: m.username,
      avatarUrl: m.avatarUrl,
      role: m.role === "admin" ? "admin" : "member",
      createdAt: m.createdAt.toISOString(),
    })),
  };
}

export async function createFamilyForAdmin(params: {
  adminUserId: string;
  familyName: string;
}) {
  if (isE2EMockActive()) return e2eCreateFamilyForAdmin(params);
  await ensureDatabaseSchema();

  const existing = await db.query.users.findFirst({
    where: eq(users.id, params.adminUserId),
  });

  if (existing?.familyId) {
    const existingFamily = await db.query.families.findFirst({
      where: eq(families.id, existing.familyId),
    });
    if (existingFamily) return existingFamily;
  }

  const [createdFamily] = await db
    .insert(families)
    .values({
      name: params.familyName.trim(),
      adminUserId: params.adminUserId,
    })
    .returning();

  await db
    .update(users)
    .set({
      role: "admin",
      familyId: createdFamily.id,
    })
    .where(eq(users.id, params.adminUserId));

  return createdFamily;
}

export async function addMemberToFamily(params: {
  familyId: string;
  username: string;
  email: string;
  password: string;
}) {
  if (isE2EMockActive()) return e2eAddMemberToFamily(params);
  await ensureDatabaseSchema();

  const normalizedEmail = params.email.trim().toLowerCase();
  const existingUser = await db.query.users.findFirst({
    where: eq(users.email, normalizedEmail),
  });

  const sql = neon(getDatabaseUrl()!);
  const passwordHash = hashPassword(params.password);

  if (existingUser) {
    if (existingUser.familyId && existingUser.familyId !== params.familyId) {
      throw new Error("This email already belongs to another family.");
    }

    await db
      .update(users)
      .set({
        username: params.username.trim(),
        familyId: params.familyId,
      })
      .where(eq(users.id, existingUser.id));

    await sql`
      INSERT INTO local_accounts (user_id, email, password_hash)
      VALUES (${existingUser.id}, ${normalizedEmail}, ${passwordHash})
      ON CONFLICT (email) DO UPDATE SET password_hash = ${passwordHash}
    `;

    return existingUser;
  }

  const memberId = randomUUID();
  const [createdUser] = await db
    .insert(users)
    .values({
      id: memberId,
      email: normalizedEmail,
      username: params.username.trim(),
      role: "member",
      familyId: params.familyId,
    })
    .returning();

  await sql`
    INSERT INTO local_accounts (user_id, email, password_hash)
    VALUES (${memberId}, ${normalizedEmail}, ${passwordHash})
    ON CONFLICT (email) DO UPDATE SET password_hash = ${passwordHash}
  `;

  return createdUser;
}

export async function removeMemberFromFamily(params: {
  familyId: string;
  memberId: string;
  adminUserId: string;
}) {
  if (isE2EMockActive()) {
    e2eRemoveMemberFromFamily(params);
    return;
  }
  await ensureDatabaseSchema();

  if (params.memberId === params.adminUserId) {
    throw new Error("Admin cannot remove themselves from the family.");
  }

  const member = await db.query.users.findFirst({
    where: eq(users.id, params.memberId),
  });

  if (!member || member.familyId !== params.familyId) {
    throw new Error("Family member not found.");
  }

  await db
    .update(users)
    .set({ familyId: null, role: "member" })
    .where(eq(users.id, params.memberId));
}
