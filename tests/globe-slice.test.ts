import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { makeStore } from "../src/store/store";
import {
  backToOrbit,
  DEFAULT_ORBIT_CAMERA,
  finishCameraTransition,
  removeLocation,
  removeMediaFromLocation,
  selectLocation,
  setAuthUser,
  setFamilyMembers,
  setGroupByMode,
  setLocations,
  setMediaIndex,
  setMediaTab,
  updateLocationPinState,
  updateLocationVisibilityState,
} from "../src/store/globeSlice";
import type { LocationWithMediaDTO } from "../src/types/geoorbit";

const SAMPLE_LOCATIONS: LocationWithMediaDTO[] = [
  {
    id: "11111111-1111-4111-8111-111111111111",
    userId: "user-1",
    name: "Mount Fitz Roy",
    country: "Argentina",
    geographyType: "mountain",
    visibility: "family",
    latitude: -49.2712,
    longitude: -73.0432,
    createdAt: "2026-01-01T00:00:00.000Z",
    mediaCount: 2,
    photoCount: 2,
    videoCount: 0,
    previewUrl: "https://example.com/fitz.jpg",
    media: [
      {
        id: "m-1",
        userId: "user-1",
        locationId: "11111111-1111-4111-8111-111111111111",
        type: "photo",
        url: "https://example.com/fitz.jpg",
        thumbnailUrl: null,
        caption: "Dawn",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
      {
        id: "m-2",
        userId: "user-1",
        locationId: "11111111-1111-4111-8111-111111111111",
        type: "photo",
        url: "https://example.com/fitz-2.jpg",
        thumbnailUrl: null,
        caption: "Dusk",
        createdAt: "2026-01-01T01:00:00.000Z",
      },
    ],
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    userId: "user-1",
    name: "Waitomo Glowworm Caves",
    country: "New Zealand",
    geographyType: "cave",
    visibility: "private",
    latitude: -38.2608,
    longitude: 175.1035,
    createdAt: "2026-01-02T00:00:00.000Z",
    mediaCount: 1,
    photoCount: 0,
    videoCount: 1,
    previewUrl: null,
    media: [],
  },
];

describe("globeSlice Redux state", () => {
  it("initializes with orbit defaults and geography grouping", () => {
    const store = makeStore();
    const state = store.getState().globe;
    assert.equal(state.groupByMode, "geography");
    assert.equal(state.selectedLocationId, null);
    assert.equal(state.cameraState.isZoomed, false);
    assert.equal(state.authState.status, "idle");
  });

  it("selects a location, zooms camera, and chooses video tab when location has only videos", () => {
    const store = makeStore();
    store.dispatch(setLocations(SAMPLE_LOCATIONS));

    store.dispatch(
      selectLocation({
        locationId: SAMPLE_LOCATIONS[1].id,
        lat: SAMPLE_LOCATIONS[1].latitude,
        lng: SAMPLE_LOCATIONS[1].longitude,
      })
    );

    const state = store.getState().globe;
    assert.equal(state.selectedLocationId, SAMPLE_LOCATIONS[1].id);
    assert.equal(state.cameraState.isZoomed, true);
    assert.equal(state.cameraState.isTransitioning, true);
    assert.equal(state.mediaModal.isOpen, true);
    assert.equal(state.mediaModal.activeTab, "video");

    store.dispatch(finishCameraTransition());
    assert.equal(store.getState().globe.cameraState.isTransitioning, false);
    assert.equal(store.getState().globe.cameraState.isZoomed, true);
  });

  it("resets back to orbit and closes media modal", () => {
    const store = makeStore();
    store.dispatch(setLocations(SAMPLE_LOCATIONS));
    store.dispatch(
      selectLocation({
        locationId: SAMPLE_LOCATIONS[0].id,
        lat: SAMPLE_LOCATIONS[0].latitude,
        lng: SAMPLE_LOCATIONS[0].longitude,
      })
    );

    store.dispatch(backToOrbit());
    const state = store.getState().globe;
    assert.equal(state.selectedLocationId, null);
    assert.equal(state.cameraState.isZoomed, false);
    assert.equal(state.cameraState.lat, SAMPLE_LOCATIONS[0].latitude);
    assert.equal(state.cameraState.lng, SAMPLE_LOCATIONS[0].longitude);
    assert.equal(state.cameraState.altitude, DEFAULT_ORBIT_CAMERA.altitude);
    assert.equal(state.mediaModal.isOpen, false);
  });

  it("switches group mode, updates media tab/index, and tracks auth status", () => {
    const store = makeStore();
    store.dispatch(setGroupByMode("country"));
    assert.equal(store.getState().globe.groupByMode, "country");

    store.dispatch(setMediaIndex(3));
    assert.equal(store.getState().globe.mediaModal.activeIndex, 3);
    store.dispatch(setMediaTab("video"));
    assert.equal(store.getState().globe.mediaModal.activeTab, "video");
    assert.equal(store.getState().globe.mediaModal.activeIndex, 0);
    store.dispatch(setMediaIndex(-5));
    assert.equal(store.getState().globe.mediaModal.activeIndex, 0);

    store.dispatch(
      setAuthUser({
        id: "user-1",
        email: "explorer@wandervault.space",
        username: "Explorer",
        avatarUrl: null,
      })
    );
    assert.equal(store.getState().globe.authState.status, "authenticated");

    store.dispatch(setAuthUser(null));
    assert.equal(store.getState().globe.authState.status, "unauthenticated");
  });

  it("removes media items, updates visibility, and deletes entire pins", () => {
    const store = makeStore();
    store.dispatch(setLocations(SAMPLE_LOCATIONS));
    store.dispatch(
      selectLocation({
        locationId: SAMPLE_LOCATIONS[0].id,
        lat: SAMPLE_LOCATIONS[0].latitude,
        lng: SAMPLE_LOCATIONS[0].longitude,
      })
    );

    store.dispatch(
      updateLocationVisibilityState({
        locationId: SAMPLE_LOCATIONS[0].id,
        visibility: "private",
      })
    );
    assert.equal(store.getState().globe.locations[0].visibility, "private");

    store.dispatch(
      removeMediaFromLocation({
        locationId: SAMPLE_LOCATIONS[0].id,
        mediaId: "m-1",
      })
    );
    assert.equal(store.getState().globe.locations[0].mediaCount, 1);
    assert.equal(store.getState().globe.locations[0].photoCount, 1);

    store.dispatch(removeLocation(SAMPLE_LOCATIONS[0].id));
    assert.equal(store.getState().globe.locations.length, 1);
    assert.equal(store.getState().globe.selectedLocationId, null);
    assert.equal(store.getState().globe.cameraState.isZoomed, false);
  });

  it("updates edited pin coordinates, family tags, and moves camera when zoomed", () => {
    const store = makeStore();
    store.dispatch(setLocations(SAMPLE_LOCATIONS));
    store.dispatch(
      setFamilyMembers([
        {
          id: "member-1",
          email: "member@example.com",
          username: "Member",
          avatarUrl: null,
          role: "member",
          createdAt: "2026-01-01T00:00:00.000Z",
        },
      ])
    );
    store.dispatch(
      selectLocation({
        locationId: SAMPLE_LOCATIONS[0].id,
        lat: SAMPLE_LOCATIONS[0].latitude,
        lng: SAMPLE_LOCATIONS[0].longitude,
      })
    );

    store.dispatch(
      updateLocationPinState({
        ...SAMPLE_LOCATIONS[0],
        name: "Berlin",
        country: "Germany",
        geographyType: "urban",
        latitude: 52.52,
        longitude: 13.405,
        taggedMembers: [
          {
            id: "member-1",
            email: "member@example.com",
            username: "Member",
            avatarUrl: null,
          },
        ],
      })
    );

    const state = store.getState().globe;
    assert.equal(state.familyMembers.length, 1);
    assert.equal(state.locations[0].name, "Berlin");
    assert.equal(state.locations[0].country, "Germany");
    assert.equal(state.locations[0].taggedMembers?.[0]?.id, "member-1");
    assert.equal(state.cameraState.lat, 52.52);
    assert.equal(state.cameraState.lng, 13.405);
    assert.equal(state.cameraState.isTransitioning, true);
  });
});
