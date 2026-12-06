import type { GeographyType, MediaType, PinVisibility } from "@/db/schema";

export type UserRole = "admin" | "member";

export interface AuthUserSummary {
  id: string;
  email: string;
  username: string;
  avatarUrl: string | null;
  role?: UserRole;
  familyId?: string | null;
}

export interface FamilyMemberDTO {
  id: string;
  email: string;
  username: string;
  avatarUrl: string | null;
  role: UserRole;
  createdAt: string;
}

export interface FamilyInfoDTO {
  id: string;
  name: string;
  adminUserId: string;
  members: FamilyMemberDTO[];
}

export interface MediaItemDTO {
  id: string;
  userId: string;
  locationId: string;
  type: MediaType;
  url: string;
  thumbnailUrl: string | null;
  caption: string | null;
  createdAt: string;
  authorName?: string;
}

export interface TaggedUserDTO {
  id: string;
  username: string;
  email: string;
  avatarUrl: string | null;
}

export interface LocationWithMediaDTO {
  id: string;
  userId: string | null;
  name: string;
  country: string;
  geographyType: GeographyType;
  visibility: PinVisibility;
  latitude: number;
  longitude: number;
  createdAt: string;
  mediaCount: number;
  photoCount: number;
  videoCount: number;
  previewUrl: string | null;
  media: MediaItemDTO[];
  taggedMembers?: TaggedUserDTO[];
}

export interface FeaturedClusterCardDTO {
  id: string;
  locationId: string;
  locationName: string;
  country: string;
  geographyType: GeographyType;
  latitude: number;
  longitude: number;
  url: string;
  caption: string;
  rotation: number;
  offsetX: number;
  offsetY: number;
}

export type AppLogLevel = "debug" | "info" | "warn" | "error";

export interface AppLogDTO {
  id: string;
  level: AppLogLevel;
  event: string;
  message: string;
  requestId: string | null;
  userId: string | null;
  route: string | null;
  durationMs: number | null;
  meta: Record<string, unknown> | null;
  createdAt: string;
}
