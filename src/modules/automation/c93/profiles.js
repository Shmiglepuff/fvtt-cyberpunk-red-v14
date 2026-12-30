// Indices are stable references into the existing CORGO pack manifest.
import { cards } from "../data.js";
import {
  sys,
  applies,
  installed,
  linkedArmor,
  card,
  skill,
  stat,
  orig,
  state,
  now,
  round,
  skillName,
} from "../rules.js";
export const ids = [
  1, 6, 7, 9, 13, 14, 15, 18, 19, 25, 26, 28, 29, 30, 31, 33, 36, 37, 38, 39,
  40, 41, 42, 43, 44, 46, 47, 48, 53, 55, 59, 60, 62, 63, 64, 66, 67, 68, 69,
  70, 71, 74, 76, 77, 78, 79, 80, 81, 82, 83, 85, 86, 87, 88, 89, 91, 92, 93,
  94, 95, 96, 98, 100, 101, 102, 103, 104, 106, 109, 111, 112, 113, 114, 117,
  118, 119, 120, 121, 122, 123, 124, 125, 126, 127, 128, 129, 130, 131, 132,
  133, 134, 135, 136,
];
export const profile = (i) => (ids.includes(card(i)) ? card(i) : undefined);
export const slot = (i) => i?.flags?.[sys]?.sixGear ?? {};
export const prefix = "flags." + sys + ".sixGear.";
export const meta = (a) => state(a).loadout ?? {};
export const enabled = (i) => applies(card(i));
export const epoch = () =>
  gameTime().combat?.started ? gameTime().combat.id : null;
const gameTime = () => globalThis.game ?? {};
export const turn = () =>
  round()
    ? round() +
      "/" +
      (gameTime().combat.combatant?.id ?? gameTime().combat.turn)
    : "outside";
export const owned = (a) => Array.from(a?.items ?? []);
export const links = (a, i) =>
  owned(a).filter((o) => o.system?.installedItems?.list?.includes(i?.id));
export const children = (a, i) =>
  new Set(i?.system?.installedItems?.list ?? []);
export const assigned = (a, n, i) =>
  items(a, n).find(
    (v) => v.id === i?.id || slot(v).host === i?.id || children(a, i).has(v.id),
  );
export function online(a, i) {
  if (
    !i ||
    (card(i) !== undefined && !enabled(i)) ||
    i.system?.disabled ||
    i.flags?.["cpr-night-city-2077"]?.broken
  )
    return false;
  return installed(a, i);
}
export const items = (a, n) =>
  owned(a).filter((i) => card(i) === n && online(a, i));
export const has = (a, n) => items(a, n).length > 0;
export const live = (a, re) =>
  owned(a).filter((i) => re.test(orig(i)) && installed(a, i));
export const compatible = (i, n) => i?.system?.weaponSkill === n;
export const arm = (a, i, n) => {
  const eq = items(a, n);
  if (!eq.length) return false;
  return eq.some((v) =>
    slot(v).host
      ? slot(v).host === i?.id
      : links(a, v).some((p) => children(a, p).has(i?.id)),
  );
};
export const modes = (a) => meta(a).modes ?? [];
export const mode = (a, k) => modes(a).includes(k);
export const byName = (a, n) => skill(a, n)?.system?.level ?? 0;
export const tier = (a, re) =>
  Math.max(
    0,
    ...(a.itemTypes?.role ?? [])
      .filter((i) => re.test(orig(i)))
      .map((i) => Number(i.system.rank)),
  );
export const isFbc = (a) => !!a.flags?.[sys]?.krShell?.now;
export const isMantis = (i) =>
  card(i) === 116 || /mantis|богомол/i.test(orig(i));
export const isArm = (i) =>
  card(i) === 107 || /gorilla arm|горилл/i.test(orig(i));
export const isWire = (i) => /monowire|монострун|монопровод/i.test(orig(i));
export const isMelee = (i) =>
  !i?.system?.isRanged &&
  ["weapon", "cyberware", "itemUpgrade"].includes(i?.type);
export const brawl = (i) =>
  /brawling|martial arts|рукопашн|боевое искусств/i.test(
    i?.system?.weaponSkill ?? skillName(i),
  );
export const ranged = (i) => !!i?.system?.isRanged;
export const hasJump = (a) =>
  live(a, /jump booster|reinforced tendons|усиленн.*сухожил|прыжков/i).length >=
  2;
export const cover = (a, i) => has(a, 123) && brawl(i);
export const reserved = (i) => slot(i).loadedInto;
export function readyPair(a, n) {
  if (n !== 119) return items(a, n).length >= 2;
  return (
    owned(a).filter((i) => isMantis(i) && online(a, i) && assigned(a, n, i))
      .length >= 2
  );
}
export function suppressed(i) {
  const n = card(i),
    a = i?.parent;
  if (a?.items && [93, 131].includes(n) && items(a, n).some((j) => j.id < i.id))
    return true;
  return (
    profile(i) !== undefined &&
    (!enabled(i) || [60, 66, 68, 81, 82, 113, 117, 122].includes(card(i)))
  );
}
export function shotAmmo(i) {
  const list = i?.getInstalledItems?.("ammo") ?? [];
  const ammo = list.find((t) => t.id === slot(i).feed) ?? list[0];
  return {
    ammo,
    types: slot(ammo).effects ?? [ammo?.system?.type].filter(Boolean),
    hvap: [41, 42, 43, 44].includes(card(ammo)) && enabled(ammo),
  };
}
export function range(t, u) {
  if (!t || !u || t.parent !== u.parent) return null;
  const g = t.parent?.grid;
  if (!g?.size) return null;
  const a = t.object?.center ?? {
    x: t.x + (t.width * g.size) / 2,
    y: t.y + (t.height * g.size) / 2,
  };
  const b = u.object?.center ?? {
    x: u.x + (u.width * g.size) / 2,
    y: u.y + (u.height * g.size) / 2,
  };
  const scale = /ft|feet|фут/i.test(g.units ?? "") ? 0.3048 : 1;
  return (
    Math.hypot(
      ((a.x - b.x) * g.distance) / g.size,
      ((a.y - b.y) * g.distance) / g.size,
      (t.elevation ?? 0) - (u.elevation ?? 0),
    ) * scale
  );
}
export function token(a) {
  if (!a || a.token) return a?.token;
  const current = a.getActiveTokens?.(false, true) ?? [];
  const first = gameTime().user?.targets?.first?.();
  if (first?.actor === a && first.document) return first.document;
  const combatant = gameTime().combat?.combatants?.find(
    (v) => v.actor?.uuid === a.uuid,
  );
  return (
    current.find((v) => v.object?.controlled) ??
    combatant?.token ??
    current[0] ??
    gameTime().scenes?.active?.tokens?.find(
      (v) =>
        v.actorLink &&
        v.actorId === a.id &&
        (gameTime().user?.isGM || !v.hidden),
    )
  );
}
export function aim(a, extra = {}) {
  const chosen = extra.corgoTarget ?? gameTime().user?.targets?.first?.();
  const target = chosen?.actor ?? chosen;
  return {
    target,
    melee: extra.c93Melee,
    d: extra.corgoMeters ?? range(token(a), chosen?.document ?? token(target)),
  };
}
export function network(a) {
  if (!has(a, 76)) return [];
  const all = [a],
    seen = new Set([a.uuid]);
  for (const x of all)
    for (const edge of meta(x).peers ?? []) {
      if (edge.start > now() || edge.end <= now() || seen.has(edge.id))
        continue;
      const b = globalThis.fromUuidSync?.(edge.id);
      if (
        !b ||
        !has(b, 76) ||
        !meta(b).peers?.some(
          (v) => v.id === x.uuid && v.start <= now() && v.end > now(),
        )
      )
        continue;
      seen.add(edge.id);
      all.push(b);
    }
  const t = token(a);
  return all.slice(1).filter((u) => {
    const d = range(t, token(u));
    return d !== null && d <= 20;
  });
}
export function networkUse(a) {
  const rr = round();
  return (
    !!rr && meta(a).linkedUse !== rr && mode(a, "sync") && network(a).length > 0
  );
}
export const doseKey = (a, k) => meta(a)[k] === turn();
export function allowed(a, i) {
  const n = card(i);
  if (slot(i).hanging)
    return "Оружие висит на ремне. Подготовьте его действием.";
  if (slot(i).jam > 0) return "Устраните задержку в разделе CORGO.";
  if (slot(i).damaged) return "Нужен ремонт оружия.";
  if (
    slot(i).socket &&
    (!online(a, a.items.get(slot(i).socket)) ||
      !slot(a.items.get(slot(i).socket)).open)
  )
    return "Сначала выдвиньте оружие.";
  if (n === 30 && enabled(i) && shotAmmo(i).types.some(bannedBolt))
    return "Этот арбалет не принимает безвредные и отравленные стрелы.";

  return "";
}
export const bannedBolt = (t) =>
  /poison|biotoxin|nerve|sleep|hypo|neurotoxin|paint|smoke|сон|яд|токсин/i.test(
    t,
  );
export const noHarm = (t) =>
  /sleep|hypo|paint|smoke|rubberDummy|flashbang|emp|poison|biotoxin|neurotoxin/i.test(
    t,
  );
export const sizes = {
  31: 1,
  64: 2,
  69: 1,
  80: 1,
  82: 2,
  83: 1,
  85: 2,
  91: 1,
  104: 1,
  126: 1,
  127: 1,
  129: 5,
  130: 5,
  132: 2,
  133: 2,
  134: 1,
};
export function accepts(i, t) {
  const n = card(i),
    k = t?.system?.type,
    what = orig(t) + " " + (k ?? "");
  if (i === t || !t) return false;
  switch (n) {
    case 64:
      return /self.?ice|самозащит|личн.*л[её]д/i.test(what);
    case 69:
      return t.type === "program" && /booster|усилител/i.test(what);
    case 80:
    case 82:
    case 85:
    case 132:
    case 133:
    case 134:
      return (
        t.type === "cyberware" &&
        /cyber.?eye|киберглаз/i.test(k) &&
        !t.system.isFoundational
      );
    case 83:
    case 104:
      return (
        t.type === "cyberware" &&
        /cyber.?eye|киберглаз/i.test(k) &&
        !!t.system.isFoundational &&
        ![131, 132, 133, 134].includes(card(t))
      );
    case 91:
      return (
        t.type === "itemUpgrade" &&
        /hardware|cyberdeck|аппарат|кибердек/i.test(what)
      );
    case 130:
    case 129:
      return (
        t.type === "cyberware" &&
        /finger|палец|пальц/i.test(what + " " + t.system?.category)
      );
    case 31:
    case 126:
    case 127:
      return (
        t.type === "weapon" &&
        Number(t.system.handsReq) === 1 &&
        ranged(t) === (n !== 126) &&
        !(
          n === 126 &&
          /veryheavy|vHeavy/i.test(t.system.weaponType) &&
          !owned(i.parent).some(
            (j) => card(j) === 125 && children(i.parent, i).has(j.id),
          )
        )
      );
    default:
      return false;
  }
}
export function shieldSP(a) {
  return Math.max(
    0,
    ...owned(a)
      .filter(
        (v) =>
          v.system?.isBodyLocation &&
          linkedArmor(a, 111, v) &&
          installed(a, v) &&
          (card(v) === 98 || /subdermal|подкожн/i.test(orig(v))),
      )
      .map((i) => i.system.bodyLocation.sp),
  );
}
export const burn = (a, v) =>
  has(a, 111) ? (shieldSP(a) >= 12 ? 0 : Math.ceil(v / 2)) : v;
export function relicStage(a) {
  const r = state(a).relic;
  return r?.awake ? r.stab : 10;
}
export function skillBonuses(a, i, ctx = {}) {
  const result = [],
    put = (n, value, reason) => {
      if (value)
        result.push({ value, source: reason ?? cards[n]?.ru ?? "CORGO" });
    };
  const name = skillName(i),
    d = ctx.d,
    t = ctx.target;
  const sight =
    ["Perception", "Conceal/Reveal Object", "Lip Reading"].includes(name) &&
    !mode(a, "hearing");
  const peers = sight ? network(a) : [],
    sense = (n) => has(a, n) || peers.some((b) => has(b, n));
  if (
    name === "Wardrobe & Style" &&
    has(a, 60) &&
    !mode(a, "covered") &&
    !live(a, /superchrome.*(arm|leg)|суперхром.*(рук|ног)/i).length
  )
    put(60, 3);
  if (
    name === "Stealth" &&
    has(a, 59) &&
    mode(a, "glow") &&
    !mode(a, "hearing")
  )
    put(59, -2);
  if (
    name === "Conceal/Reveal Object" &&
    mode(a, "hide") &&
    owned(a).some((q) => card(q) === 14 && enabled(q))
  )
    put(14, -2);
  if (name === "Perception" && mode(a, "ambush") && has(a, 66)) put(66, 2);
  if (sight) {
    if (
      name === "Perception" &&
      sense(77) &&
      live(a, /cybereye|киберглаз|oracle|xtremsight/i).length
    )
      put(77, 1);
    if (
      (sense(82) || sense(133)) &&
      !live(a, /image enhance|улучшени.*изображ/i).length
    )
      put(sense(82) ? 82 : 133, 2);
    if (sense(82) && name === "Perception" && mode(a, "small")) put(82, 1);
    if (sense(78) && Number.isFinite(d) && d <= 12) put(78, 1);
    if (sense(79) && name !== "Lip Reading" && mode(a, "hazard"))
      put(79, stat(a, "tech") - stat(a, "int"));
  }
  if (name === "Lip Reading" && t && items(t, 92).some((q) => slot(q).closed))
    put(92, -2);
  if (
    mode(a, "sing") &&
    has(a, 86) &&
    /Acting|Play Instrument|Вокал|Пение/i.test(name) &&
    !live(a, /audiovox|аудиовокс/i).length
  )
    put(86, 2);
  if (name === "Athletics" && mode(a, "throw") && has(a, 113)) put(113, 1);
  if (
    name === "Evasion" &&
    ctx.melee !== false &&
    mode(a, "kinetic") &&
    has(a, 124) &&
    round() &&
    meta(a).kinetic !== round() &&
    a.system.derivedStats.hp.value >= a.system.derivedStats.seriouslyWounded
  )
    put(124, stat(a, "body") - stat(a, "dex"));
  if (mode(a, "link") && has(a, 63) && /Drive|Pilot/.test(name)) put(63, 1);
  if (
    mode(a, "drone") &&
    has(a, 74) &&
    (byName(a, "Electronics/Security Tech") >= 6 ||
      tier(a, /netrunner|нетран/i) >= 4)
  )
    put(74, 2);
  if (mode(a, "braindance") && has(a, 130)) put(130, 1);
  if (
    has(a, 134) &&
    /^(Basic Tech|Cybertech|Weaponstech|Electronics\/Security Tech|Land Vehicle Tech|Air Vehicle Tech|Sea Vehicle Tech)$/.test(
      name,
    ) &&
    !live(a, /^Techscanner$|^Техсканер$/i).length
  )
    put(134, 2);
  if (meta(a).help && meta(a).helpSkill === i.id && i?.system?.stat === "tech")
    put(68, meta(a).help);
  if (
    name === "Surgery" &&
    readyPair(a, 117) &&
    !live(a, /microwaldo|микровальдо/i).length
  )
    put(117, 1);
  if (networkUse(a)) put(76, 1);
  const stab = relicStage(a);
  if (stab < 7 && (mode(a, "ownMemory") || mode(a, "engramMemory")))
    put(136, (stab < 2 ? 6 : 2) * (mode(a, "ownMemory") ? -1 : 1));
  if (stab < 4 && mode(a, "engramSkill")) put(136, 2);
  return result;
}
