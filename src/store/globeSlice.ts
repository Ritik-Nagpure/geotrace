import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { PinVisibility } from "@/db/schema";
import type {
  AuthUserSummary,
  FamilyMemberDTO,
  LocationWithMediaDTO,
} from "@/types/geoorbit";

export type GroupByMode = "country" | "geography";

export interface CameraState {
  lat: number;
  lng: number;
  altitude: number;
  isZoomed: boolean;
  isTransitioning: boolean;
}

export interface MediaModalState {
  isOpen: boolean;
  activeTab: "photo" | "video";
  activeIndex: number;
}

export interface AuthState {
  user: AuthUserSummary | null;
  status: "idle" | "authenticated" | "unauthenticated";
}

export interface GlobeState {
  locations: LocationWithMediaDTO[];
  familyMembers: FamilyMemberDTO[];
  selectedLocationId: string | null;
  groupByMode: GroupByMode;
  autoRotate: boolean;
  cameraState: CameraState;
  mediaModal: MediaModalState;
  authState: AuthState;
}

export const DEFAULT_ORBIT_CAMERA: CameraState = {
  lat: 18,
  lng: -38,
  altitude: 1.42,
  isZoomed: false,
  isTransitioning: false,
};

const initialState: GlobeState = {
  locations: [],
  familyMembers: [],
  selectedLocationId: null,
  groupByMode: "geography",
  autoRotate: true,
  cameraState: DEFAULT_ORBIT_CAMERA,
  mediaModal: {
    isOpen: false,
    activeTab: "photo",
    activeIndex: 0,
  },
  authState: {
    user: null,
    status: "idle",
  },
};

export const globeSlice = createSlice({
  name: "globe",
  initialState,
  reducers: {
    setLocations(state, action: PayloadAction<LocationWithMediaDTO[]>) {
      state.locations = action.payload;
    },
    setFamilyMembers(state, action: PayloadAction<FamilyMemberDTO[]>) {
      state.familyMembers = action.payload;
    },
    selectLocation(
      state,
      action: PayloadAction<{
        locationId: string;
        lat: number;
        lng: number;
        preferredTab?: "photo" | "video";
      }>
    ) {
      const { locationId, lat, lng, preferredTab } = action.payload;
      const target = state.locations.find((loc) => loc.id === locationId);
      const defaultTab =
        preferredTab ??
        (target && target.photoCount === 0 && target.videoCount > 0
          ? "video"
          : "photo");

      state.selectedLocationId = locationId;
      state.cameraState = {
        lat,
        lng,
        altitude: 0.95,
        isZoomed: true,
        isTransitioning: true,
      };
      state.mediaModal = {
        isOpen: true,
        activeTab: defaultTab,
        activeIndex: 0,
      };
    },
    backToOrbit(state) {
      state.selectedLocationId = null;
      // Zoom out directly over the current country/coordinates instead of snapping to a fixed ocean
      state.cameraState = {
        lat: state.cameraState.lat,
        lng: state.cameraState.lng,
        altitude: DEFAULT_ORBIT_CAMERA.altitude,
        isZoomed: false,
        isTransitioning: true,
      };
      state.mediaModal = {
        isOpen: false,
        activeTab: "photo",
        activeIndex: 0,
      };
    },
    setGroupByMode(state, action: PayloadAction<GroupByMode>) {
      state.groupByMode = action.payload;
    },
    setAutoRotate(state, action: PayloadAction<boolean>) {
      state.autoRotate = action.payload;
    },
    setCameraState(state, action: PayloadAction<Partial<CameraState>>) {
      state.cameraState = {
        ...state.cameraState,
        ...action.payload,
      };
    },
    finishCameraTransition(state) {
      state.cameraState.isTransitioning = false;
    },
    setMediaTab(state, action: PayloadAction<"photo" | "video">) {
      state.mediaModal.activeTab = action.payload;
      state.mediaModal.activeIndex = 0;
    },
    setMediaIndex(state, action: PayloadAction<number>) {
      state.mediaModal.activeIndex = Math.max(0, action.payload);
    },
    closeMediaModal(state) {
      state.mediaModal.isOpen = false;
    },
    setAuthUser(state, action: PayloadAction<AuthUserSummary | null>) {
      state.authState.user = action.payload;
      state.authState.status = action.payload
        ? "authenticated"
        : "unauthenticated";
    },
    removeMediaFromLocation(
      state,
      action: PayloadAction<{ locationId: string; mediaId: string }>
    ) {
      const { locationId, mediaId } = action.payload;
      const loc = state.locations.find((l) => l.id === locationId);
      if (!loc) return;

      loc.media = loc.media.filter((m) => m.id !== mediaId);
      const photos = loc.media.filter((m) => m.type === "photo");
      const videos = loc.media.filter((m) => m.type === "video");
      loc.mediaCount = loc.media.length;
      loc.photoCount = photos.length;
      loc.videoCount = videos.length;
      loc.previewUrl =
        photos[0]?.thumbnailUrl ||
        photos[0]?.url ||
        videos[0]?.thumbnailUrl ||
        null;

      const activeLen =
        state.mediaModal.activeTab === "photo" ? photos.length : videos.length;
      state.mediaModal.activeIndex =
        activeLen > 0 ? Math.min(state.mediaModal.activeIndex, activeLen - 1) : 0;
    },
    removeLocation(state, action: PayloadAction<string>) {
      const locationId = action.payload;
      state.locations = state.locations.filter((l) => l.id !== locationId);
      if (state.selectedLocationId === locationId) {
        state.selectedLocationId = null;
        state.cameraState = {
          ...DEFAULT_ORBIT_CAMERA,
          isTransitioning: true,
        };
        state.mediaModal = {
          isOpen: false,
          activeTab: "photo",
          activeIndex: 0,
        };
      }
    },
    updateLocationVisibilityState(
      state,
      action: PayloadAction<{ locationId: string; visibility: PinVisibility }>
    ) {
      const loc = state.locations.find(
        (l) => l.id === action.payload.locationId
      );
      if (loc) {
        loc.visibility = action.payload.visibility;
      }
    },
    updateLocationPinState(
      state,
      action: PayloadAction<LocationWithMediaDTO>
    ) {
      const updated = action.payload;
      const idx = state.locations.findIndex((l) => l.id === updated.id);
      if (idx >= 0) {
        state.locations[idx] = updated;
      } else {
        state.locations.unshift(updated);
      }

      if (state.selectedLocationId === updated.id && state.cameraState.isZoomed) {
        state.cameraState = {
          ...state.cameraState,
          lat: updated.latitude,
          lng: updated.longitude,
          isTransitioning: true,
        };
      }
    },
  },
});

export const {
  setLocations,
  setFamilyMembers,
  selectLocation,
  backToOrbit,
  setGroupByMode,
  setAutoRotate,
  setCameraState,
  finishCameraTransition,
  setMediaTab,
  setMediaIndex,
  closeMediaModal,
  setAuthUser,
  removeMediaFromLocation,
  removeLocation,
  updateLocationVisibilityState,
  updateLocationPinState,
} = globeSlice.actions;

export default globeSlice.reducer;
