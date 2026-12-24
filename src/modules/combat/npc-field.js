import { SYSTEM_ID as sys } from "../gm-console/core/util.js";
import { crosses, expired, levels } from "./npc-doctrine.js";

export function master() {
  return game.settings.get(sys, "npcMaster");
}
export function difficultyLevel() {
  const value = game.settings.get(sys, "npcDifficulty");
  return levels.includes(value) ? value : "normal";
}
export function stamp(c) {
  return {
    combat: c.id,
    end: c.round + 20,
    turn: c.turn,
    until: game.time.worldTime + 60,
  };
}
export function active(timer) {
  if (!timer) return false;
  return !expired(timer, game.combats?.get(timer.combat), game.time.worldTime);
}
export function conditions(actor, kind) {
  return Array.from(actor?.effects ?? []).filter((e) => {
    const data = e.flags?.[sys]?.npcCondition;
    return !e.disabled && data?.kind === kind && active(data);
  });
}
export function jammed(item) {
  if (
    !item?.actor ||
    !["weapon", "cyberware", "gear", "cyberdeck", "itemUpgrade"].includes(
      item.type,
    )
  )
    return false;
  const ids = conditions(item.actor, "emp").flatMap(
    (e) => e.flags[sys].npcCondition.ids,
  );
  for (const effect of item.actor.effects ?? []) {
    const hack = effect.flags?.[sys]?.quickhack2077;
    if (
      !effect.disabled &&
      !effect.isExpired &&
      hack?.disabledCyberwareIds?.length &&
      (!hack.timer || active(hack.timer))
    )
      ids.push(...hack.disabledCyberwareIds);
  }
  if (!ids.length) return false;
  const seen = new Set();
  function offline(it) {
    if (!it || seen.has(it.id)) return false;
    seen.add(it.id);
    if (ids.includes(it.id)) return true;
    return (it.system?.installedIn ?? []).some((id) =>
      offline(item.actor.items.get(id)),
    );
  }
  return offline(item);
}
const key = (i) => [i.name, i.img?.split("/").at(-1)].join(" ");
const equipped = (i) =>
  i.type === "cyberware"
    ? i.system.isInstalled
    : i.type === "itemUpgrade"
      ? i.system.isInstalled
      : i.system.equipped === "equipped";
const screened = /hardened[ _-]shield|защит[аы].{0,14}эми|экраниров/iu;
export function electronics(a) {
  const all = Array.from(a.items);
  const shield = all.filter((i) => equipped(i) && screened.test(key(i)));
  return all.filter((i) => {
    if (jammed(i) || screened.test(key(i))) return false;
    if (i.type === "cyberware") {
      if (!i.system.isInstalled) return false;
      // These foundational items only group options in the character sheet.
      if (
        i.system.isFoundational &&
        ["cyberwareExternal", "cyberwareInternal", "fashionware"].includes(
          i.system.type,
        )
      )
        return false;
      const parents = i.system.installedIn ?? [];
      return !shield.some((s) => {
        const roots = s.system.installedIn ?? [];
        return (
          roots.includes(i.id) ||
          roots.some((id) => id !== a.id && parents.includes(id)) ||
          (i.system.type === "cyberwareInternal" &&
            /internal|внутрен/i.test(key(s)))
        );
      });
    }
    if (i.type === "weapon")
      return (
        ["smart", "tech"].includes(i.system.weaponTechType) ||
        /smartgun|умн[а-я]+ оруж/iu.test(key(i))
      );
    if (i.type === "cyberdeck") return true;
    return (
      i.type === "gear" &&
      /agent|агент|радио|radio|computer|компьютер|camera|камера|сканер|scanner|телефон|phone|кибердек|cyberdeck|электрони|electronic|communication|headset|детектор|detector/iu.test(
        key(i),
      )
    );
  });
}
export function senses(a) {
  const items = Array.from(a.items).filter(
    (i) =>
      ["cyberware", "gear", "itemUpgrade"].includes(i.type) &&
      equipped(i) &&
      !jammed(i),
  );
  const has = (r) => items.some((i) => r.test(key(i)));
  return {
    optics: has(/low[ _-]light.*ir|infrared|инфракрасн|ик[ /-]ув|тепловизор/iu),
    eye: has(/anti[ _-]?dazzle|антиблик|фотован|защита от вспыш/iu),
    ear: has(/level[ _-]damp|автоуров|защитн.*наушник|подавител.*шум/iu),
  };
}
export function smokeZones(combat = game.combat) {
  return (combat?.getFlag(sys, "npcSmoke") ?? []).filter(active);
}
export function smokePenalty(zones, a, b, level, optics) {
  if (optics || !a || !b) return 0;
  return zones.some((z) => z.level === level && crosses(a, b, z)) ? -4 : 0;
}
export function smokeRoll(roll, actor, item, aim) {
  if (!globalThis.game?.combat || !item.system.isRanged) return;
  const zones = smokeZones();
  if (!zones.length) return;
  const from =
    aim?.from ??
    actor?.token ??
    game.combat.turns.find((c) => c.actor === actor)?.token;
  const to =
    aim?.to ?? game.user.targets?.first?.()?.document?.getMovementOrigin();
  if (!from || from.parent !== canvas.scene) return;
  const a = from.getMovementOrigin();
  const value = smokePenalty(
    zones,
    a,
    to ?? a,
    from._source.level,
    senses(actor).optics,
  );
  if (value)
    roll.addMod([
      {
        value,
        source: game.i18n.localize("CPR.global.ammo.type.smoke"),
        id: "npcSmoke",
      },
    ]);
}

export function metersPerPixel(grid = canvas.grid) {
  return (
    (grid.distance * (/^(ft|feet|фут)/i.test(grid.units ?? "") ? 0.3048 : 1)) /
    grid.size
  );
}
export function barriers() {
  return canvas.scene.walls
    .filter(
      (w) =>
        !w.door &&
        w.getFlag(sys, "npcCover") &&
        (!w.levels?.size || w.levels.has(canvas.level?.id)),
    )
    .map((w) => ({
      id: w.id,
      c: Array.from(w.c),
      ...w.getFlag(sys, "npcCover"),
    }));
}
