"use server";

import { revalidatePath } from "next/cache";
import {
  addMemberToFamily,
  createFamilyForAdmin,
  removeMemberFromFamily,
} from "@/db/queries/family";
import { upsertUserProfile } from "@/db/queries/users";
import { getServerSessionUser } from "@/lib/auth";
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
    return { success: true as const, familyId: family.id };
  } catch (err) {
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
    return { success: true as const };
  } catch (err) {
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
    return { success: true as const };
  } catch (err) {
    return {
      success: false as const,
      error:
        err instanceof Error ? err.message : "Failed to remove family member.",
    };
  }
}
