import { MODULE_ID, ASSET_VERSION } from "../data/constants.js";
import { safeMediaUrl, escapeHtml as e } from "../state/utils.js";
import { siteImage } from "../state/nightnet.js";
export const glyphs = {
  tower:
    '<g fill="currentColor"><path d="M22 30 9 9 0 30H8L11 22 16 30ZM24 30 12 9 17 2 35 30Z M38 30 21 2H29L46 30Z"/></g>',
  lens: '<g stroke="currentColor" stroke-width="2.8"><path d="M2 16Q22 -7 44 16Q22 39 2 16Z"/><circle cx="23" cy="16" r="9"/><circle cx="23" cy="16" r="2.9" fill="currentColor"/></g>',
  club: '<path d="M6 4H40L23 21V29M14 29H32M12 9H34 M26 10L32 1" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round"/>',
  field: '<path d="M3 3 23 10 43 3V10L23 17 3 10Z M3 13 23 20 43 13V20L23 27 3 20Z" fill="currentColor"/>',
  bazaar:
    '<g stroke="currentColor" stroke-width="2.4"><circle cx="23" cy="16" r="14"/><path d="M14 8V23L31 8V23L23 16 31 16 M12 10H34"/></g>',
  rescue:
    '<path fill="currentColor" d="M18 1H28V11H39V21H28V31H18V21H7V11H18Z"/><path d="M0 16H16L20 11 24 22 28 16H46" stroke="#1b1624" stroke-width="2.5"/>',
};
export const nightLogo =
  '<svg aria-hidden="true" viewBox="0 0 35 23" width="30" height="20"><path fill="currentColor" d="M1 22 11 1H20L15 10 26 1H34L24 22H15L20 12 9 22Z"/></svg>';
export const skinOf = (s) => (Object.hasOwn(glyphs, s?.theme) ? s.theme : "tower");
export function insignia(s) {
  const src = siteImage(s.logo);
  if (src) return `<img alt="" class="nn-mark" width="34" height="24" src="${e(src)}">`;
  return `<svg class="nn-mark" aria-hidden="true" viewBox="0 0 46 32" width="34" height="24" fill="none">${glyphs[skinOf(s)]}</svg>`;
}
export const art = (theme, cover = "") => {
  const name = theme === "radar" || Object.hasOwn(glyphs, theme) ? theme : "sky";
  const path = safeMediaUrl(cover) || `systems/cyberpunk-red-core/night-city/${MODULE_ID}/assets/nightnet/${name}.svg?v=${ASSET_VERSION}`;
  return `<img alt="" class="nn-cover" src="${e(path)}">`;
};
