/** Shared built-in schemes for the theme menu and Foundry sync. */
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
