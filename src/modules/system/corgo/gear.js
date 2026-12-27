import { items } from "./items.js";
import { companion, enabled, moduleId } from "./rules.js";

const byId = new Map(Object.entries(items).map(([name, v]) => [v.id, name]));
const aliases = new Map();
for (const [key, entry] of Object.entries(items)) {
  for (const name of [key, entry.ru].filter(Boolean)) {
    const slug = name.toLowerCase();
    aliases.set(
      slug,
      aliases.has(slug) && aliases.get(slug) !== key ? null : key,
    );
  }
}
export function original(item) {
  const ref =
    item?._stats?.compendiumSource ??
    item?.flags?.core?.sourceId ??
    item?.uuid ??
    "";
  const name =
    item?.flags?.[moduleId]?.original ??
    item?.flags?.babele?.originalName ??
    item?.name ??
    "";
  if (
    ref.startsWith("Compendium." + moduleId + ".") ||
    ref.startsWith("Compendium.cyberpunk-red-core.corgo_items.")
  )
    return byId.get(ref.split(".").at(-1)) ?? name;
  return aliases.get(String(name).trim().toLowerCase()) ?? name;
}
export function info(item) {
  const name = original(item);
  return Object.hasOwn(items, name) ? items[name] : {};
}
export function iconic(item) {
  return Boolean(
    info(item).iconic ||
    item?.flags?.["cyberpunk-red-core"]?.iconic === true ||
    /(?:^|\.)iconic-(weapons|gear|cyberware)\./.test(
      item?._stats?.compendiumSource ?? item?.uuid ?? "",
    ) ||
    /^(?:культов(?:ый|ая|ое|ые)|iconic)(?:\s|:)/iu.test(item?.name ?? ""),
  );
}
const table = {
  pistol: [6, 18, 38, 76],
  smg: [10, 20, 40, 80],
  crossbow: [5, 11, 19, 39],
  shotgun: [4, 12, 24, 48],
  assaultRifle: [10, 25, 50, 100],
  machineGun: [20, 40, 80, 160],
  sniperRifle: [4, 8, 16, 32],
  grenadeLauncher: [2, 4, 8, 16],
  rocketLauncher: [1, 2, 4, 8],
};
export function family(item) {
  const type = item.system.weaponType;
  if (
    info(item).mg ||
    /(?:^|\s)(?:machine gun|пулем[её]т)/iu.test(original(item))
  )
    return "machineGun";
  if (info(item).crossbow || /crossbow|арбалет/iu.test(original(item)))
    return "crossbow";
  if (/pistol/i.test(type)) return "pistol";
  if (/smg/i.test(type)) return "smg";
  return type;
}
export function magazine(item) {
  const n = original(item);
  return [
    /^extended mag|увеличенн\p{L}* магазин|расширенн\p{L}* магазин/iu,
    /^drum mag|барабан/iu,
    /^belt box|короб для ленты/iu,
    /^backpack mag|ранцев\p{L}* магазин/iu,
  ].findIndex((x) => x.test(n));
}
export function bookMagazine(host, upgrade) {
  const column = magazine(upgrade);
  if (column < 0) return null;
  const value = table[family(host)]?.[column];
  return value ? { type: "modifier", value } : null;
}
export function powerSize(item) {
  const size = item.system.size ?? 0;
  if (
    item.type === "itemUpgrade" &&
    /^(?:power rebuild|силовая переделка|силовая модификация)(?:$|[ (])/iu.test(
      original(item),
    ) &&
    enabled("power")
  )
    return 1;
  return size;
}
export function effectiveUsed(host) {
  const used = host.system.installedItems.usedSlots ?? 0;
  if (host.type !== "weapon" || !enabled("power")) return used;
  return Math.max(
    0,
    used +
      host
        .getInstalledItems("itemUpgrade")
        .reduce((n, i) => n + powerSize(i) - (i.system.size ?? 0), 0),
  );
}
function isSecondary(item) {
  return (
    item.type === "itemUpgrade" &&
    (item.system.modifiers?.secondaryWeapon?.configured ||
      /^(?:bayonet|underbarrel|штык|подствол)/iu.test(original(item)))
  );
}
export function tuningPart(item) {
  if (item.type !== "weapon" || !item.system.isRanged) return null;
  return item
    .getInstalledItems?.("itemUpgrade")
    .find(
      (part) =>
        original(part) === "Weapon Tuning" || part.name === "Настройка оружия",
    );
}
export function tune(item) {
  if (!enabled("tuning") || companion()) return {};
  const code = tuningPart(item)?.flags?.["cyberpunk-red-core"]?.corgoTune;
  if (!code || !/^[AB]{4}$/.test(code)) return {};
  return tuneEffects(code);
}
export function tuneEffects(code) {
  return {
    attack: (code[0] === "B" ? -1 : 0) + (code[1] === "B" ? 1 : 0),
    bonus: (code[0] === "A" ? -3 : 0) + (code[2] === "A" ? 3 : 0),
    slots: code[1] === "A" ? 1 : 0,
    ablate: code[2] === "B" ? 1 : 0,
    heavy: code[3] === "B",
    slow: code[3] === "A",
  };
}
export function weightPenalty(actor, stat) {
  if (
    !["ref", "dex", "move"].includes(stat) ||
    !enabled("tuning") ||
    companion()
  )
    return 0;
  return actor.itemTypes?.weapon?.some(
    (i) => i.system.equipped === "equipped" && tune(i).heavy,
  )
    ? -1
    : 0;
}
export function reloadExtra(gun) {
  let extra = Number(Boolean(tune(gun).slow));
  if (enabled("capacity")) {
    for (const p of gun.getInstalledItems("itemUpgrade"))
      extra += Math.max(0, magazine(p) - 1);
  }
  return extra;
}
export function packPenalty(actor, stat) {
  if (
    !["dex", "move"].includes(stat) ||
    actor.system.stats?.body?.value >= 13 ||
    !enabled("pack") ||
    companion()
  )
    return 0;
  return actor.itemTypes?.weapon?.some(
    (i) =>
      i.system.equipped === "equipped" &&
      i.getInstalledItems("itemUpgrade").some((p) => magazine(p) === 3),
  )
    ? -1
    : 0;
}
export function conflicts(host, installed, incoming, opts) {
  const parts = [...installed];
  const s = host.system;
  const h = info(host);
  for (const item of incoming) {
    if (!item || parts.some((i) => i.id && i.id === item.id)) continue;
    const r = info(item),
      name = original(item);
    const same = (kind) => parts.filter((i) => info(i).kind === kind);
    const has = (n) => parts.some((i) => original(i) === n);
    if (item.type === "cyberware" && opts.chrome && r.single && has(name))
      return "duplicate";
    if (item.type !== "itemUpgrade") {
      parts.push(item);
      continue;
    }
    if (opts.underbarrel) {
      if (
        isSecondary(item) &&
        host.type === "weapon" &&
        (!s.isRanged || family(host) === "bow")
      )
        return "wrong";
      if (
        isSecondary(host) &&
        (item.system.modifiers?.slots?.value > 0 ||
          parseFloat(item.system.modifiers?.damage?.value) > 0 ||
          name === "Upsized Power")
      )
        return "wrong";
    }
    if (host.type === "weapon") {
      if (opts.tuning && name === "Weapon Tuning" && (!s.isRanged || has(name)))
        return "wrong";
      const mag = magazine(item) >= 0;
      if (
        opts.locked &&
        h.lockedMag &&
        (mag || item.system.modifiers?.magazine?.value > 0)
      )
        return "locked";
      if (opts.capacity && mag) {
        if (original(host) === "Budget Arms Carnage" && magazine(item) !== 0)
          return "wrong";
        if (!bookMagazine(host, item)) return "wrong";
        if (parts.some((i) => magazine(i) >= 0)) return "one";
      }
      if (opts.weaponMods && r.kind === "mod") {
        if (s.isInstalled || s.isInstalledInActor) return "detach";
        if (has(name)) return "duplicate";
        if (
          same("mod").length + Number(Boolean(h.fixedMod)) >=
          (has("Mod Nexus") ? 2 : 1)
        )
          return "one";
      }
    }
    if (
      (r.kind === "armor" || r.kind === "plate") &&
      (r.shield ? opts.shields : opts.armor)
    ) {
      const isShield = Boolean(s.isShield);
      if (
        isShield !== r.shield ||
        (!r.shield &&
          (host.type === "cyberware" ||
            s.isInstalledInActor ||
            original(host) === "Nano-Plating (Armor)"))
      )
        return "wrong";
      const sp = Math.max(s.headLocation?.sp ?? 0, s.bodyLocation?.sp ?? 0);
      if (
        (r.body && !(s.isBodyLocation ?? s.bodyLocation?.sp)) ||
        sp > r.max ||
        sp < r.min
      )
        return "wrong";
      if (
        name === "Ultralight Rebuild" &&
        /metal.?gear|металгир/iu.test(original(host))
      )
        return "wrong";
      if (r.kind === "armor" && same("armor").length) return "one";
    }
    if (opts.vehicle && r.kind === "car" && same("car").length) return "one";
    if (opts.vehicle && r.kind === "vehiclePart" && has(name))
      return "duplicate";
    if (opts.chrome && r.kind === "os" && same("os").length) return "one";
    parts.push(item);
  }
  return "";
}
export function fireProfile(item) {
  return enabled("fire") && !companion() ? info(item) : {};
}
export function shotDamage(formula, profile) {
  if (!profile.dl && !profile.rr) return formula;
  return String(formula).replace(/^(\d+)d6(?=\s*(?:$|[+-]))/i, (base, n) => {
    const drop = Math.min(n - 1, profile.dl ?? 0);
    return base + (profile.rr ? "rr1" : "") + (drop > 0 ? "dl" + drop : "");
  });
}
export function fireCost(profile, mode) {
  if (mode === "auto") return profile.af ?? 10;
  if (mode === "suppress") return profile.suppress ?? 10;
  if (mode === "aim" && profile.aimCost) return profile.aimCost;
  return profile.shot ?? 1;
}
