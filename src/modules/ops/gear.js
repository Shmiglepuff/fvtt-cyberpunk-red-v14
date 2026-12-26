import {
  t,
  read,
  prompt,
  select,
  check,
  field,
  update,
  line,
  id,
  serial,
  sys,
  warn,
  input,
  active,
} from "./core.js";
import {
  bodyRequired,
  enabled,
  text,
  models,
  settings,
  companion,
} from "../system/corgo/rules.js";
import { conflicts } from "../system/corgo/gear.js";
export function weaponInfo(item, actor, roll) {
  const s = item?.system;
  if (!s?.isRanged || !roll?.weaponType || !item.bulletConsumption) return null;
  const mod = item
    .getAllUpgradeMods?.("damage")
    ?.find((m) => m.type === "override" && (!m.isSituational || m.onByDefault));
  const dice = Number(
    String(mod?.value || item.getWeaponDamage?.() || s.damage).match(
      /^(\d+)d6/i,
    )?.[1],
  );
  const cost = item.bulletConsumption(roll),
    left = Number(s.magazine?.value);
  const details = [];
  if (Number.isFinite(left))
    details.push(
      t("ammo") +
        " " +
        left +
        " → " +
        Math.max(0, left - cost) +
        " (−" +
        cost +
        ")",
    );
  const target = game.user?.targets?.first?.(),
    origin = actor.token?.object ?? actor.getActiveTokens?.()[0];
  if (target?.center && origin?.center && canvas.grid?.measurePath) {
    const n = canvas.grid.measurePath([origin.center, target.center]).distance;
    if (Number.isFinite(n))
      details.push(Math.round(n * 10) / 10 + " " + canvas.scene.grid.units);
  }
  const cfg = read(item, "opsRecoil") ?? {};
  const base = Number(cfg.base || 0);
  let fail = false;
  if (enabled("recoil") && dice) {
    const min = base
      ? base + Math.ceil(dice / 2)
      : bodyRequired(
          dice,
          cfg.oneHand ?? s.handsReq === 1,
          s.rof,
          cfg.onlyAuto,
          s.fireModes?.autoFire,
        );
    const actual = actor.getStat("body");
    fail = !cfg.mounted && actual < min;
    details.push(
      text("body") +
        " " +
        actual +
        " / " +
        min +
        " · " +
        text(cfg.mounted ? "mounted" : fail ? "failure" : "success"),
    );
  }
  return {
    summary: details.join(" · "),
    warning: fail || left < cost,
    mods: (roll.mods ?? [])
      .map((m) => m.source + " " + (m.value >= 0 ? "+" : "") + m.value)
      .join(" · "),
  };
}
export async function configureGun(item) {
  const cfg = read(item, "opsRecoil") ?? {};
  const f = await prompt(
    item.name,
    input("base", cfg.base || 0, "number", 0, 99) +
      check(
        "oneHand",
        cfg.oneHand ?? item.system.handsReq === 1,
        text("oneHand"),
      ) +
      check("onlyAuto", cfg.onlyAuto, text("onlyAuto")) +
      check("mounted", cfg.mounted, text("mounted")),
  );
  if (f)
    await item.setFlag(sys, "opsRecoil", {
      base: Number(f.base),
      oneHand: !!f.oneHand,
      onlyAuto: !!f.onlyAuto,
      mounted: !!f.mounted,
    });
}
export function diagnostics(a) {
  const warnings = [];
  if (companion() && Object.values(settings()).some(Boolean))
    warnings.push(text("companion"));
  for (const i of a.items) {
    if (
      i.type === "weapon" &&
      i.system.magazine?.value > i.getMagazineCapacity?.()
    )
      warnings.push(i.name + " · " + t("ammo"));
    const parts = i.system.installedItems?.list?.length
      ? (i.getInstalledItems?.() ?? [])
      : [];
    if (!parts.length) continue;
    const why = conflicts(i, [], parts, settings());
    if (why) warnings.push(i.name + " · " + text(why));
  }
  return warnings;
}
export async function pickUnit(a, model) {
  const list = (read(a, "fleet") ?? []).filter((d) => d.model === model);
  const [, sp, hp] = models[model];
  if (list.length) {
    const f = await prompt(
      text(model),
      select("unit", [
        ...list.map((d) => [
          d.id,
          d.name +
            " · " +
            d.hp +
            " " +
            t("healthShort") +
            " · " +
            d.sp +
            " " +
            t("armorShort"),
        ]),
        ["", t("newUnit")],
      ]),
    );
    if (!f) return null;
    if (f.unit) return list.find((x) => x.id === f.unit);
  }
  const f = await prompt(
    text(model),
    input("name", text(model) + " " + (list.length + 1)) +
      input("mods") +
      input("image", "icons/svg/target.svg"),
  );
  if (!f?.name.trim()) return null;
  const legacy = !list.length && read(a, "corgoDrone" + model);
  const d = {
    id: id(),
    name: f.name.trim(),
    mods: f.mods,
    image: f.image,
    model,
    hp: legacy?.hp ?? hp,
    sp: legacy?.sp ?? sp,
    log: [],
  };
  await saveUnit(a, d);
  return d;
}
export function saveUnit(a, d, previous, note) {
  return serial(a.uuid, async () => {
    const units = read(a, "fleet") ?? [];
    const old = units.find((x) => x.id === d.id);
    if (JSON.stringify(old) !== JSON.stringify(previous))
      throw new Error(t("stale"));
    const next = { ...d, log: note ? [...d.log.slice(-19), note] : d.log };
    await update(a, {
      [field("fleet")]: old
        ? units.map((x) => (x.id === d.id ? next : x))
        : [...units, next],
    });
  });
}
export async function syncFleet(a, delta) {
  if (!active() || !delta.flags?.[sys]?.fleet) return;
  for (const d of read(a, "fleet") ?? []) {
    const token = unitToken(a, d);
    if (token && token.name !== unitName(d))
      await token.update({ name: unitName(d) });
  }
}
const unitName = (d) =>
  d.name +
  " · " +
  d.hp +
  " " +
  t("healthShort") +
  " · " +
  d.sp +
  " " +
  t("armorShort");
function unitToken(a, d) {
  for (const s of game.scenes) {
    const token = s.tokens.find(
      (tok) => tok.getFlag(sys, "opsUnit") === a.uuid + "#" + d.id,
    );
    if (token) return token;
  }
  return null;
}
export async function deploy(a, d) {
  if (!active() || !canvas.scene) return warn("needGM");
  const token = unitToken(a, d);
  if (token) {
    if (await prompt(t("recall"), line(token.parent.name, token.name)))
      await token.delete();
    return;
  }
  if (!d.hp) return warn("disabled");
  const origin =
    a.getActiveTokens()[0]?.center ??
    canvas.scene._viewPosition ??
    canvas.scene.dimensions.sceneRect?.center;
  if (!origin) return warn("stale");
  const size = canvas.grid.size;
  await canvas.scene.createEmbeddedDocuments("Token", [
    {
      name: unitName(d),
      displayName: CONST.TOKEN_DISPLAY_MODES.HOVER,
      x: Math.round(origin.x + size / 2),
      y: Math.round(origin.y - size / 2),
      texture: {
        src: /^(?:icons|systems|modules|worlds|assets)\/[\w. /-]+\.(?:svg|webp|png|jpg)$/iu.test(
          d.image,
        )
          ? d.image
          : "icons/svg/target.svg",
      },
      flags: { [sys]: { opsUnit: a.uuid + "#" + d.id } },
    },
  ]);
}
export async function vehicle(a, v) {
  const prior = read(v, "garage");
  const state = prior ?? { damage: 0, log: [], mods: "" };
  const f = await prompt(
    v.name,
    line(
      t("structureShort"),
      Math.max(0, v.system.sdp - state.damage) + " / " + v.system.sdp,
    ) +
      state.log
        .map((x) => line(x.component, x.damage + " " + t("structureShort")))
        .join("") +
      input("component") +
      input("damage", 0, "number", 0, v.system.sdp) +
      input("mods", state.mods),
  );
  if (!f) return;
  const n = Number(f.damage);
  if (JSON.stringify(read(v, "garage")) !== JSON.stringify(prior))
    return warn("stale");
  await v.setFlag(sys, "garage", {
    mods: f.mods,
    damage: Math.min(v.system.sdp, state.damage + n),
    log: n
      ? [...state.log.slice(-19), { component: f.component, damage: n }]
      : state.log,
  });
}
