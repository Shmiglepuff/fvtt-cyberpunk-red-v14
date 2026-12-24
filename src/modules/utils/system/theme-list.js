/** Shared built-in schemes for registration, the sheet and Foundry sync. */
export const SIGNATURE_THEMES = {
  silverhand: "guitar",
  blackwall: "tower-broadcast",
  afterlife: "martini-glass",
  aldecaldos: "road",
  valentinos: "crown",
  trauma: "heart-pulse",
};

export const NIGHT_CITY_SCHEMES = [
  "nightcity",
  ...Object.keys(SIGNATURE_THEMES),
  "arasaka",
  "militech",
  "kiroshi",
  "street",
];

export const SHEET_THEMES = [
  "nightcity",
  "dark",
  "light",
  ...NIGHT_CITY_SCHEMES.slice(1),
];
