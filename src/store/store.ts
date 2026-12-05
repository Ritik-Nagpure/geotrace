import { configureStore } from "@reduxjs/toolkit";
import globeReducer from "./globeSlice";

export function makeStore() {
  return configureStore({
    reducer: {
      globe: globeReducer,
    },
  });
}

export type AppStore = ReturnType<typeof makeStore>;
export type RootState = ReturnType<AppStore["getState"]>;
export type AppDispatch = AppStore["dispatch"];
