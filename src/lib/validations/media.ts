import { z } from "zod";

export const GEOGRAPHY_TYPES = [
  "mountain",
  "beach",
  "cave",
  "forest",
  "desert",
  "urban",
] as const;

export const MEDIA_TYPES = ["photo", "video"] as const;

export const PIN_VISIBILITIES = ["private", "family"] as const;

export const locationInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Location name must be at least 2 characters")
    .max(120, "Location name is too long"),
  country: z
    .string()
    .trim()
    .min(2, "Country name is required")
    .max(80, "Country name is too long"),
  geographyType: z.enum(GEOGRAPHY_TYPES),
  visibility: z.enum(PIN_VISIBILITIES).default("family"),
  latitude: z.coerce
    .number()
    .min(-90, "Latitude must be between -90 and 90")
    .max(90, "Latitude must be between -90 and 90"),
  longitude: z.coerce
    .number()
    .min(-180, "Longitude must be between -180 and 180")
    .max(180, "Longitude must be between -180 and 180"),
});

const mediaUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) =>
      val.startsWith("/api/media/") ||
      val.startsWith("https://") ||
      val.startsWith("http://"),
    "Valid media URL is required"
  );

export const createMediaPinSchema = locationInputSchema.extend({
  locationId: z.string().uuid().optional().nullable(),
  taggedUserIds: z.array(z.string().uuid()).max(50).optional().default([]),
  type: z.enum(MEDIA_TYPES),
  url: mediaUrlSchema,
  thumbnailUrl: mediaUrlSchema.optional().nullable(),
  caption: z
    .string()
    .trim()
    .max(240, "Caption cannot exceed 240 characters")
    .optional()
    .nullable(),
});

export const updateLocationPinSchema = locationInputSchema.extend({
  locationId: z.string().uuid(),
  taggedUserIds: z.array(z.string().uuid()).max(50).optional().default([]),
});

export const signedUploadRequestSchema = z.object({
  fileName: z.string().min(1).max(200),
  mimeType: z.string().min(1),
  fileSize: z.number().positive(),
});

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

export const signupSchema = loginSchema.extend({
  username: z
    .string()
    .trim()
    .min(2, "Username must be at least 2 characters")
    .max(40, "Username cannot exceed 40 characters"),
});

export const adminSignupSchema = signupSchema.extend({
  familyName: z
    .string()
    .trim()
    .min(2, "Family name must be at least 2 characters")
    .max(60, "Family name is too long"),
});

export const addFamilyMemberSchema = z.object({
  username: z
    .string()
    .trim()
    .min(2, "Member name must be at least 2 characters")
    .max(40, "Member name is too long"),
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(6, "Temporary password must be at least 6 characters"),
});

export type LocationInput = z.infer<typeof locationInputSchema>;
export type CreateMediaPinInput = z.infer<typeof createMediaPinSchema>;
export type UpdateLocationPinInput = z.infer<typeof updateLocationPinSchema>;
export type SignedUploadRequestInput = z.infer<typeof signedUploadRequestSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type SignupInput = z.infer<typeof signupSchema>;
export type AdminSignupInput = z.infer<typeof adminSignupSchema>;
export type AddFamilyMemberInput = z.infer<typeof addFamilyMemberSchema>;
