import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  addFamilyMemberSchema,
  adminSignupSchema,
  createMediaPinSchema,
  locationInputSchema,
  loginSchema,
  signedUploadRequestSchema,
  signupSchema,
  updateLocationPinSchema,
} from "../src/lib/validations/media";
import {
  buildStorageObjectPath,
  inferMediaTypeFromMime,
} from "../src/lib/storage";

describe("validation schemas & storage helpers", () => {
  it("accepts valid location and media pin payloads", () => {
    const loc = locationInputSchema.safeParse({
      name: "Swiss Alps",
      country: "Switzerland",
      geographyType: "mountain",
      latitude: 45.9766,
      longitude: 7.6585,
    });
    assert.equal(loc.success, true);

    const pin = createMediaPinSchema.safeParse({
      name: "Swiss Alps",
      country: "Switzerland",
      geographyType: "mountain",
      latitude: 45.9766,
      longitude: 7.6585,
      type: "photo",
      url: "https://example.supabase.co/storage/v1/object/public/travel-media/alps.jpg",
      caption: "Sunrise over Matterhorn",
    });
    assert.equal(pin.success, true);

    const updatedPin = updateLocationPinSchema.safeParse({
      locationId: "11111111-1111-4111-8111-111111111111",
      name: "Berlin",
      country: "Germany",
      geographyType: "urban",
      visibility: "family",
      latitude: 52.52,
      longitude: 13.405,
      taggedUserIds: ["22222222-2222-4222-8222-222222222222"],
    });
    assert.equal(updatedPin.success, true);

    const badTagUpdate = updateLocationPinSchema.safeParse({
      locationId: "11111111-1111-4111-8111-111111111111",
      name: "Berlin",
      country: "Germany",
      geographyType: "urban",
      visibility: "family",
      latitude: 52.52,
      longitude: 13.405,
      taggedUserIds: ["not-a-uuid"],
    });
    assert.equal(badTagUpdate.success, false);
  });

  it("rejects out-of-bounds coordinates and invalid geography types", () => {
    const badLat = locationInputSchema.safeParse({
      name: "Nowhere",
      country: "Earth",
      geographyType: "mountain",
      latitude: 120,
      longitude: 10,
    });
    assert.equal(badLat.success, false);

    const badGeo = locationInputSchema.safeParse({
      name: "Nowhere",
      country: "Earth",
      geographyType: "glacier",
      latitude: 10,
      longitude: 10,
    });
    assert.equal(badGeo.success, false);
  });

  it("validates auth and signed upload schemas", () => {
    assert.equal(
      loginSchema.safeParse({
        email: "user@wandervault.space",
        password: "secret123",
      }).success,
      true
    );
    assert.equal(
      signupSchema.safeParse({
        email: "user@wandervault.space",
        password: "123",
        username: "a",
      }).success,
      false
    );
    assert.equal(
      signedUploadRequestSchema.safeParse({
        fileName: "clip.mp4",
        mimeType: "video/mp4",
        fileSize: 1024,
      }).success,
      true
    );
    assert.equal(
      adminSignupSchema.safeParse({
        email: "admin@wandervault.space",
        password: "secret123",
        username: "Admin",
        familyName: "Nagpure Family",
      }).success,
      true
    );
    assert.equal(
      addFamilyMemberSchema.safeParse({
        username: "Sibling",
        email: "sibling@wandervault.space",
        password: "secret123",
      }).success,
      true
    );
  });

  it("infers media types and sanitizes Supabase storage object paths", () => {
    assert.equal(inferMediaTypeFromMime("image/jpeg"), "photo");
    assert.equal(inferMediaTypeFromMime("image/webp"), "photo");
    assert.equal(inferMediaTypeFromMime("video/mp4"), "video");
    assert.equal(inferMediaTypeFromMime("application/pdf"), null);

    const path = buildStorageObjectPath("user-123", "My Photo (1).JPG", "photo");
    assert.ok(path.startsWith("user-123/photos/"));
    assert.ok(path.endsWith("-my-photo-1-.jpg"));
  });
});
