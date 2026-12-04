// Shared UI palette for every cc-free view-model and TS screen.
// Names describe the color (plum、ochre、bamboo、teal…), not
// the old semantic aliases that drifted (jade/coral renamed).
export const UI_COLORS = {
  ink: "#423224",
  inkDeep: "#2e231c",
  muted: "#72563d",
  dim: "#785b42",
  silver: "#6b513a",
  ochre: "#a45a23",   // old "coral" — rust-brown accent, not coral pink
  ochreDeep: "#9b5114",
  gold: "#97501e",
  deep: "#fff8e7",
  ivory: "#fff4d6",
  panel: "#faf0dbf2",
  line: "#b58b553b",
  violet: "#b9a6ed",
  plum: "#69507b",    // old "jade" — purple accent, not jade green
  bamboo: "#456e46",  // menus2 "jade" — true green
  teal: "#246658",    // MenuScreens2 "CJ" — deep teal
  red: "#c84b27",
  redDeep: "#983d24",
  crimson: "#b53b24",
};
// Old export names stay as aliases so existing imports keep working.
export const P = UI_COLORS;
export const C = UI_COLORS;
