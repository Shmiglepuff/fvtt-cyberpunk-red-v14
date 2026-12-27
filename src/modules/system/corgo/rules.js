import { feature } from "../../night-city/registry.js";
import { roleKey } from "../../gm-console/core/downtime.js";

export const groups = [
  [
    "roles",
    "masks-theater",
    {
      rocker: 5,
      shield: 5,
      recovery: 5,
      order: 5,
      netTech: 5,
      chemistry: 5,
      therapy: "5, 62",
      crew: "5–6",
    },
  ],
  [
    "arsenal",
    "crosshairs",
    {
      capacity: "7–8",
      locked: 4,
      pack: 8,
      power: 7,
      underbarrel: 7,
      weaponMods: 16,
      tuning: 22,
      fire: "3–4, 24–50",
      recoil: 21,
    },
  ],
  [
    "gear",
    "shield-halved",
    {
      maker: 4,
      armor: 55,
      shields: "58–59",
      chrome: "66–81",
      vehicle: 86,
      iconic: 121,
    },
  ],
  ["field", "network-wired", { cache: 85, android: 153, droneCrit: 153 }],
];
export const keys = groups.flatMap(([, , rows]) => Object.keys(rows));
export const moduleId = "cpr-night-city-2077";
export const text = (key) => game.i18n.localize("CPR.corgo." + key);
export function settings() {
  const g = globalThis.game;
  if (
    !g?.system?.id ||
    !g.settings?.get ||
    (g.settings.settings?.has &&
      !g.settings.settings.has(g.system.id + ".corgoRules"))
  )
    return {};
  return g.settings.get(g.system.id, "corgoRules") ?? {};
}
export const enabled = (key) => settings()[key] === true;
export const companion = () =>
  Boolean(
    feature(moduleId)?.api?.corgo && feature(moduleId).api.extended !== false,
  );
export const rank = (actor, role) =>
  Math.max(
    0,
    ...(actor?.itemTypes?.role ?? [])
      .filter((r) => roleKey(r) === role)
      .map((r) => Number(r.system.rank) || 0),
  );
export function recovery(actor) {
  return Math.max(
    0,
    ...(actor?.itemTypes?.role ?? [])
      .filter((r) => roleKey(r) === "solo")
      .flatMap((r) =>
        (r.system.abilities ?? [])
          .filter((a) => a.universalBonuses?.includes("fumbleRecovery"))
          .map((a) => a.rank),
      ),
  );
}
export function shieldReduction(actor) {
  return (actor.itemTypes.role ?? [])
    .filter((r) => roleKey(r) === "solo")
    .reduce(
      (n, r) =>
        n +
        (r.system.abilities ?? []).reduce(
          (v, a) =>
            v +
            (a.universalBonuses?.includes("damageReduction")
              ? Math.floor(a.rank / Math.max(1, a.bonusRatio || 2))
              : 0),
          0,
        ),
      0,
    );
}
export function materials(price) {
  const tiers = [10, 20, 50, 100, 500, 1000, 5000, 10000];
  const i = tiers.indexOf(price);
  return { upgrade: price, make: tiers[Math.max(0, i - 1)] };
}
export function bodyRequired(dice, oneHand, rof, autoOnly, auto) {
  return (
    2 * dice +
    (oneHand ? 2 : 0) +
    (rof >= 2 ? 1 : 0) +
    (autoOnly || auto >= 5 ? 2 : 0)
  );
}
export const caches = [500, 100, 500, 100, 1000, null];
export const models = {
  stealth: [6, 7, 20, 14],
  inspector: [6, 4, 15, 14],
  combat: [4, 11, 30, 14],
  support: [8, 0, 20, 14],
  android: [4, 0, 30, 10],
};
export const immune = [
  "brokenJaw",
  "collapsedLung",
  "concussion",
  "crackedSkull",
  "crushedWindpipe",
  "lostEar",
  "spinalInjury",
  "tornMuscle",
  "whiplash",
];
export const ignoreInjury = (type, injury) =>
  type === "environment" || immune.includes(injury);
export function droneHit(model, current, damage, critical, head = false) {
  const sp = Math.max(0, Number(current.sp));
  const penetrated = damage > sp;
  const harm = Math.max(0, damage - sp) * (head ? 2 : 1) + (critical ? 5 : 0);
  return {
    model,
    hp: Math.max(0, current.hp - harm),
    sp: Math.max(0, sp - (penetrated ? 1 : 0)),
  };
}
export function roleActions(actor, opts = settings()) {
  return {
    order: opts.order && rank(actor, "netrunner") >= 3,
    netTech: opts.netTech && rank(actor, "netrunner") >= 5,
    chemistry: opts.chemistry && rank(actor, "medtech") >= 5,
    therapy: opts.therapy && rank(actor, "medtech") >= 6,
    crew: opts.crew && rank(actor, "exec") >= 4,
    cache: opts.cache,
    maker: opts.maker,
    tuning: opts.tuning,
    recoil: opts.recoil,
    android: opts.android,
    droneCrit: opts.droneCrit,
  };
}
export { roleKey };
