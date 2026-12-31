import { injuries, cards, skills, substances } from "./data.js";
export const sys = "cyberpunk-red-core",
  day = 86400,
  week = 7 * day;
export function requireThat(ok, msg) {
  if (!ok) throw Error(msg);
}
export const now = () => Number(globalThis.game?.time?.worldTime ?? 0);
export const state = (actor) => actor?.flags?.[sys]?.six ?? {};
export const key = (name) => "flags." + sys + ".six." + name;
export const stat = (a, k) => Number(a.system.stats?.[k]?.value ?? 0);
export const hp = (a) => a.system.derivedStats.hp;
export const round = () =>
  globalThis.game?.combat?.started
    ? game.combat.id + "/" + game.combat.round
    : null;
export const number = (v, min = 0, max = 9999999) => {
  const n = Number(v);
  requireThat(
    v !== "" && Number.isSafeInteger(n) && n >= min && n <= max,
    `Допустимо целое число от ${min} до ${max}`,
  );
  return n;
};
export const orig = (i) =>
  i?.flags?.["cpr-night-city-2077"]?.original ||
  i?.flags?.babele?.originalName ||
  i?.name;
const source = (i) => i?._stats?.compendiumSource?.split(".").at(-1);
function lookup(rows) {
  const by = new Map();
  rows.forEach((r, j) => {
    for (const t of [r.id, r.name, r.ru, r.img]) if (t) by.set(t, j);
  });
  return (i) =>
    by.get(source(i)) ??
    by.get(i?.id) ??
    by.get(orig(i)) ??
    by.get(i?.name) ??
    by.get(i?.img);
}
export const card = lookup(cards),
  critical = lookup(injuries);
const skillIndex = lookup(skills),
  drugIndex = lookup(substances);
export const skillName = (i) => skills[skillIndex(i)]?.name ?? orig(i);
export const skill = (a, n) =>
  a.itemTypes?.skill?.find((i) => skillName(i) === n);
export function substance(i) {
  if (!["drug", "gear"].includes(i?.type)) return;
  return (
    substances[drugIndex(i)]?.name ??
    (/иммуноблокатор|immunoblocker/i.test(orig(i) + " " + i.name)
      ? "block"
      : undefined)
  );
}
export const fixed = (i) => Number(i?.flags?.[sys]?.firstAidUntil) > now();
export const injury = (a) =>
  (a?.itemTypes?.criticalInjury ?? [])
    .filter((i) => !fixed(i))
    .map((i) => injuries[critical(i)]?.name);
export const has = (a, n) =>
  injury(a).includes(n) || (state(a).lost ?? []).includes(n);
export const equipped = (i) => i?.system?.equipped === "equipped";
export function installed(a, i, seen = new Set()) {
  if (!i?.system || seen.has(i.id) || i.system.disabled) return false;
  if (i.flags?.["cpr-night-city-2077"]?.broken) return false;
  seen.add(i.id);
  const g = i.flags?.[sys]?.sixGear;
  if (g?.socket || (g?.host && i.type === "itemUpgrade")) {
    const parent =
      a?.items?.get?.(g.socket || g.host) ??
      a?.items?.find?.((j) => j.id === (g.socket || g.host));
    return !!(
      parent &&
      (parent.system?.installedItems?.list?.includes(i.id) ?? equipped(i)) &&
      installed(a, parent, seen)
    );
  }
  if (
    equipped(i) ||
    i.system.isInstalledInActor ||
    a?.system?.installedItems?.list?.includes(i.id)
  )
    return true;
  return !!a.items?.some?.(
    (p) =>
      p.system?.installedItems?.list?.includes(i.id) && installed(a, p, seen),
  );
}
export function gear(a, n) {
  return (
    applies(n) && !!a?.items?.some?.((i) => card(i) === n && installed(a, i))
  );
}
export const gunShield = (i) => [2, 3, 4].includes(card(i));
export function shieldHost(i) {
  return (
    i?.type === "weapon" &&
    grip(i) === 2 &&
    i.system.isRanged &&
    !/handgun|pistol|smg|пистолет/i.test(
      [i.system.weaponSkill, i.system.dvTable, i.system.type].join(" "),
    ) &&
    !i
      .getInstalledItems?.("itemUpgrade")
      ?.some((v) => /underbarrel|подствол/i.test(orig(v)))
  );
}
export function shieldReady(a, i) {
  if (!gunShield(i)) return true;
  const g = i.flags?.[sys]?.sixGear,
    x = state(a);
  const host = a.items.get(g?.host);
  return !!(
    applies(card(i)) &&
    equipped(i) &&
    installed(a, i) &&
    i.system.shieldHitPoints?.value > 0 &&
    shieldHost(host) &&
    installed(a, host) &&
    free(a) >= 0 &&
    (!round() ||
      ((x.meters ?? 0) <= 4 &&
        !(x.shieldRound === round() && x.shieldMeters > 4)))
  );
}
export function linkedArmor(a, n, i) {
  return (
    applies(n) &&
    a.items.some((v) => {
      if (card(v) !== n || !installed(a, v)) return false;
      const host = v.flags?.[sys]?.sixGear?.host;
      if (host) return host === i.id;
      const owners = a.items.filter((h) =>
        h.system?.installedItems?.list?.includes(v.id),
      );
      return !owners.length || owners.some((h) => h.id === i.id);
    })
  );
}
export const hands = (a) =>
  Math.max(
    0,
    2 +
      [...(a?.items ?? [])].filter(
        (i) =>
          /shoulder mount|плечев.*креплен/i.test(orig(i)) && installed(a, i),
      ).length *
        2 -
      [...injury(a), ...(state(a).lost ?? [])].filter((n) =>
        /^(Broken Arm|Dismembered (Arm|Hand))$/.test(n),
      ).length,
  );
export const grip = (i) =>
  equipped(i) &&
  !i.flags?.[sys]?.sixGear?.socket &&
  !i.flags?.[sys]?.sixGear?.hanging
    ? i.type === "weapon"
      ? Number(i.system.handsReq ?? i.system.handsRequired ?? 1)
      : i.type === "armor" && i.system.isShield && !gunShield(i)
        ? 1
        : 0
    : 0;
export const free = (a) =>
  hands(a) -
  [...(a.items ?? [])].reduce((n, i) => n + grip(i), 0) -
  (state(a).hold?.lead ? 1 : 0);
export function price(i, to) {
  const role = i.type === "role",
    start = number(role ? i.system.rank : i.system.level, 0, 10);
  requireThat(role || i.type === "skill", "Выберите навык или роль");
  const target = number(to, start + 1, 10);
  return (
    (target * (target + 1) - start * (start + 1)) *
    (role ? 30 : i.system.difficulty === "difficult" ? 20 : 10)
  );
}
export function doses(items, count) {
  let n = count;
  const patch = [];
  for (const i of items) {
    const q = number(i.system.amount ?? 1),
      used = Math.min(q, n);
    if (used) patch.push({ _id: i.id, "system.amount": q - used });
    n -= used;
    if (!n) break;
  }
  requireThat(n === 0, `Не хватает доз • ещё ${n}`);
  return patch;
}
export const drug = (a, id) => state(a).courses?.find((x) => x.id === id);
export const active = (a, id) => drug(a, id)?.end > now();
export const addicted = (a, id) => drug(a, id)?.dependent;
export function extra(a, n = "") {
  const x = state(a);
  let v = (x.hold ? -2 : 0) + (x.crash?.end > now() ? -2 : 0);
  if (
    [
      "Acting",
      "Contortionist",
      "Conversation",
      "Dance",
      "Human Perception",
      "Persuasion",
    ].includes(n)
  )
    v += (active(a, "Smash") ? 2 : 0) - (addicted(a, "Smash") ? 2 : 0);
  if (n === "Wardrobe & Style") {
    if (gear(a, 59) && x.loadout?.modes?.includes("glow")) v += 2;
    if (gear(a, 25) && !x.loadout?.modes?.includes("concealed")) v -= 2;
  }
  if (n === "Evasion" && x.offBalance) v -= 2;
  return v;
}
export function prepare(a) {
  if (!a.system?.stats) return;
  const add = (k, n) => {
    const t = a.system.stats[k];
    if (t && n) t.value = Math.max(0, t.value + n);
  };
  add("int", (active(a, "Boost") ? 2 : 0) - (addicted(a, "Boost") ? 2 : 0));
  add(
    "ref",
    (active(a, "Synthcoke") ? 1 : addicted(a, "Synthcoke") ? -2 : 0) -
      (addicted(a, "Black Lace") && !active(a, "Black Lace") ? 2 : 0),
  );
  if (gear(a, 68)) add("tech", Math.max(0, Math.min(2, 8 - stat(a, "tech"))));
  if (
    gear(a, 30) &&
    stat(a, "body") < 11 &&
    a.items.filter(
      (i) => /^(cyberarm|киберрука)/i.test(orig(i)) && installed(a, i),
    ).length < 2
  ) {
    add("dex", -1);
    add("move", -1);
  }
  if (gear(a, 88) && stat(a, "body") < 13 && !a.flags?.[sys]?.krShell?.now)
    for (const k of ["dex", "ref", "move"]) add(k, -1);
  if (state(a).relic?.awake && gear(a, 136))
    a.system.stats.emp.value = a.system.stats.emp.max ?? stat(a, "emp");
}
export function limits(a) {
  const d = a.system.derivedStats;
  if (has(a, "Dismembered Leg"))
    a.system.stats.move.value = Math.max(1, stat(a, "move"));
  const stab = state(a).relic?.stab ?? 10;
  if (d.hp.value < 1 && gear(a, 94) && !has(a, "Dismembered Leg"))
    a.system.stats.move.value = Math.max(
      stat(a, "move"),
      a._source?.system?.stats?.move?.value ?? 0,
    );
  if (stab < 5)
    d.hp.max = Math.max(
      1,
      d.hp.max - (stab < 3 ? 10 : 5) - (state(a).relic.hours ?? 0) * 5,
    );
  if (state(a).half && state(a).half === round())
    a.system.stats.move.value = Math.ceil(stat(a, "move") / 2);
}
export function allow(a, i, _t) {
  const x = state(a),
    n = skillName(i);
  if (x.ko) return "Персонаж без сознания";
  if (x.skip && n !== "Evasion")
    return "Пропустите действие в разделе «Захват»";
  if (n === "Evasion" && (has(a, "Dismembered Leg") || x.hold?.shield))
    return "Уклонение недоступно";
  if (
    has(a, "Crushed Windpipe") &&
    ["Singing", "Conversation", "Persuasion", "Interrogation"].includes(n)
  )
    return "Повреждена трахея • невозможно говорить";
  const h = i.flags?.[sys]?.sixGear?.socket
    ? 0
    : Number(i.system?.handsReq ?? i.system?.handsRequired ?? 1);
  if (i.type === "weapon" && (hands(a) < h || (x.hold && h > 1) || free(a) < 0))
    return "Недостаточно свободных рук";
  if (
    i.type === "weapon" &&
    applies(card(i)) &&
    [28, 31].includes(card(i)) &&
    !i.flags?.[sys]?.mounted &&
    stat(a, "body") < (card(i) === 28 && !x.prone ? 13 : 11)
  )
    return "Установите оружие на опору или повысьте ТЕЛ";
  if (applies(29) && card(i) === 29 && stat(a, "body") < 8 && !cyberarm(a))
    return "Нужны ТЕЛ 8 или киберрука";
  if (
    applies(30) &&
    card(i) === 30 &&
    /poison|яд/i.test(i.system?.magazine?.ammo?.name ?? "")
  )
    return "Ядовитые боеприпасы несовместимы";
  return "";
}
export const cyberarm = (a) =>
  a.items?.some?.(
    (i) => /cyberarm|киберрука/i.test(orig(i)) && installed(a, i),
  );
export function modify(r, a, i, t = "", context = {}) {
  if (!r?.addMod) return r;
  const err = i ? allow(a, i, t) : null;
  if (err) {
    globalThis.ui?.notifications?.warn(err);
    throw Error(err);
  }
  const k = skillName(i),
    v = extra(a, k);
  const target =
    context.corgoTarget?.actor ??
    context.corgoTarget ??
    globalThis.game?.user?.targets?.first?.()?.actor;
  if (target && k === "Human Perception") {
    const closed = (n) =>
      applies(n) &&
      target.items.some(
        (j) =>
          card(j) === n &&
          installed(target, j) &&
          j.flags?.[sys]?.sixGear?.closed,
      );
    const penalty = closed(46) ? 4 : closed(47) || closed(92) ? 2 : 0;
    if (penalty) r.addMod([{ value: -penalty, source: "Закрытое лицо" }]);
  }
  if (v) r.addMod([{ value: v, source: "Захват, состояние и снаряжение" }]);
  if (
    (i?.type === "weapon" || i?.system?.isWeapon) &&
    /aimed/i.test(t) &&
    i.system.weaponSkill === "Melee Weapon" &&
    a.items.some(
      (o) =>
        [53, 135].includes(card(o)) &&
        installed(a, o) &&
        helmet(o) &&
        applies(card(o)),
    )
  )
    r.addMod([{ value: 1, source: "Кагами" }]);
  return r;
}
export function movement(a, meters) {
  const list = hp(a)?.value < 1 && gear(a, 94) ? [] : injury(a);
  return {
    damage:
      meters > 4
        ? 5 *
          list.filter((n) =>
            ["Broken Ribs", "Foreign Object", "Foreign Object (H)"].includes(n),
          ).length
        : 0,
    skip:
      meters > 4 && list.some((n) => ["Damaged Ear", "Lost Ear"].includes(n)),
  };
}
export function backup(rank, arrival) {
  const j = [1, 3, 5, 8, 9, 10].filter((x) => x <= rank).length - 1;
  const [count, base, sp, health, move] = [
    [4, 8, 7, 20, 4],
    [4, 10, 7, 25, 5],
    [2, 14, 13, 35, 4],
    [1, 16, 15, 50, 6],
    [2, 15, 18, 35, 4],
    [2, 14, 11, 35, 6],
  ][Math.min(j + Number(arrival === 6), 5)];
  return {
    count: count * (arrival === 6 && j === 5 ? 2 : 1),
    base,
    sp,
    health,
    move,
  };
}
export const tier = (r) =>
  Math.min(Math.floor((r - 1) / 2), 4) + Number(r === 10);
export const cred = (rank, easy, strong) =>
  [2, 3, 4, 5, 6, 7][tier(rank)] + Number(easy) + (strong > 4 ? 2 : 0);
export const choke = (hpValue, body, streak) => ({
  value: Math.max(1, hpValue - body),
  out: hpValue <= body || streak >= 3,
});

export function setting(group) {
  const s = globalThis.game?.settings;
  if (!s?.settings?.has?.(sys + ".corgoRules")) return true;
  return s.get(sys, "corgoRules")?.[group] !== false;
}
export function applies(n) {
  if (!Number.isInteger(n)) return false;
  return setting(
    n >= 57 && n !== 135
      ? "chrome"
      : n >= 46 && n !== 55
        ? "armor"
        : n < 8
          ? "weaponMods"
          : "fire",
  );
}
// Even imported actors can have multiple helmets marked equipped.
export function helmet(i) {
  const a = i?.parent,
    n = card(i);
  if (![48, 53, 135].includes(n) || !a?.items || !applies(n)) return true;
  if (!installed(a, i) || !qualified(i)) return false;
  const group = n === 48 ? [48] : [135, 53];
  const winner = a.items
    .filter((j) => group.includes(card(j)) && installed(a, j) && qualified(j))
    .sort(
      (j, k) =>
        group.indexOf(card(j)) - group.indexOf(card(k)) ||
        j.id.localeCompare(k.id, "en"),
    )[0];
  return winner?.id === i.id;
}
// Shared by the equipment and 2077 panels. The actual bonus is resolved
// by the same predicates used by CPRActiveEffect.determineSuppression.
export function helmetIssue(i) {
  const n = card(i);
  if (![48, 53, 135].includes(n)) return null;
  if (!applies(n)) return "CPR.cityTools.helmetOff";
  if (!installed(i.parent, i)) return "CPR.cityTools.helmetWear";
  if (!qualified(i)) return "CPR.cityTools.helmet" + n;
  return helmet(i) ? null : "CPR.cityTools.helmetOther";
}
function qualified(i) {
  const a = i?.parent,
    n = card(i);
  if (![48, 53, 135].includes(n) || !a?.itemTypes?.role || !applies(n))
    return true;
  const rk = (re) =>
    Math.max(
      0,
      ...a.itemTypes.role
        .filter((r) => re.test(orig(r)))
        .map((r) => r.system.rank),
    );
  if (n === 48)
    return (
      i.flags?.[sys]?.sixGear?.closed !== false &&
      !!(
        skill(a, "Pilot Air Vehicle")?.system.level >= 7 ||
        rk(/nomad|кочевник/i) >= 2
      )
    );
  const melee = skill(a, "Melee Weapon")?.system.level >= 7;
  return n === 53
    ? melee || rk(/solo|соло/i) >= 2
    : (melee && skill(a, "Evasion")?.system.level >= 7) ||
        rk(/solo|соло/i) >= 6;
}
export function armorBonus(i, loc) {
  if (!i?.system?.[loc + "Location"]?.sp || !i?.actor?.items || !applies(100))
    return 0;
  return Number(
    i.actor.items.some(
      (v) =>
        [100, 101].includes(card(v)) &&
        v.flags?.[sys]?.sixGear?.host === i.id &&
        installed(i.actor, v),
    ),
  );
}
export function rollStart(a) {
  return (
    (gear(a, 67) ? 2 : 0) +
    (gear(a, 9) && !(globalThis.game?.combat?.round > 1) ? 1 : 0)
  );
}
export function distanceShield(a, form) {
  if (
    !round() ||
    state(a).near === round() ||
    !applies(102) ||
    !(
      Number.isFinite(form?.distance) &&
      form?.distance >= 0 &&
      form.distance <= 6
    )
  )
    return 0;
  return Math.min(
    2,
    a.items.filter((i) => card(i) === 102 && installed(a, i)).length,
  );
}
export function initialReduction(a, form) {
  if (!gear(a, 87)) return 0;
  return [
    "Collapsed Lung",
    "Broken Ribs",
    "Foreign Object",
    "Foreign Object (H)",
    "Torn Muscle",
    "Concussion",
    "Whiplash",
    "Cracked Skull",
  ].includes(form?.criticalName)
    ? 5
    : 0;
}
