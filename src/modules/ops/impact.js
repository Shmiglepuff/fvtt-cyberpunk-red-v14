import { state as corgoState, key as corgoKey } from "../automation/rules.js";
import { plan, onImpact, sourceOf } from "../automation/c93/rolls.js";
import {
  applies as corgoEnabled,
  sys as cid,
  orig as corgoName,
} from "../automation/rules.js";
import {
  has,
  card as gearCard,
  linkedArmor,
  round,
  key,
  distanceShield,
  initialReduction,
} from "../automation/rules.js";
import { enabled, shieldReduction } from "../system/corgo/rules.js";
import {
  getEquippedArmors,
  getTrackedArmorMetrics,
  getEffectiveArmorMax,
} from "../actor/blocks/actor-armor-queries.js";
import {
  calculateDamageReduction,
  resolveClampedHp,
} from "../actor/blocks/actor-damage-helpers.js";
import { ledgerChange } from "../actor/blocks/actor-ledger.js";
import {
  serial,
  id,
  history,
  record,
  swap,
  update,
  active,
  t,
} from "./core.js";

export function forecast(actor, attack, form = {}) {
  const {
    location,
    damage: incoming,
    bonusDamage: bonus,
    ammoVariety,
    ignoreArmorPercent,
    ignoreBelowSP,
    damageLethal,
  } = attack;
  const shielded = distanceShield(actor, form);
  const damage = Math.max(0, incoming - shielded);
  const bonusDamage = Math.max(0, (bonus ?? 0) - initialReduction(actor, form));
  const brain = location === "brain",
    rez = ["blackIce", "demon"].includes(actor.type);
  const changes = [];
  const hpKey = rez ? "system.stats.rez.value" : "system.derivedStats.hp.value";
  const current = rez
    ? actor.system.stats.rez.value
    : actor.system.derivedStats.hp.value;
  const armor = brain || rez ? [] : getEquippedArmors(actor, location);
  const sp = Math.max(
    0,
    ...armor.map((a) => getTrackedArmorMetrics(a, location).value),
  );
  const bypass = sp < ignoreBelowSP;
  const effective = bypass
    ? 0
    : Math.round(sp - (sp * ignoreArmorPercent) / 100);
  let reduction = rez ? 0 : calculateDamageReduction(actor, form);
  let shieldAblation = 0,
    blocked = false;
  if (brain && form.brainDamageReduction && !rez)
    reduction += actor.bonuses?.brainDamageReduction ?? 0;
  if (!brain && !rez && !bypass && ignoreArmorPercent < 100 && form.useShield) {
    const best = getEquippedArmors(actor, "shield").sort(
      (a, b) => b.system.shieldHitPoints.value - a.system.shieldHitPoints.value,
    )[0];
    const before = best?.system.shieldHitPoints?.value ?? 0;
    if (before > 0) {
      const protection =
        form.damageReductionRole && enabled("shield")
          ? shieldReduction(actor)
          : 0;
      shieldAblation = Math.min(
        before,
        Math.max(0, damage + bonusDamage - protection),
      );
      blocked =
        before > shieldAblation || !["grenade", "rocket"].includes(ammoVariety);
      if (blocked) reduction = protection;
      if (shieldAblation)
        changes.push({
          item: best.id,
          k: "system.shieldHitPoints.value",
          before,
          after: before - shieldAblation,
        });
    }
  }
  const rawDamageDealt =
    brain || rez
      ? damage
      : blocked
        ? 0
        : Math.max(0, damage - effective) *
          (location === "head" ? (has(actor, "Cracked Skull") ? 3 : 2) : 1);
  const totalDamageDealt =
    rawDamageDealt +
    (blocked || (brain && !attack.bio) || rez ? 0 : bonusDamage);
  const { newHp, hpReduction } = resolveClampedHp(
    current,
    totalDamageDealt - reduction,
    rez || damageLethal,
  );
  if (hpReduction) changes.push({ k: hpKey, before: current, after: newHp });
  let ablation = 0;
  if (!blocked && damage > effective && attack.ablation > 0) {
    for (const a of armor) {
      const before = a.system[location + "Location"].ablation;
      const after = Math.max(
        before,
        Math.min(
          getEffectiveArmorMax(a, location),
          before +
            Math.max(
              0,
              attack.ablation -
                Number(
                  corgoEnabled(gearCard(a)) && [98, 135].includes(gearCard(a)),
                ) -
                Number(
                  form.ranged &&
                    ammoVariety !== "acid" &&
                    !attack.tags?.includes("acid") &&
                    linkedArmor(actor, 103, a) &&
                    (gearCard(a) === 98 ||
                      /subdermal|подкожн/i.test(corgoName(a))),
                ),
            ),
        ),
      );
      if (after > before)
        changes.push({
          item: a.id,
          k: "system." + location + "Location.ablation",
          before,
          after,
        });
      ablation = Math.max(ablation, after - before);
    }
  }
  const card = {
    ...attack,
    name: actor.token?.name ?? actor.name,
    brainDamage: brain,
    rezReduction: rez,
    hpReduction,
    rawDamageDealt,
    totalDamageDealt,
    totalDamageReduction: reduction,
    ablation,
    shieldAblation,
    blocked,
    armorData: { value: bypass ? sp : effective, equipped: armor.length > 0 },
    ignoreArmorEntirely: bypass,
  };
  return { changes, card, sp, newHp, current };
}
const fields = new Set([
  "system.stats.rez.value",
  "system.derivedStats.hp.value",
  "system.reputation.value",
  "system.stats.luck.value",
  "system.wealth.value",
  "system.improvementPoints.value",
]);
const armorPaths = new Map([
  ["system.bodyLocation.ablation", "body"],
  ["system.headLocation.ablation", "head"],
  ["system.shieldHitPoints.value", "shield"],
]);
export function patchChanges(actor, changes, reverse = false) {
  const patch = {},
    items = new Map();
  for (const x of changes) {
    const doc = x.item ? actor.items.get(x.item) : actor;
    const loc = armorPaths.get(x.k);
    const target = reverse ? x.before : x.after;
    if (
      !doc ||
      !Number.isFinite(target) ||
      (x.item ? !loc || doc.type !== "armor" : !fields.has(x.k)) ||
      foundry.utils.getProperty(doc, x.k) !== (reverse ? x.after : x.before)
    )
      throw new Error(t("stale"));
    if (x.item) {
      const row = items.get(x.item) ?? { _id: x.item };
      foundry.utils.setProperty(row, x.k, target);
      items.set(x.item, row);
      const name = "currentArmor" + loc[0].toUpperCase() + loc.slice(1);
      if (actor.system.externalData?.[name]?.id === x.item)
        patch["system.externalData." + name + ".value"] =
          loc === "shield"
            ? target
            : Math.max(0, getEffectiveArmorMax(doc, loc) - target);
    } else if (
      reverse &&
      ["system.wealth.value", "system.improvementPoints.value"].includes(x.k)
    ) {
      Object.assign(
        patch,
        ledgerChange(actor, x.k.split(".")[1], target - x.after, t("undo")),
      );
    } else patch[x.k] = target;
  }
  if (items.size) patch.items = [...items.values()];
  return patch;
}
export function reverse(actor, key) {
  return serial(actor.uuid, async () => {
    const entry = history(actor).find((e) => e.id === key);
    if (
      !entry ||
      entry.undone ||
      (!entry.changes?.length &&
        !entry.nearRound &&
        !("balanceBefore" in entry) &&
        !actor.items?.some?.((i) => i.flags?.[cid]?.hitId === entry.id)) ||
      !["damage", "reward"].includes(entry.kind)
    )
      return false;
    const patch = patchChanges(actor, entry.changes, true);
    if (corgoState(actor).balanceHit === entry.id) {
      patch[corgoKey("balanceHit")] = null;
      if (corgoState(actor).offBalance)
        patch[corgoKey("offBalance")] = entry.balanceBefore ?? null;
    }
    if (entry.nearRound && corgoState(actor).near === entry.nearRound)
      patch[corgoKey("near")] = null;
    await update(actor, { ...patch, ...swap(actor, entry, { undone: true }) });
    const created =
      actor.items?.filter?.(
        (i) => i.type === "criticalInjury" && i.flags?.[cid]?.hitId === key,
      ) ?? [];
    if (created.length)
      await actor.deleteEmbeddedDocuments(
        "Item",
        created.map((i) => i.id),
      );
    return true;
  });
}
export function hit(actor, attack, form, source, show) {
  return serial(actor.uuid, async () => {
    if (source && history(actor).some((e) => e.source === source && !e.undone))
      return false;
    const prepared = await plan(actor, attack, form);
    const { card, changes } = forecast(actor, prepared.attack, prepared.form);
    const event = {
      id: id(),
      ...(prepared.x?.marrow
        ? { balanceBefore: corgoState(actor).offBalance ?? null }
        : {}),
      ...(distanceShield(actor, prepared.form) ? { nearRound: round() } : {}),
      kind: "damage",
      source: source || "",
      title:
        card.name +
        " · −" +
        card.hpReduction +
        (card.rezReduction ? " " + t("rezShort") : " " + t("healthShort")),
      changes,
    };
    await update(actor, {
      ...patchChanges(actor, changes),
      ...(distanceShield(actor, prepared.form)
        ? { [key("near")]: round() }
        : {}),
      ...record(actor, event),
    });
    await onImpact(actor, prepared, card, event.id);
    await show({ ...card, actor, operation: event.id });
    return true;
  });
}
export async function damageRequest(q, { user } = {}) {
  if (
    !active() ||
    !user ||
    !/^Actor\.\w{16}$|^Scene\.\w{16}\.Token\.\w{16}\.Actor\.\w{16}$/.test(
      q.uuid,
    )
  )
    return false;
  const actor = await fromUuid(q.uuid);
  if (
    !actor?.testUserPermission(user, "OWNER") ||
    !["character", "mook", "blackIce", "demon"].includes(actor.type)
  )
    return false;
  if (q.undo) {
    const e = history(actor).find((x) => x.id === q.undo);
    if (e?.kind !== "damage" && !user.isGM) return false;
    return reverse(actor, q.undo);
  }
  const message = game.messages.get(q.source);
  if (
    !message ||
    (!user.isGM &&
      (message.blind ||
        (message.whisper?.length &&
          !message.whisper.includes(user.id) &&
          message.author?.id !== user.id)))
  )
    return false;
  const el = document.createElement("template");
  el.innerHTML = message.content;
  const ds = el.content.querySelector('[data-action="applyDamage"]')?.dataset;
  if (!ds) return false;
  const form = Object.fromEntries(
    [
      "useShield",
      "damageReductionRole",
      "damageReductionAE",
      "brainDamageReduction",
    ].map((k) => [k, q.form?.[k] === true]),
  );
  const { renderDamageApplicationCard } =
    await import("../chat/chat-card-renderers.js");
  const parsed = parseAttack(ds);
  const weapon = sourceOf(parsed);
  if (weapon && !weapon.actor?.testUserPermission(message.author, "OWNER"))
    delete parsed.weaponRef;
  return hit(actor, parsed, form, q.source, renderDamageApplicationCard);
}
export function parseAttack(ds) {
  const n = (k) => Math.min(99999, Math.max(0, parseInt(ds[k], 10) || 0));
  return {
    ...(ds.c93Weapon
      ? { weaponRef: ds.c93Weapon, tags: readTags(ds.c93Tags) }
      : {}),
    ...(ds.c93Bio === "true" ? { bio: true } : {}),
    damage: n("totalDamage"),
    bonusDamage: n("bonusDamage"),
    damageLethal: ds.damageLethal === "true",
    ammoVariety: ds.ammoVariety,
    location: ["head", "brain"].includes(ds.damageLocation)
      ? ds.damageLocation
      : "body",
    ablation: n("ablation"),
    ignoreArmorPercent: Math.min(
      100,
      Math.max(0, parseFloat(ds.ignoreArmorPercent) || 0),
    ),
    ignoreBelowSP: n("ignoreBelowSp"),
  };
}

function readTags(raw) {
  try {
    const list = JSON.parse(raw);
    if (
      Array.isArray(list) &&
      list.length <= 4 &&
      list.every((t) => typeof t === "string" && t.length <= 48)
    )
      return list;
  } catch {
    return undefined;
  }
  return undefined;
}
