import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { isDatabaseConfigured } from "@/db";
import type { GeographyType, MediaType, PinVisibility } from "@/db/schema";
import { canViewerAccessLocation } from "@/lib/location-access";
import { hashPassword, verifyPassword } from "@/lib/auth";
import type {
  AppLogDTO,
  AppLogLevel,
  AuthUserSummary,
  FamilyInfoDTO,
  FeaturedClusterCardDTO,
  LocationWithMediaDTO,
  MediaItemDTO,
  TaggedUserDTO,
  UserRole,
} from "@/types/geoorbit";

export const E2E_TEST_PASSWORD = "TestPass!123";

export const E2E_ACCOUNTS = {
  admin: {
    id: "10000000-0000-4000-8000-000000000001",
    email: "e2e-admin@wandervault.test",
    username: "E2E Admin",
    role: "admin" as UserRole,
    familyId: "20000000-0000-4000-8000-000000000001",
  },
  taggedMember: {
    id: "10000000-0000-4000-8000-000000000002",
    email: "e2e-member@wandervault.test",
    username: "E2E Tagged Member",
    role: "member" as UserRole,
    familyId: "20000000-0000-4000-8000-000000000001",
  },
  untaggedMember: {
    id: "10000000-0000-4000-8000-000000000003",
    email: "e2e-untagged@wandervault.test",
    username: "E2E Untagged Member",
    role: "member" as UserRole,
    familyId: "20000000-0000-4000-8000-000000000001",
  },
  outsider: {
    id: "10000000-0000-4000-8000-000000000004",
    email: "e2e-outsider@wandervault.test",
    username: "E2E Outsider",
    role: "member" as UserRole,
    familyId: null,
  },
};

export function isE2EMockActive(): boolean {
  if (process.env.RENDER || process.env.VERCEL_ENV === "production") {
    return false;
  }
  return process.env.E2E_TEST_MODE === "1" && !isDatabaseConfigured();
}

export function getE2EStorePath(): string {
  return (
    process.env.E2E_STATE_FILE ||
    path.join(os.tmpdir(), "wandervault-e2e-store.json")
  );
}

interface E2EUser {
  id: string;
  email: string;
  username: string;
  avatarUrl: string | null;
  role: UserRole;
  familyId: string | null;
  passwordHash: string;
  createdAt: string;
}

interface E2EFamily {
  id: string;
  name: string;
  adminUserId: string;
}

interface E2ELocation {
  id: string;
  userId: string | null;
  name: string;
  country: string;
  geographyType: GeographyType;
  visibility: PinVisibility;
  latitude: number;
  longitude: number;
  taggedUserIds: string[];
  createdAt: string;
}

interface E2EMedia {
  id: string;
  userId: string;
  locationId: string;
  type: MediaType;
  url: string;
  thumbnailUrl: string | null;
  caption: string | null;
  createdAt: string;
}

interface E2EAsset {
  id: string;
  userId: string;
  mimeType: string;
  dataBase64: string;
}

interface E2EState {
  users: E2EUser[];
  families: E2EFamily[];
  locations: E2ELocation[];
  media: E2EMedia[];
  assets: E2EAsset[];
  logs?: AppLogDTO[];
}

function createInitialE2EState(): E2EState {
  const defaultHash = hashPassword(E2E_TEST_PASSWORD);
  const now = new Date("2026-01-01T00:00:00.000Z").toISOString();
  return {
    users: [
      {
        ...E2E_ACCOUNTS.admin,
        avatarUrl: null,
        passwordHash: defaultHash,
        createdAt: now,
      },
      {
        ...E2E_ACCOUNTS.taggedMember,
        avatarUrl: null,
        passwordHash: defaultHash,
        createdAt: now,
      },
      {
        ...E2E_ACCOUNTS.untaggedMember,
        avatarUrl: null,
        passwordHash: defaultHash,
        createdAt: now,
      },
      {
        ...E2E_ACCOUNTS.outsider,
        avatarUrl: null,
        passwordHash: defaultHash,
        createdAt: now,
      },
    ],
    families: [
      {
        id: E2E_ACCOUNTS.admin.familyId,
        name: "E2E Family",
        adminUserId: E2E_ACCOUNTS.admin.id,
      },
    ],
    locations: [],
    media: [],
    assets: [],
    logs: [],
  };
}

function readState(): E2EState {
  const filePath = getE2EStorePath();
  if (!existsSync(filePath)) {
    const seeded = createInitialE2EState();
    writeState(seeded);
    return seeded;
  }
  try {
    const raw = readFileSync(filePath, "utf8");
    return JSON.parse(raw) as E2EState;
  } catch {
    const seeded = createInitialE2EState();
    writeState(seeded);
    return seeded;
  }
}

function writeState(state: E2EState): void {
  const filePath = getE2EStorePath();
  mkdirSync(path.dirname(filePath), { recursive: true });
  writeFileSync(filePath, JSON.stringify(state), "utf8");
}

function mapLocationDTO(loc: E2ELocation, state: E2EState): LocationWithMediaDTO {
  const usersById = new Map(state.users.map((u) => [u.id, u]));
  const locMedia: MediaItemDTO[] = state.media
    .filter((m) => m.locationId === loc.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((m) => ({
      id: m.id,
      userId: m.userId,
      locationId: m.locationId,
      type: m.type,
      url: m.url,
      thumbnailUrl: m.thumbnailUrl,
      caption: m.caption,
      createdAt: m.createdAt,
      authorName: usersById.get(m.userId)?.username,
    }));

  const photos = locMedia.filter((m) => m.type === "photo");
  const videos = locMedia.filter((m) => m.type === "video");
  const taggedMembers: TaggedUserDTO[] = loc.taggedUserIds
    .map((id) => usersById.get(id))
    .filter((u): u is E2EUser => Boolean(u))
    .map((u) => ({
      id: u.id,
      username: u.username,
      email: u.email,
      avatarUrl: u.avatarUrl,
    }));

  return {
    id: loc.id,
    userId: loc.userId,
    name: loc.name,
    country: loc.country,
    geographyType: loc.geographyType,
    visibility: loc.visibility,
    latitude: loc.latitude,
    longitude: loc.longitude,
    createdAt: loc.createdAt,
    mediaCount: locMedia.length,
    photoCount: photos.length,
    videoCount: videos.length,
    previewUrl:
      photos[0]?.thumbnailUrl || photos[0]?.url || videos[0]?.thumbnailUrl || null,
    media: locMedia,
    taggedMembers,
  };
}

export function e2eGetUserById(id: string): E2EUser | null {
  const state = readState();
  return state.users.find((u) => u.id === id) ?? null;
}

export function e2eUpsertUserProfile(input: {
  id: string;
  email: string;
  username?: string | null;
  avatarUrl?: string | null;
  role?: UserRole;
  familyId?: string | null;
}): E2EUser {
  const state = readState();
  const idx = state.users.findIndex((u) => u.id === input.id);
  if (idx >= 0) {
    const existing = state.users[idx];
    const updated: E2EUser = {
      ...existing,
      email: input.email,
      username: input.username?.trim() || existing.username,
      avatarUrl:
        input.avatarUrl !== undefined ? input.avatarUrl : existing.avatarUrl,
      role: input.role ?? existing.role,
      familyId:
        input.familyId !== undefined ? input.familyId : existing.familyId,
    };
    state.users[idx] = updated;
    writeState(state);
    return updated;
  }

  const created: E2EUser = {
    id: input.id,
    email: input.email,
    username: input.username?.trim() || input.email.split("@")[0] || "Explorer",
    avatarUrl: input.avatarUrl ?? null,
    role: input.role ?? "member",
    familyId: input.familyId ?? null,
    passwordHash: hashPassword(E2E_TEST_PASSWORD),
    createdAt: new Date().toISOString(),
  };
  state.users.push(created);
  writeState(state);
  return created;
}

export function e2eSignupOrLogin(params: {
  mode: "login" | "signup" | "admin-login" | "admin-signup";
  email: string;
  password: string;
  username?: string;
  familyName?: string;
}):
  | { ok: true; user: AuthUserSummary }
  | { ok: false; status: number; error: string } {
  const state = readState();
  const normalizedEmail = params.email.trim().toLowerCase();

  if (params.mode === "signup" || params.mode === "admin-signup") {
    if (state.users.some((u) => u.email === normalizedEmail)) {
      return {
        ok: false,
        status: 409,
        error: "An account with this email already exists. Please sign in.",
      };
    }

    const userId = randomUUID();
    const isAdminSignup = params.mode === "admin-signup";
    let familyId: string | null = null;
    if (isAdminSignup) {
      familyId = randomUUID();
      state.families.push({
        id: familyId,
        name: params.familyName?.trim() || "Family Vault",
        adminUserId: userId,
      });
    }

    const user: E2EUser = {
      id: userId,
      email: normalizedEmail,
      username:
        params.username?.trim() || normalizedEmail.split("@")[0] || "Explorer",
      avatarUrl: null,
      role: isAdminSignup ? "admin" : "member",
      familyId,
      passwordHash: hashPassword(params.password),
      createdAt: new Date().toISOString(),
    };
    state.users.push(user);
    writeState(state);

    return {
      ok: true,
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        avatarUrl: user.avatarUrl,
        role: user.role,
        familyId: user.familyId,
      },
    };
  }

  const found = state.users.find((u) => u.email === normalizedEmail);
  if (!found || !verifyPassword(params.password, found.passwordHash)) {
    return { ok: false, status: 401, error: "Invalid email or password." };
  }

  if (params.mode === "admin-login" && found.role !== "admin") {
    return {
      ok: false,
      status: 403,
      error:
        "This account is a Member account. Use standard Sign In or create a Family Admin account.",
    };
  }

  return {
    ok: true,
    user: {
      id: found.id,
      email: found.email,
      username: found.username,
      avatarUrl: found.avatarUrl,
      role: found.role,
      familyId: found.familyId,
    },
  };
}

export function e2eUpdatePassword(params: {
  userId: string;
  currentPassword: string;
  newPassword: string;
}): { success: true } | { success: false; error: string } {
  const state = readState();
  const user = state.users.find((u) => u.id === params.userId);
  if (!user) return { success: false, error: "Account not found." };
  if (!verifyPassword(params.currentPassword, user.passwordHash)) {
    return { success: false, error: "Current password is incorrect." };
  }
  user.passwordHash = hashPassword(params.newPassword);
  writeState(state);
  return { success: true };
}

export function e2eStoreAsset(params: {
  userId: string;
  mimeType: string;
  dataBase64: string;
}): string {
  const state = readState();
  const id = randomUUID();
  state.assets.push({
    id,
    userId: params.userId,
    mimeType: params.mimeType,
    dataBase64: params.dataBase64,
  });
  writeState(state);
  return id;
}

export function e2eGetAsset(id: string): E2EAsset | null {
  const state = readState();
  return state.assets.find((a) => a.id === id) ?? null;
}

export function e2eGetFamilyForUser(userId: string): FamilyInfoDTO | null {
  const state = readState();
  const current = state.users.find((u) => u.id === userId);
  if (!current?.familyId) return null;
  const fam = state.families.find((f) => f.id === current.familyId);
  if (!fam) return null;

  const members = state.users
    .filter((u) => u.familyId === fam.id)
    .map((m) => ({
      id: m.id,
      email: m.email,
      username: m.username,
      avatarUrl: m.avatarUrl,
      role: m.role,
      createdAt: m.createdAt,
    }));

  return {
    id: fam.id,
    name: fam.name,
    adminUserId: fam.adminUserId,
    members,
  };
}

export function e2eCreateFamilyForAdmin(params: {
  adminUserId: string;
  familyName: string;
}): E2EFamily {
  const state = readState();
  const user = state.users.find((u) => u.id === params.adminUserId);
  if (user?.familyId) {
    const existing = state.families.find((f) => f.id === user.familyId);
    if (existing) return existing;
  }
  const fam: E2EFamily = {
    id: randomUUID(),
    name: params.familyName.trim(),
    adminUserId: params.adminUserId,
  };
  state.families.push(fam);
  if (user) {
    user.role = "admin";
    user.familyId = fam.id;
  }
  writeState(state);
  return fam;
}

export function e2eAddMemberToFamily(params: {
  familyId: string;
  username: string;
  email: string;
  password: string;
}) {
  const state = readState();
  const normalizedEmail = params.email.trim().toLowerCase();
  const existing = state.users.find((u) => u.email === normalizedEmail);
  const hash = hashPassword(params.password);

  if (existing) {
    if (existing.familyId && existing.familyId !== params.familyId) {
      throw new Error("This email already belongs to another family.");
    }
    existing.username = params.username.trim();
    existing.familyId = params.familyId;
    existing.passwordHash = hash;
    writeState(state);
    return existing;
  }

  const created: E2EUser = {
    id: randomUUID(),
    email: normalizedEmail,
    username: params.username.trim(),
    avatarUrl: null,
    role: "member",
    familyId: params.familyId,
    passwordHash: hash,
    createdAt: new Date().toISOString(),
  };
  state.users.push(created);
  writeState(state);
  return created;
}

export function e2eRemoveMemberFromFamily(params: {
  familyId: string;
  memberId: string;
  adminUserId: string;
}) {
  if (params.memberId === params.adminUserId) {
    throw new Error("Admin cannot remove themselves from the family.");
  }
  const state = readState();
  const member = state.users.find((u) => u.id === params.memberId);
  if (!member || member.familyId !== params.familyId) {
    throw new Error("Family member not found.");
  }
  member.familyId = null;
  member.role = "member";
  writeState(state);
}

export function e2eGetLocationsWithMedia(
  viewer: AuthUserSummary | null
): LocationWithMediaDTO[] {
  if (!viewer) return [];
  const state = readState();
  const usersById = new Map(state.users.map((u) => [u.id, u]));

  return state.locations
    .filter((loc) => {
      const ownerFamilyId = loc.userId
        ? usersById.get(loc.userId)?.familyId ?? null
        : null;
      const mediaAuthors = state.media
        .filter((m) => m.locationId === loc.id)
        .map((m) => m.userId);
      return canViewerAccessLocation({
        viewer,
        locationUserId: loc.userId,
        visibility: loc.visibility,
        ownerFamilyId,
        taggedUserIds: loc.taggedUserIds,
        mediaAuthorIds: mediaAuthors,
      });
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((loc) => mapLocationDTO(loc, state));
}

export function e2eGetLocationById(
  locationId: string,
  viewer: AuthUserSummary | null
): LocationWithMediaDTO | null {
  if (!viewer) return null;
  const state = readState();
  const loc = state.locations.find((l) => l.id === locationId);
  if (!loc) return null;

  const usersById = new Map(state.users.map((u) => [u.id, u]));
  const ownerFamilyId = loc.userId
    ? usersById.get(loc.userId)?.familyId ?? null
    : null;
  const mediaAuthors = state.media
    .filter((m) => m.locationId === loc.id)
    .map((m) => m.userId);

  if (
    !canViewerAccessLocation({
      viewer,
      locationUserId: loc.userId,
      visibility: loc.visibility,
      ownerFamilyId,
      taggedUserIds: loc.taggedUserIds,
      mediaAuthorIds: mediaAuthors,
    })
  ) {
    return null;
  }

  return mapLocationDTO(loc, state);
}

export function e2eGetFeaturedMediaClusters(
  viewer: AuthUserSummary | null
): FeaturedClusterCardDTO[][] {
  const ROTATIONS = [-7, 4, -3, 6, -5, 7, -4, 5, -6];
  const OFFSETS = [
    { x: -10, y: 6 },
    { x: 8, y: -4 },
    { x: 0, y: 0 },
  ];
  const visible = e2eGetLocationsWithMedia(viewer);
  const cards: FeaturedClusterCardDTO[] = [];
  for (const loc of visible) {
    for (const item of loc.media) {
      if (item.type !== "photo") continue;
      const idx = cards.length;
      const off = OFFSETS[idx % OFFSETS.length];
      cards.push({
        id: item.id,
        locationId: loc.id,
        locationName: loc.name,
        country: loc.country,
        geographyType: loc.geographyType,
        latitude: loc.latitude,
        longitude: loc.longitude,
        url: item.thumbnailUrl || item.url,
        caption: item.caption || `${loc.name}, ${loc.country}`,
        rotation: ROTATIONS[idx % ROTATIONS.length],
        offsetX: off.x,
        offsetY: off.y,
      });
      if (cards.length >= 9) break;
    }
    if (cards.length >= 9) break;
  }
  const clusters: FeaturedClusterCardDTO[][] = [];
  for (let i = 0; i < cards.length; i += 3) {
    clusters.push(cards.slice(i, i + 3));
  }
  return clusters.slice(0, 3);
}

export function e2eFindOrCreateLocation(input: {
  locationId?: string | null;
  userId: string;
  name: string;
  country: string;
  geographyType: GeographyType;
  visibility: PinVisibility;
  latitude: number;
  longitude: number;
}): E2ELocation {
  const state = readState();
  if (input.locationId) {
    const existing = state.locations.find((l) => l.id === input.locationId);
    if (existing) return existing;
  }
  const nearby = state.locations.find(
    (l) =>
      l.userId === input.userId &&
      l.country === input.country &&
      Math.abs(l.latitude - input.latitude) <= 0.05 &&
      Math.abs(l.longitude - input.longitude) <= 0.05
  );
  if (nearby) return nearby;

  const created: E2ELocation = {
    id: randomUUID(),
    userId: input.userId,
    name: input.name,
    country: input.country,
    geographyType: input.geographyType,
    visibility: input.visibility,
    latitude: input.latitude,
    longitude: input.longitude,
    taggedUserIds: [],
    createdAt: new Date().toISOString(),
  };
  state.locations.push(created);
  writeState(state);
  return created;
}

export function e2eSyncLocationTags(params: {
  locationId: string;
  ownerUserId: string;
  taggedUserIds: string[];
}) {
  const state = readState();
  const loc = state.locations.find((l) => l.id === params.locationId);
  const owner = state.users.find((u) => u.id === params.ownerUserId);
  if (!loc) return;
  if (!owner?.familyId) {
    loc.taggedUserIds = [];
    writeState(state);
    return;
  }

  const allowedIds = new Set(
    state.users
      .filter((u) => u.familyId === owner.familyId && u.id !== owner.id)
      .map((u) => u.id)
  );
  loc.taggedUserIds = Array.from(
    new Set(params.taggedUserIds.filter((id) => allowedIds.has(id)))
  );
  writeState(state);
}

export function e2eUpdateLocationPin(params: {
  locationId: string;
  actorUserId: string;
  isAdmin: boolean;
  name: string;
  country: string;
  geographyType: GeographyType;
  visibility: PinVisibility;
  latitude: number;
  longitude: number;
  taggedUserIds: string[];
}): LocationWithMediaDTO | null {
  const state = readState();
  const loc = state.locations.find((l) => l.id === params.locationId);
  if (!loc) return null;

  const owner = loc.userId
    ? state.users.find((u) => u.id === loc.userId)
    : undefined;
  const actor = state.users.find((u) => u.id === params.actorUserId);
  const sameFamilyAdmin = Boolean(
    params.isAdmin &&
      owner?.familyId &&
      actor?.familyId &&
      owner.familyId === actor.familyId
  );

  if (loc.userId !== params.actorUserId && !sameFamilyAdmin) {
    throw new Error("Only the pin owner or family admin can edit this pin.");
  }

  const resolvedOwnerId = loc.userId ?? params.actorUserId;
  loc.userId = resolvedOwnerId;
  loc.name = params.name.trim();
  loc.country = params.country.trim();
  loc.geographyType = params.geographyType;
  loc.visibility = params.visibility;
  loc.latitude = params.latitude;
  loc.longitude = params.longitude;
  writeState(state);

  e2eSyncLocationTags({
    locationId: loc.id,
    ownerUserId: resolvedOwnerId,
    taggedUserIds: params.taggedUserIds,
  });

  const nextState = readState();
  const refreshed = nextState.locations.find((l) => l.id === params.locationId);
  return refreshed ? mapLocationDTO(refreshed, nextState) : null;
}

export function e2eUpdateLocationVisibility(params: {
  locationId: string;
  actorUserId: string;
  isAdmin: boolean;
  visibility: PinVisibility;
}) {
  const state = readState();
  const loc = state.locations.find((l) => l.id === params.locationId);
  if (!loc) return null;

  const owner = loc.userId
    ? state.users.find((u) => u.id === loc.userId)
    : undefined;
  const actor = state.users.find((u) => u.id === params.actorUserId);
  const sameFamilyAdmin = Boolean(
    params.isAdmin &&
      owner?.familyId &&
      actor?.familyId &&
      owner.familyId === actor.familyId
  );
  if (loc.userId !== params.actorUserId && !sameFamilyAdmin) {
    throw new Error("Only the pin owner or admin can change visibility.");
  }

  loc.visibility = params.visibility;
  writeState(state);
  return loc;
}

export function e2eDeleteLocationById(params: {
  locationId: string;
  actorUserId: string;
  isAdmin: boolean;
}) {
  const state = readState();
  const idx = state.locations.findIndex((l) => l.id === params.locationId);
  if (idx < 0) return null;
  const loc = state.locations[idx];

  const owner = loc.userId
    ? state.users.find((u) => u.id === loc.userId)
    : undefined;
  const actor = state.users.find((u) => u.id === params.actorUserId);
  const sameFamilyAdmin = Boolean(
    params.isAdmin &&
      owner?.familyId &&
      actor?.familyId &&
      owner.familyId === actor.familyId
  );

  if (loc.userId !== params.actorUserId && !sameFamilyAdmin) {
    throw new Error("You do not have permission to delete this pin.");
  }

  state.locations.splice(idx, 1);
  const removedUrls = new Set(
    state.media.filter((m) => m.locationId === loc.id).map((m) => m.url)
  );
  state.media = state.media.filter((m) => m.locationId !== loc.id);
  state.assets = state.assets.filter(
    (a) => !removedUrls.has(`/api/media/${a.id}`)
  );
  writeState(state);
  return loc;
}

export function e2eCreateMediaRecord(input: {
  userId: string;
  locationId: string;
  type: MediaType;
  url: string;
  thumbnailUrl?: string | null;
  caption?: string | null;
}): E2EMedia {
  const state = readState();
  const created: E2EMedia = {
    id: randomUUID(),
    userId: input.userId,
    locationId: input.locationId,
    type: input.type,
    url: input.url,
    thumbnailUrl: input.thumbnailUrl ?? null,
    caption: input.caption ?? null,
    createdAt: new Date().toISOString(),
  };
  state.media.push(created);
  writeState(state);
  return created;
}

export function e2eDeleteMediaRecord(params: {
  mediaId: string;
  actorUserId: string;
  isAdmin: boolean;
}) {
  const state = readState();
  const idx = state.media.findIndex((m) => m.id === params.mediaId);
  if (idx < 0) return null;
  const item = state.media[idx];
  const loc = state.locations.find((l) => l.id === item.locationId);

  const canDelete =
    item.userId === params.actorUserId ||
    loc?.userId === params.actorUserId ||
    params.isAdmin;
  if (!canDelete) {
    throw new Error("You do not have permission to delete this media item.");
  }

  state.media.splice(idx, 1);
  state.assets = state.assets.filter((a) => item.url !== `/api/media/${a.id}`);
  writeState(state);
  return item;
}

export function e2eUpdateMediaCaption(params: {
  mediaId: string;
  actorUserId: string;
  isAdmin: boolean;
  caption: string | null;
}) {
  const state = readState();
  const item = state.media.find((m) => m.id === params.mediaId);
  if (!item) return null;
  const loc = state.locations.find((l) => l.id === item.locationId);

  const canEdit =
    item.userId === params.actorUserId ||
    loc?.userId === params.actorUserId ||
    params.isAdmin;
  if (!canEdit) {
    throw new Error("You do not have permission to edit this media item.");
  }

  item.caption = params.caption;
  writeState(state);
  return item;
}

export function e2eAppendAppLog(entry: Omit<AppLogDTO, "id">): AppLogDTO {
  const state = readState();
  const created: AppLogDTO = {
    id: randomUUID(),
    ...entry,
  };
  const nextLogs = [created, ...(state.logs ?? [])].slice(0, 300);
  state.logs = nextLogs;
  writeState(state);
  return created;
}

export function e2eQueryAppLogs(params?: {
  level?: AppLogLevel | "all";
  search?: string;
  limit?: number;
}): AppLogDTO[] {
  const state = readState();
  const limit = Math.min(200, Math.max(1, params?.limit ?? 100));
  const needle = params?.search?.trim().toLowerCase() || "";
  const level = params?.level && params.level !== "all" ? params.level : null;

  return (state.logs ?? [])
    .filter((entry) => {
      if (level && entry.level !== level) return false;
      if (!needle) return true;
      return (
        entry.event.toLowerCase().includes(needle) ||
        entry.message.toLowerCase().includes(needle) ||
        (entry.route?.toLowerCase().includes(needle) ?? false) ||
        (entry.requestId?.toLowerCase().includes(needle) ?? false) ||
        (entry.userId?.toLowerCase().includes(needle) ?? false)
      );
    })
    .slice(0, limit);
}
