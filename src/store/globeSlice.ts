import { createSlice, type PayloadAction } from "@reduxjs/toolkit";
import type { AuthUserSummary, LocationWithMediaDTO } from "@/types/geoorbit";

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
  selectedLocationId: string | null;
  groupByMode: GroupByMode;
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
  selectedLocationId: null,
  groupByMode: "geography",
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
      state.cameraState = {
        ...DEFAULT_ORBIT_CAMERA,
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
  },
});

export const {
  setLocations,
  selectLocation,
  backToOrbit,
  setGroupByMode,
  setCameraState,
  finishCameraTransition,
  setMediaTab,
  setMediaIndex,
  closeMediaModal,
  setAuthUser,
} = globeSlice.actions;

export default globeSlice.reducer;
