import { boutiqueAt, brandName } from "../data/boutiques.js";
import { NIGHT_CITY_LOCATIONS, ORIGINAL_LOCATIONS } from "../data/locations.js";
import { clampPixel } from "../engine/coords.js";
const index = new Map(NIGHT_CITY_LOCATIONS.map((p) => [p.id, p]));
const archive = new Set(["nc-atlantis", "nc-forlorn-hope"]);
export function layerOf(pin) {
  if (pin.authorId !== "system" || !index.has(pin.id)) return "crew";
  if (archive.has(pin.id)) return "archive";
  return pin.id.startsWith("nc-gig-") ? "story" : "city";
}

export function visibleRecord(pin, lang) {
  const old = ORIGINAL_LOCATIONS.get(pin.id),
    loc = index.get(pin.id);
  if (!old || pin.authorId !== "system") return pin;
  const result = { ...pin };
  // Keep the 4.3 starter attached to the revised tower footprint.
  const sapphire43 = pin.id === "nc-black-sapphire" && pin.x === 1364 && pin.y === 1302;
  const arasaka44 = pin.id === "nc-arasaka-tower" && pin.x === 1344 && pin.y === 776;
  const stock =
    arasaka44 || sapphire43 || (pin.x === old.x && pin.y === old.y) || (pin.x === loc.x && pin.y === loc.y);
  if (stock) Object.assign(result, { x: loc.x, y: loc.y });
  for (const key of ["name", "district", "notes"]) {
    if (!stock && key === "district") continue;
    if (Object.values(old[key]).includes(pin[key]) || Object.values(loc[key]).includes(pin[key]))
      result[key] = loc[key][lang];
  }
  return result;
}
const fold = (t) =>
  t
    .toLowerCase()
    .replaceAll("ё", "е")
    .replace(/[\s\-‐–—]+/g, " ")
    .trim();
export function matchesPlace(pin, query) {
  if (!query.trim()) return true;
  const shop = boutiqueAt(pin);
  if (/^(одежда|clothing)$/i.test(query.trim())) return Boolean(shop);
  const loc = pin.authorId === "system" && index.get(pin.id);
  const words = [pin.name, pin.district, pin.notes];
  if (shop) words.push("Бутик магазин одежды гардероб boutique wardrobe clothing shop",
    shop[0], brandName(shop, "ru"), shop[2], shop[3]);
  if (loc) words.push(...Object.values(loc.name), ...Object.values(loc.district));
  if (/dogtown|дог-таун/i.test(pin.district)) words.push("Пёсий город Dogtown Догтаун Дог-Таун");
  return fold(words.join(" ")).includes(fold(query));
}

export const TOOLS = ["route", "entry", "watch", "exit", "enemy", "territory"];
export function cleanPlan(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((p) => p && TOOLS.includes(p.kind) && Number.isFinite(p.x) && Number.isFinite(p.y))
    .slice(0, 100)
    .map((p) => ({
      ...clampPixel(p.x, p.y),
      kind: p.kind,
      ...(Number.isFinite(p.elevation) ? { elevation: Math.max(0, Math.min(32, p.elevation)) } : {}),
      start: !!p.start,
      label: String(p.label ?? "")
        .trim()
        .slice(0, 40),
    }));
}
export function planGroups(plan) {
  const groups = [];
  for (const point of cleanPlan(plan)) {
    const last = groups.at(-1);
    if (point.start || !last || last[0].kind !== point.kind || !["route", "territory"].includes(point.kind))
      groups.push([point]);
    else last.push(point);
  }
  return groups;
}
