import { createSlice } from "@reduxjs/toolkit";

/** Which panel lies over the page. Only one can be open at a time. */
const uiSlice = createSlice({
  name: "ui",
  initialState: { panel: null, quickView: null, night: false },
  reducers: {
    panelOpened: (state, { payload }) => ({ ...state, panel: payload, quickView: null }),
    quickViewed: (state, { payload }) => ({ ...state, panel: null, quickView: payload }),
    panelsClosed: (state) => ({ ...state, panel: null, quickView: null }),
    /** It is evening in the room at the top of the home page, so whatever lies on it has to be light. */
    nightFell: (state, { payload }) => ({ ...state, night: payload }),
  },
});

export const { panelOpened, quickViewed, panelsClosed, nightFell } = uiSlice.actions;
export default uiSlice.reducer;
