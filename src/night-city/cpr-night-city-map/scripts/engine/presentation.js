import {
  DEFAULT_DISTRICT_PALETTE,
  DISTRICT_PALETTE_ORDER,
  normalizeDistrictPalette,
} from "../state/district-palettes.js";
export const MODES = ["classic", "agent", "night"];
const palettes = [
  null,
  ["#52c9ee", "#459db9", "#998cb9", "#579da9", "#597695", "#548390", "#b95d55", "#7fc7d6", "#434f63"],
  ["#6cbaff", "#5dc9e7", "#f24ba7", "#f19e60", "#eda24f", "#6596e3", "#ed5b33", "#8eb7f9", "#4f506a"],
];

export function modePalette(mode, palette) {
  const custom = normalizeDistrictPalette(palette);
  const pal = palettes[MODES.indexOf(mode)];
  return Object.fromEntries(
    DISTRICT_PALETTE_ORDER.map(({ id }, i) => [
      id,
      pal && custom[id] === DEFAULT_DISTRICT_PALETTE[id] ? pal[i] : custom[id],
    ]),
  );
}
export function applyPresentation(engine) {
  // Colors are uniforms. Keep the packed instances and their bounding spheres.
  const n = Math.max(0, MODES.indexOf(engine.mode));
  const palette = modePalette(engine.mode, engine.districtPalette);
  engine.scene.background.set([0x0f1a24, 0x081422, 0x0b0c22][n]);
  if (engine._halos) {
    engine._halos.visible = n === 2 && !engine.economy;
    engine._halos.scale.y = 1;
  }
  const seen = new Set();
  for (const part of [engine._skyline, engine._landmarks, engine._terrain, engine._roads, engine._streets]) {
    if (!part) continue;
    part.applyDistrictPalette(palette);
    if (part === engine._roads) part.group.visible = n !== 0 && engine._diorama;
    part.group.traverse(({ material: m }) => {
      if (!m || seen.has(m)) return;
      seen.add(m);
      if (m.uniforms?.uPresentation) m.uniforms.uPresentation.value = n;
      if (m.uniforms?.uLightPlan && engine._surfaces) {
        m.uniforms.uLightPlan.value = engine._surfaces.plan;
        m.uniforms.uRelief.value = engine._surfaces.relief;
      }
      if (m.uniforms?.uSunDepth) {
        m.uniforms.uSunDepth.value = engine._sun?.depthTexture ?? null;
        m.uniforms.uHeightScale.value = engine._sun && n && !engine.economy ? 1 : 0;
      }
      if (m.userData?.road) m.color.set([0xfcee0a, 0xfe6551, 0xff983d][n]);
      if (m.userData?.solar && n) m.color.multiplyScalar(0.23);
    });
  }
  engine.wake();
}
