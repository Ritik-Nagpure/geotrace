import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { canViewerAccessLocation } from "../src/lib/location-access";
import {
  getRandomShowcasePins,
  isShowcaseLocationId,
} from "../src/lib/showcase-pins";
import type { AuthUserSummary } from "../src/types/geoorbit";

const OWNER: AuthUserSummary = {
  id: "user-owner",
  email: "owner@example.com",
  username: "Owner",
  avatarUrl: null,
  role: "admin",
  familyId: "family-1",
};

const TAGGED_MEMBER: AuthUserSummary = {
  id: "user-tagged",
  email: "tagged@example.com",
  username: "Tagged",
  avatarUrl: null,
  role: "member",
  familyId: "family-1",
};

const UNTAGGED_MEMBER: AuthUserSummary = {
  id: "user-untagged",
  email: "untagged@example.com",
  username: "Untagged",
  avatarUrl: null,
  role: "member",
  familyId: "family-1",
};

const OTHER_FAMILY_USER: AuthUserSummary = {
  id: "user-other",
  email: "other@example.com",
  username: "Other",
  avatarUrl: null,
  role: "member",
  familyId: "family-2",
};

describe("location access control & showcase pins", () => {
  it("hides DB pins from unauthenticated viewers and serves random showcase pins", () => {
    assert.equal(
      canViewerAccessLocation({
        viewer: null,
        locationUserId: OWNER.id,
        visibility: "family",
        ownerFamilyId: "family-1",
      }),
      false
    );

    const showcase = getRandomShowcasePins(6);
    assert.equal(showcase.length, 6);
    const ids = new Set(showcase.map((p) => p.id));
    assert.equal(ids.size, 6);
    for (const pin of showcase) {
      assert.equal(isShowcaseLocationId(pin.id), true);
      assert.equal(pin.media.length, 0);
      assert.ok(pin.latitude >= -90 && pin.latitude <= 90);
      assert.ok(pin.longitude >= -180 && pin.longitude <= 180);
    }
  });

  it("lets creators see their own private and family pins", () => {
    assert.equal(
      canViewerAccessLocation({
        viewer: OWNER,
        locationUserId: OWNER.id,
        visibility: "private",
        ownerFamilyId: "family-1",
        taggedUserIds: [],
      }),
      true
    );
    assert.equal(
      canViewerAccessLocation({
        viewer: OWNER,
        locationUserId: OWNER.id,
        visibility: "family",
        ownerFamilyId: "family-1",
        taggedUserIds: [],
      }),
      true
    );
  });

  it("shows family pins only to same-family members who are tagged", () => {
    assert.equal(
      canViewerAccessLocation({
        viewer: TAGGED_MEMBER,
        locationUserId: OWNER.id,
        visibility: "family",
        ownerFamilyId: "family-1",
        taggedUserIds: [TAGGED_MEMBER.id],
      }),
      true
    );

    assert.equal(
      canViewerAccessLocation({
        viewer: UNTAGGED_MEMBER,
        locationUserId: OWNER.id,
        visibility: "family",
        ownerFamilyId: "family-1",
        taggedUserIds: [TAGGED_MEMBER.id],
      }),
      false
    );

    assert.equal(
      canViewerAccessLocation({
        viewer: OTHER_FAMILY_USER,
        locationUserId: OWNER.id,
        visibility: "family",
        ownerFamilyId: "family-1",
        taggedUserIds: [OTHER_FAMILY_USER.id],
      }),
      false
    );
  });

  it("keeps private pins hidden even if a family member ID was tagged", () => {
    assert.equal(
      canViewerAccessLocation({
        viewer: TAGGED_MEMBER,
        locationUserId: OWNER.id,
        visibility: "private",
        ownerFamilyId: "family-1",
        taggedUserIds: [TAGGED_MEMBER.id],
      }),
      false
    );
  });
});
