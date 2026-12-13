/**
 * Data-driven configuration for Q-Workshop's Cyberpunk RED Dice So Nice presets.
 * See CREDITS.md for attribution.
 */

export const DSN_SYSTEMS = [
  {
    id: "CRPQWL",
    nameKey: "CPR.module.dsn.themeBrandedLogo",
    mode: "preferred",
    useLogoOnMax: true,
  },
  {
    id: "CRPQWN",
    nameKey: "CPR.module.dsn.themeNumbersOnly",
    mode: "default",
    useLogoOnMax: false,
  },
];

// Namespaced colorset IDs prevent overwriting Dice So Nice built-in "red" / "yellow".
export const DSN_COLORSETS = [
  {
    name: "cpr-user",
    descriptionKey: "CPR.module.dsn.colorsetDefault",
    mode: "preferred",
    useUserColor: true,
  },
  {
    name: "cpr-red",
    descriptionKey: "CPR.module.dsn.colorsetRed",
    mode: "default",
    background: "#E64539",
  },
  {
    name: "cpr-yellow",
    descriptionKey: "CPR.module.dsn.colorsetYellow",
    mode: "default",
    background: "#FFF300",
  },
];

export const DSN_SHARED_STYLE = {
  edge: "#000000",
  outline: "#000000",
  foreground: "#000000",
  material: "metal",
  font: "Bruno Ace",
};

/**
 * Compact die-face specifications. Each entry defines either explicit face/bump
 * filenames or a numeric sequence (`faces`) plus whether the max face swaps to
 * `logo` in the branded-logo system (`CRPQWL`).
 */
export const DSN_DIE_SPECS = [
  {
    type: "df",
    explicitFaces: ["dfm", "df", "dfp"],
    explicitBumps: ["dfmb", "dfb", "dfpb"],
  },
  { type: "d2", faces: [1, 2], hasLogoFace: false },
  {
    type: "dc",
    explicitFaces: ["dc-tails", "dc-heads"],
    explicitBumps: ["dc-tails-b", "dc-heads-b"],
  },
  { type: "d4", faces: [1, 2, 3, 4], hasLogoFace: false },
  { type: "d6", faces: [1, 2, 3, 4, 5, 6], hasLogoFace: true },
  { type: "d8", faces: [1, 2, 3, 4, 5, 6, 7, 8], hasLogoFace: true },
  { type: "d10", faces: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], hasLogoFace: true },
  {
    type: "d12",
    faces: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
    hasLogoFace: true,
  },
  {
    type: "d100",
    faces: [10, 20, 30, 40, 50, 60, 70, 80, 90, 100],
    hasLogoFace: true,
  },
  {
    type: "d20",
    faces: Array.from({ length: 20 }, (_, i) => i + 1),
    hasLogoFace: true,
  },
];
