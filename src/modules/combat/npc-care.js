import { drug as sixDrug, gear as sixGear } from "../automation/rules.js";
import { SYSTEM_ID as sys } from "../gm-console/core/util.js";
import { skillName } from "../apps/netrunning/site-turret.js";
import { active, jammed } from "./npc-field.js";
import { supportChoices, kindOf, switches } from "./npc-triage.js";

export const installed = (item) =>
  Boolean(item?.system?.isInstalledInActor ?? item?.system?.isInstalled) &&
  !jammed(item);
export const careState = (a) => a.flags?.[sys]?.npcCare ?? {};
export const therapy = (e) => e.flags?.[sys]?.npcTherapy;
export function currentTherapy(timer) {
  return (
    timer && (timer.combat ? active(timer) : timer.until > game.time.worldTime)
  );
}
// Some packs ship Berserk switched on as a situational bonus even on a
// loose item. Only its timed activation grants relief to an AI combatant.
// A separate Pain Editor or manual bonus remains effective.
export function passiveRelief(actor) {
  if (!(actor.bonuses?.hasPainSuppression > 0)) return false;
  if (
    !actor.itemTypes?.cyberware?.some((i) => kindOf(i) === "berserk") ||
    actor.hasPlayerOwner
  )
    return true;
  const c =
    actor.token?.combatant ??
    globalThis.game?.combat?.combatants?.find((u) => u.actor === actor);
  const role = c?.getFlag(sys, "npcRole") ?? c?.token?.getFlag(sys, "npcRole");
  if ((!role || role === "manual") && !careState(actor).berserk) return true;
  return Array.from(actor.allApplicableEffects()).some(
    (e) =>
      !e.disabled &&
      !e.isSuppressed &&
      kindOf(e.parent) !== "berserk" &&
      e.system?.changes?.some(
        (m) => m.key === "bonuses.hasPainSuppression" && Number(m.value) > 0,
      ),
  );
}
export function relief(actor, mortal = false) {
  for (const effect of actor.effects ?? []) {
    const info = therapy(effect);
    if (!info || effect.disabled || !currentTherapy(info)) continue;
    if (info.kind === "berserk" && installed(actor.items.get(info.source)))
      return true;
    if (!mortal && ["stim", "lace"].includes(info.kind)) return true;
  }
  return false;
}
const matches = (item, re) =>
  re.test([item.name, item.img?.split("/").at(-1)].join(" "));
export function blockedReason(c) {
  if (c && !c.defeated && !c.isDefeated && !c.actor?.statuses?.has("dead")) {
    if (c.actor?.system?.derivedStats?.hp?.value <= 0) return "deathCheck";
    if (recovering(c.actor)) return "outCold";
  }
  return "blocked";
}
export function recovering(actor) {
  return (
    actor?.system?.derivedStats?.hp?.value > 0 &&
    actor.statuses.has("unconscious") &&
    actor.effects.some(
      (e) =>
        !e.disabled &&
        therapy(e)?.kind === "outCold" &&
        currentTherapy(therapy(e)),
    )
  );
}
export function supplies(actor) {
  const cw = (actor.itemTypes.cyberware ?? []).filter(installed);
  const items = (actor.itemTypes.gear ?? []).filter(
    (i) => (i.system.amount ?? 1) > 0 && !jammed(i),
  );
  const drugs = (actor.itemTypes.drug ?? []).filter((i) => i.system.amount > 0);
  const findDrug = (k) => drugs.find((i) => kindOf(i) === k);
  const implants = (k) => cw.find((i) => kindOf(i) === k);
  const medtech = (actor.itemTypes.role ?? []).some(
    (i) =>
      i.system.rank > 0 &&
      (matches(i, /medtech|медтех/iu) ||
        /^(medicine|медицина)$/iu.test(i.system.mainRoleAbility)),
  );
  const injector = [...items, ...cw].some(
    (i) =>
      matches(
        i,
        /air[ _-]?hypo|аэрогипо|аэрогиподерм|пневмошприц|инъектор|эйрхипо/iu,
      ) && !matches(i, /autoinjector|автоинъектор/iu),
  );
  const bag = items.some((i) =>
    matches(
      i,
      /medtech[ _-]?bag|medical kit|сумка медтех|медицинск.*сумк|аптечк/iu,
    ),
  );
  const state = careState(actor),
    now = game.time.worldTime;
  const armor = (actor.itemTypes.armor ?? []).find(
    (i) =>
      i.system.equipped === "equipped" &&
      matches(
        i,
        /subdermal[ _-]?armor|skin[ _-]?weave|подкожн.*брон|кожн.*плетен/iu,
      ) &&
      (i.system.bodyLocation?.ablation > 0 ||
        i.system.headLocation?.ablation > 0),
  );
  const techniques = ["firstAid", "paramedic"]
    .map((skill) => ({
      skill,
      level: actor.getSkillLevel(skillName(actor, skill)),
    }))
    .sort((a, b) => b.level - a.level);
  const { skill, level } = techniques[0];
  return {
    skill,
    bag,
    base:
      actor.getStat("tech") + level + actor.getWoundStateMods() - (bag ? 0 : 2),
    medtech,
    injector,
    stim: findDrug("stim"),
    speedheal: findDrug("speedheal"),
    lace: findDrug("lace"),
    berserk: !(state.berserk > now) && implants("berserk"),
    matrix: armor && !(state.repair > now) && implants("matrix"),
    armor: armor?.id,
  };
}

export function careOptions(c, allies, options) {
  if (!options?.enabled || !switches.some((k) => options[k])) return [];
  const provider = supplies(c.actor);
  const patients = [c, ...(options.firstAid ? allies : [])].map((u) => {
    const a = u.actor,
      stats = a.system.derivedStats;
    const state = careState(a);
    const previous = c.getFlag(sys, "npcAidAttempts")?.[u.id];
    const hp = stats.hp.value;
    const now = game.time.worldTime;
    return {
      id: u.id,
      self: u === c,
      p: u.token.getMovementOrigin(u.token._source),
      hp,
      max: stats.hp.max,
      body: a.getStat("body"),
      will: a.getStat("will"),
      humanity: stats.humanity?.value ?? 0,
      stable: !!state.stable && hp > 0,
      attempted: previous?.hp === hp && previous.base >= provider.base,
      usedHeal: state.speedheal > now || sixDrug(a, "Speedheal")?.cool > now,
      usedStim: state.stim > now || sixDrug(a, "Stim")?.cool > now,
      booster: sixGear(a, 95),
      addiction: Array.from(a.allApplicableEffects()).some(
        (e) =>
          !e.disabled &&
          (e.flags?.[sys]?.npcAddiction ||
            matches(e, /black[ _-]?lace.*addiction|зависим.*кружев/iu)),
      ),
      relief: a.getWoundStateMods() === 0,
      unconscious: a.statuses.has("unconscious"),
    };
  });
  return supportChoices(provider, patients, options);
}

// Speedware affects a new initiative roll, never an already sorted turn order.
export function speedware(actor) {
  const now = game.time.worldTime;
  const timer = careState(actor).speed;
  const devices = (actor.itemTypes.cyberware ?? []).filter(
    (i) => kindOf(i) === "speed",
  );
  const ready = devices.filter(installed);
  const device =
    timer?.until > now
      ? ready.find((i) => i.id === timer.source)
      : timer?.next > now
        ? null
        : ready.sort((a, b) => bonus(b) - bonus(a))[0];
  return {
    device,
    devices,
    value: device ? bonus(device) : 0,
    running: timer?.until > now,
  };
}
function bonus(i) {
  const native = Array.from(i.effects ?? [])
    .flatMap((e) => e.system?.changes ?? [])
    .find((m) => m.key === "bonuses.initiative");
  return Number(native?.value) || (/falcon|сокол/iu.test(i.name) ? 4 : 3);
}
