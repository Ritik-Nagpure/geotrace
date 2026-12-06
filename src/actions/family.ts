"use server";

import { revalidatePath } from "next/cache";
import {
  addMemberToFamily,
  createFamilyForAdmin,
  removeMemberFromFamily,
} from "@/db/queries/family";
import { upsertUserProfile } from "@/db/queries/users";
import { getServerSessionUser } from "@/lib/auth";
import { logger } from "@/lib/logger";
import {
  addFamilyMemberSchema,
  type AddFamilyMemberInput,
} from "@/lib/validations/media";

export async function createFamilyAction(familyName: string) {
  const user = await getServerSessionUser();
  if (!user) {
    return { success: false as const, error: "Sign in required." };
  }

  const trimmed = familyName.trim();
  if (trimmed.length < 2) {
    return {
      success: false as const,
      error: "Family name must be at least 2 characters.",
    };
  }

  try {
    await upsertUserProfile({
      id: user.id,
      email: user.email,
      username: user.username,
      avatarUrl: user.avatarUrl,
    });

    const family = await createFamilyForAdmin({
      adminUserId: user.id,
      familyName: trimmed,
    });

    revalidatePath("/family");
    revalidatePath("/");
    logger.info("family.created", "Created family space for admin", {
      userId: user.id,
      route: "action:createFamilyAction",
      meta: { familyId: family.id },
    });
    return { success: true as const, familyId: family.id };
  } catch (err) {
    logger.error("family.create_failed", "Failed to create family", {
      userId: user.id,
      route: "action:createFamilyAction",
      error: err,
    });
    return {
      success: false as const,
      error: err instanceof Error ? err.message : "Could not create family.",
    };
  }
}

export async function addFamilyMemberAction(rawInput: AddFamilyMemberInput) {
  const user = await getServerSessionUser();
  if (!user) {
    return { success: false as const, error: "Sign in required." };
  }
  if (user.role !== "admin" || !user.familyId) {
    return {
      success: false as const,
      error: "Only a Family Admin can add family members.",
    };
  }

  const parsed = addFamilyMemberSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false as const,
      error: parsed.error.issues[0]?.message ?? "Invalid member details.",
    };
  }

  try {
    await addMemberToFamily({
      familyId: user.familyId,
      username: parsed.data.username,
      email: parsed.data.email,
      password: parsed.data.password,
    });

    revalidatePath("/family");
    logger.info("family.member_added", "Admin added family member", {
      userId: user.id,
      route: "action:addFamilyMemberAction",
      meta: { familyId: user.familyId },
    });
    return { success: true as const };
  } catch (err) {
    logger.warn("family.member_add_failed", "Failed to add family member", {
      userId: user.id,
      route: "action:addFamilyMemberAction",
      error: err,
    });
    return {
      success: false as const,
      error:
        err instanceof Error ? err.message : "Failed to add family member.",
    };
  }
}

export async function removeFamilyMemberAction(memberId: string) {
  const user = await getServerSessionUser();
  if (!user || user.role !== "admin" || !user.familyId) {
    return {
      success: false as const,
      error: "Only a Family Admin can remove members.",
    };
  }

  try {
    await removeMemberFromFamily({
      familyId: user.familyId,
      memberId,
      adminUserId: user.id,
    });

    revalidatePath("/family");
    logger.info("family.member_removed", "Admin removed family member", {
      userId: user.id,
      route: "action:removeFamilyMemberAction",
      meta: { familyId: user.familyId, removedMemberId: memberId },
    });
    return { success: true as const };
  } catch (err) {
    logger.warn("family.member_remove_denied", "Failed removing family member", {
      userId: user.id,
      route: "action:removeFamilyMemberAction",
      meta: { memberId },
      error: err,
    });
    return {
      success: false as const,
      error:
        err instanceof Error ? err.message : "Failed to remove family member.",
    };
  }
}
