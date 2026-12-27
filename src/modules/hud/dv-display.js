import { corgoLabels } from "../system/corgo/distances.js";
import SystemUtils from "../utils/cpr-systemUtils.js";

// Stock roll table names are identifiers in token flags and weapon data.
// A custom compendium can provide additional names which must pass through.
const DV_LABELS = new Map([
  ["DV Assault Rifle", "CPR.global.weaponType.assaultRifle"],
  ["DV Assault Rifle (Autofire)", "CPR.dialog.dv.rifleAuto"],
  ["DV Bows & Crossbows", "CPR.global.weaponType.bowsAndCrossbows"],
  ["DV Generic", "CPR.dialog.dv.generic"],
  ["DV Grenade Launcher", "CPR.global.weaponType.grenadeLauncher"],
  ["DV Long-Barrel Pistol", "CPR.dialog.dv.longPistol"],
  ["DV Pistol", "CPR.dialog.dv.pistol"],
  ["DV Rocket Launcher", "CPR.global.weaponType.rocketLauncher"],
  ["DV Shotgun (Slug)", "CPR.dialog.dv.slug"],
  ["DV SMG", "CPR.global.weaponType.smg"],
  ["DV SMG (Autofire)", "CPR.dialog.dv.smgAuto"],
  ["DV Sniper Rifle", "CPR.global.weaponType.sniperRifle"],
  ["DV Thrown Weapon", "CPR.global.weaponType.thrownWeapon"],
]);

export function dvTableLabel(name) {
  const key = DV_LABELS.get(name);
  if (!key)
    return game.i18n?.lang?.startsWith("ru") && Object.hasOwn(corgoLabels, name)
      ? corgoLabels[name]
      : name;
  const label = SystemUtils.Localize(key);
  return label && label !== key ? label : name;
}

export function previewBands(table) {
  const bands = [];
  for (const result of table?.results ?? []) {
    if (result.type !== "text" || result.range?.length !== 2) continue;
    const [start, end] = result.range;
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    const value = String(result.description || result.name || "").trim();
    bands.push({
      range: [start, end].join("–"),
      value: !value || value === "N/A" ? "—" : value,
    });
  }
  return bands;
}

export function bindDvPreview(dialog, tables) {
  const root = dialog.element;
  const select = root.querySelector('select[name="dvTable"]');
  const grid = root.querySelector(".cpr-dv-bands");
  if (!select || !grid || select.dataset.previewBound) return;
  select.dataset.previewBound = "true";
  const update = () => {
    const table = tables.find((entry) => entry.name === select.value);
    const doc = root.ownerDocument;
    grid.replaceChildren();
    for (const band of previewBands(table)) {
      const row = doc.createElement("div");
      const label = doc.createElement("dt");
      const rating = doc.createElement("dd");
      label.textContent = band.range;
      rating.textContent = band.value;
      row.classList.toggle("unavailable", band.value === "—");
      row.append(label, rating);
      grid.append(row);
    }
    grid.closest(".cpr-dv-range").hidden = !grid.childElementCount;
  };
  select.addEventListener("change", () => {
    update();
    dialog.setPosition({ height: "auto" });
  });
  update();
}
