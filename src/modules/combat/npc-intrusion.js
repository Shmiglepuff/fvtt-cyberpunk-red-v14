import { SYSTEM_ID as sys, esc } from "../gm-console/core/util.js";
import { computeNeuroportProfile, isEra2077 } from "../system/era-2077.js";
import { spendEjectAction } from "../apps/netrunning/site-service.js";
import Deck from "../apps/netrunning/cpr-netrunning-deck.js";
import { buildScannedTargets } from "../apps/netrunning/netrunning-scanner.js";
import {
  filterMalfunctionCandidates,
  filterShortCircuitCandidates,
  NET_CONNECTION_STATUS as status,
} from "../apps/netrunning/netrunning-engine.js";
import { available, eligible } from "./npc-board.js";
import { active, jammed } from "./npc-field.js";
import { intrusionStep, scriptFor, exposedIce } from "./npc-network.js";
import { label as t } from "./npc-labels.js";

export const netState = (a) => a.getFlag(sys, "netrunning2070") ?? {};
export function runnerProfile(actor) {
  const profile = computeNeuroportProfile(actor);
  if (!profile.canQuickhack || netState(actor).directConnection) return null;
  const deck = actor.itemTypes.cyberdeck.find(
    (i) => i.system.equipped === "equipped",
  );
  return deck && !jammed(deck) ? profile : null;
}
export function deckStatus(actor) {
  const profile = runnerProfile(actor);
  if (!profile)
    return computeNeuroportProfile(actor).interfaceRank ? t("netNoDeck") : "";
  return (
    "IF " +
    profile.interfaceRank +
    " · " +
    (netState(actor).netActions ?? profile.netActions) +
    "/" +
    profile.netActions +
    " " +
    t("netAction") +
    " · " +
    profile.quickhackRange +
    " " +
    t("meter")
  );
}
export function quickOptions(c, options, profile, enemies) {
  if (!isEra2077() || !(options.hacks || options.disrupt)) return [];
  const targets = buildScannedTargets({
    runnerActor: c.actor,
    runnerProfile: profile,
    sysId: sys,
    worldTime: game.time.worldTime,
    persistedConnections: netState(c.actor).connections,
    isGM: true,
  });
  const result = [];
  for (const enemy of enemies) {
    const target = targets.find((t) => t.tokenId === enemy.token.id);
    if (!target || target.distanceMeters === null || target.isDirectConnection)
      continue;
    const op = intrusionStep(target);
    if (!op) continue;
    const actor = enemy.token.actor;
    const online = (i) => !jammed(actor.items.get(i.id));
    const choice = scriptFor(
      profile.interfaceRank,
      options,
      target,
      options.disrupt ? filterShortCircuitCandidates(actor).filter(online) : [],
      options.disrupt ? filterMalfunctionCandidates(actor).filter(online) : [],
    );
    if (!choice) continue;
    const label = game.i18n.localize(choice.script.nameKey);
    result.push({
      op,
      quick: true,
      label,
      key: target.id,
      ...choice,
      enemy,
      score: choice.priority + enemy.priority + (op === "jack" ? 0 : 16),
      point: enemy.p,
      range: profile.quickhackRange,
      reachable: target.inRange && target.hasLoS,
    });
  }
  return result;
}

// Use an unrendered instance. No shared UI state, manual dice, luck or modal prompts.
function automation(actor, id) {
  const deck = new Deck({ actor });
  deck.npc = true;
  deck.activeTargetId = id;
  deck.audio.enabled = false;
  return deck;
}
export async function playIntrusion(c, choice, guard, reacted) {
  const deck = automation(c.actor, choice.key);
  try {
    const target = deck._buildViewModel().activeTarget;
    if (
      target?.id !== choice.key ||
      !target.hasLoS ||
      !target.inRange ||
      intrusionStep(target) !== choice.op
    )
      throw Error(t("pauseReason"));
    // The defender rolls with the same deck command the GM uses manually.
    // Once per ICE per target per director turn, even on repeated failed breaches.
    const defend = async (current) => {
      if (current?.id !== choice.key) return;
      for (const ice of exposedIce(current)) {
        const key = choice.key + "/" + ice.id;
        if (reacted.has(key)) continue;
        guard();
        reacted.add(key);
        await deck._handleGmBlackIceAttack(ice.id);
        guard();
      }
    };
    await defend(target);
    guard();
    if (choice.op === "jack") await deck._handleJackIn();
    else if (choice.op === "breach") await deck._handleBreach();
    else await deck._handleQuickhack(choice.script.id, choice.selection);
    if (choice.op !== "script")
      await defend(deck._buildViewModel().activeTarget);
  } finally {
    deck.audio.destroy();
  }
}
const query = sys + ".npcEject";
const pending = new Set();
function link(runner, target) {
  const conn = netState(runner.actor).connections?.["tok:" + target.tokenId];
  return (
    conn?.status === status.DETECTED && conn.npcCombat === target.parent.id
  );
}
function turnKey(combat) {
  return combat.id + "-" + combat.round + "-" + combat.combatant.id;
}
async function eject({ combatId, runnerId, victimId, turn }, user) {
  const combat = game.combat,
    victim = combat?.combatant,
    runner = combat?.combatants.get(runnerId);
  if (
    game.user !== game.users.activeGM ||
    !user?.active ||
    !combat?.started ||
    combat.id !== combatId ||
    !available(victim) ||
    !victim.actor.testUserPermission(user, "OWNER") ||
    victim.id !== victimId ||
    !available(runner) ||
    !eligible(runner) ||
    !link(runner, victim) ||
    !runner.getFlag(sys, "npcNet") ||
    turnKey(combat) !== turn ||
    pending.has(turn) ||
    victim.getFlag(sys, "npcEjectedTurn") === turn
  )
    return false;
  pending.add(turn);
  const deck = automation(runner.actor, "tok:" + victim.tokenId);
  try {
    if (deck._buildViewModel().activeTarget?.tokenId !== victim.tokenId)
      return false;
    if (
      !(await spendEjectAction(
        victim,
        turn,
        () => available(runner) && available(victim) && link(runner, victim),
      ))
    )
      return false;
    await deck._handleGmEject();
    return true;
  } finally {
    pending.delete(turn);
    deck.audio.destroy();
  }
}
export function registerIntrusions() {
  CONFIG.queries[query] = (q, { user } = {}) => eject(q, user);
  const endLinks = async (c) => {
    if (
      game.user !== game.users.activeGM ||
      !c.actor ||
      !c.getFlag(sys, "npcNet")
    )
      return;
    const patch = {};
    for (const [id, conn] of Object.entries(
      netState(c.actor).connections ?? {},
    )) {
      if (
        conn.npcCombat !== c.parent.id ||
        ![status.DETECTED, status.STEALTH].includes(conn.status)
      )
        continue;
      const path = "flags." + sys + ".netrunning2070.connections." + id;
      patch[path + ".status"] = status.OFFLINE;
      patch[path + ".breachedIds"] = [];
      patch[path + ".quickhackUsedThisTurn"] = false;
    }
    if (Object.keys(patch).length) await c.actor.update(patch);
  };
  Hooks.on("deleteCombat", (c) => {
    for (const r of c.combatants) endLinks(r).catch(console.warn);
  });
  Hooks.on("deleteCombatant", (c) => endLinks(c).catch(console.warn));
  Hooks.on("updateCombatant", (c) => {
    if (c.defeated) endLinks(c).catch(console.warn);
  });
  Hooks.on("updateActor", (a) => {
    if (a.system.derivedStats?.hp?.value <= 0 || a.statuses.has("dead")) {
      const r = game.combat?.combatants.find((c) => c.actor?.uuid === a.uuid);
      if (r) endLinks(r).catch(console.warn);
    }
  });
  // Offer a counter only on the victim's own turn and validate it again on the active GM.
  Hooks.on("updateCombat", (combat, change) => {
    const victim = combat.combatant;
    if (
      !("round" in change || "turn" in change) ||
      !combat.started ||
      !available(victim) ||
      !victim.actor.isOwner ||
      (game.user.isGM &&
        victim.actor.hasPlayerOwner &&
        game.users.some(
          (u) =>
            u.active && !u.isGM && victim.actor.testUserPermission(u, "OWNER"),
        ))
    )
      return;
    const turn = turnKey(combat);
    const runners = combat.combatants.filter(
      (r) =>
        available(r) &&
        eligible(r) &&
        r.getFlag(sys, "npcNet") &&
        link(r, victim),
    );
    if (!runners.length || victim.getFlag(sys, "npcEjectedTurn") === turn)
      return;
    const buttons = runners.map((r) => ({
      action: r.id,
      label: t("netEject") + " · " + esc(r.token.name),
      callback: async () => {
        const q = {
          combatId: combat.id,
          runnerId: r.id,
          victimId: victim.id,
          turn,
        };
        const gm = game.users.activeGM;
        const ok =
          gm === game.user
            ? await eject(q, game.user)
            : await gm?.query(query, q);
        if (!ok) ui.notifications.warn(t("netCounter"));
      },
    }));
    const dialog = new foundry.applications.api.DialogV2({
      window: { title: victim.token.name + " · " + t("netOps") },
      position: { width: 480 },
      content:
        '<div style="border-left:3px solid #ff3659;padding:5px 12px;line-height:1.45"><strong style="color:#ff627a"><i class="fa-solid fa-triangle-exclamation"></i> ' +
        t("netAlert") +
        "</strong><p>" +
        t("netCost") +
        '</p><small style="color:#60dfed">' +
        t("netTest") +
        "</small></div>",
      buttons: [
        ...buttons,
        { action: "cancel", label: t("netSkip"), default: true },
      ],
    });
    const close = () => {
      if (!combat.started || !combat.combatant || turn !== turnKey(combat))
        dialog.close();
    };
    const h = Hooks.on("updateCombat", close);
    const end = Hooks.on("deleteCombat", (closed) => {
      if (closed.id === combat.id) dialog.close();
    });
    dialog.addEventListener(
      "close",
      () => {
        Hooks.off("updateCombat", h);
        Hooks.off("deleteCombat", end);
      },
      { once: true },
    );
    dialog.render({ force: true });
  });
  const clean = async () => {
    if (game.user !== game.users.activeGM) return;
    const actors = new Set([
      ...game.actors,
      ...(canvas.tokens?.placeables ?? []).map((t) => t.actor).filter(Boolean),
    ]);
    for (const actor of actors) {
      const stale = actor.effects.filter((e) => {
        const timer = e.flags?.[sys]?.quickhack2077?.timer;
        return timer && !active(timer);
      });
      if (stale.length)
        await actor.deleteEmbeddedDocuments(
          "ActiveEffect",
          stale.map((e) => e.id),
        );
    }
  };
  const expire = foundry.utils.debounce(
    () => clean().catch(console.error),
    100,
  );
  Hooks.on("updateWorldTime", expire);
  Hooks.on("updateCombat", (_, delta) => {
    if ("round" in delta || "turn" in delta) expire();
  });
  Hooks.on("canvasReady", expire);
}
