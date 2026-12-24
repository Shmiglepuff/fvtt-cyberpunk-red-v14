import {
  QUICKHACKS_2077_CATALOG,
  computeNetActionsForRank,
  computeNeuroportProfile,
  computeSelfIceDefense,
} from "../../system/era-2077.js";

/**
 * Pure Cyberpunk 2077 / Edgerunners Mission Kit Netrunning Engine.
 * Intentionally Foundry-free so every rule, permission guard, floor layout,
 * roll outcome, lockout window, and cyberware filter is unit-testable in Vitest.
 */

export const LOCKOUT_DURATION_SECONDS = 3600; // 60 minutes

export const NET_CONNECTION_STATUS = Object.freeze({
  OFFLINE: "OFFLINE",
  STEALTH: "STEALTH",
  DETECTED: "DETECTED",
  LOCKED: "LOCKED",
});

export const QUICKHACK_META_BY_ID = Object.freeze({
  impairMovement: Object.freeze({
    fx: "slow",
    durationRounds: 20,
    durationSeconds: 60,
    tagRu: "СКО -1 (20р)",
    tagEn: "MOVE -1 (20r)",
    moveDelta: -1,
    rollExtra: null,
  }),
  sonicShock: Object.freeze({
    fx: "sonic",
    durationRounds: 20,
    durationSeconds: 60,
    tagRu: "Повреждение Уха (20р)",
    tagEn: "Damaged Ear (20r)",
    isSonicShock: true,
    rollExtra: null,
  }),
  overheat: Object.freeze({
    fx: "fire",
    durationRounds: 20,
    durationSeconds: 60,
    tagRu: "Горит: 4 ПЗ/ход",
    tagEn: "Burning: 4 HP/turn",
    isFire: true,
    rollExtra: null,
  }),
  shortCircuit: Object.freeze({
    fx: "sparks",
    durationRounds: 20,
    durationSeconds: 60,
    tagRu: "Откл. 3 импланта (20р)",
    tagEn: "3 Cyberware Offline (20r)",
    disablesCyberwareCount: 3,
    gmChoosesCyberware: true,
    rollExtra: null,
  }),
  cyberwareMalfunction: Object.freeze({
    fx: "sparks",
    durationRounds: 20,
    durationSeconds: 60,
    tagRu: "Сбой 1 импланта (20р)",
    tagEn: "1 Cyberware Offline (20r)",
    disablesCyberwareCount: 1,
    gmChoosesCyberware: false,
    rollExtra: null,
  }),
  lure: Object.freeze({
    fx: "lure",
    durationRounds: 1,
    durationSeconds: 3,
    tagRu: "Приманка (Скрытно)",
    tagEn: "Lure (Stealth)",
    stealthOnly: true,
    alertsOnSuccess: false,
    rollExtra: null,
  }),
  slow: Object.freeze({
    fx: "slow",
    durationRounds: 20,
    durationSeconds: 60,
    tagRu: "СКО -1d6 (20р)",
    tagEn: "MOVE -1d6 (20r)",
    rollExtra: Object.freeze({
      formula: "1d6",
      dice: 1,
      sides: 6,
      kind: "slowMove",
    }),
  }),
  synapseBurnout: Object.freeze({
    fx: "lightning",
    durationRounds: 0,
    durationSeconds: 0,
    tagRu: "3d6 ПЗ (игнор брони)",
    tagEn: "3d6 HP (bypass SP)",
    rollExtra: Object.freeze({
      formula: "3d6",
      dice: 3,
      sides: 6,
      kind: "directDamage",
    }),
  }),
  puppet: Object.freeze({
    fx: "puppet",
    durationRounds: 1,
    durationSeconds: 3,
    tagRu: "Кукла (1 ход)",
    tagEn: "Puppet (1 turn)",
    isPuppet: true,
    rollExtra: null,
  }),
  shardEject: Object.freeze({
    fx: "eject",
    durationRounds: 0,
    durationSeconds: 0,
    tagRu: "Извлечение Щепки",
    tagEn: "Shard Ejected",
    isShardEject: true,
    rollExtra: null,
  }),
  systemReset: Object.freeze({
    fx: "reset",
    durationRounds: 20,
    durationSeconds: 60,
    tagRu: "Без сознания (20р)",
    tagEn: "Unconscious (20r)",
    isKO: true,
    rollExtra: null,
  }),
});

export const NETRUNNING_QUICKHACKS = Object.freeze(
  QUICKHACKS_2077_CATALOG.map((entry) => {
    const meta = QUICKHACK_META_BY_ID[entry.id] ?? {};
    return Object.freeze({
      ...entry,
      ...meta,
      alertsOnSuccess: meta.alertsOnSuccess !== false,
    });
  }),
);

export const NETRUNNING_ARCH_PRESETS = Object.freeze({
  basic: Object.freeze({
    id: "basic",
    labelRu: "Базовый",
    labelEn: "Basic",
    intraIceCount: 0,
    hasBlackIce: false,
  }),
  ice1: Object.freeze({
    id: "ice1",
    labelRu: "1 Интра-ЛЁД",
    labelEn: "1 Self-ICE",
    intraIceCount: 1,
    hasBlackIce: false,
  }),
  ice2: Object.freeze({
    id: "ice2",
    labelRu: "2 Интра-ЛЁД",
    labelEn: "2 Self-ICE",
    intraIceCount: 2,
    hasBlackIce: false,
  }),
  deck: Object.freeze({
    id: "deck",
    labelRu: "Подкл. Дека",
    labelEn: "Linked Deck",
    intraIceCount: 0,
    hasBlackIce: true,
  }),
  ice1_deck: Object.freeze({
    id: "ice1_deck",
    labelRu: "1 Интра-ЛЁД + Дека",
    labelEn: "1 Self-ICE + Deck",
    intraIceCount: 1,
    hasBlackIce: true,
  }),
  ice2_deck: Object.freeze({
    id: "ice2_deck",
    labelRu: "2 Интра-ЛЁД + Дека",
    labelEn: "2 Self-ICE + Deck",
    intraIceCount: 2,
    hasBlackIce: true,
  }),
});

export const NETRUNNING_GM_PRESETS = Object.freeze([
  Object.freeze({
    id: "gonk_clean",
    labelRu: "Гонк без льда",
    labelEn: "Gonk (No ICE)",
    nameRu: "Гонк «Тигриных Когтей»",
    nameEn: "Tyger Claw Gonk",
    role: "gonk",
    hp: 25,
    will: 4,
    conc: 1,
    intraIce: 0,
    blackIce: false,
    preset: "basic",
  }),
  Object.freeze({
    id: "ncpd_1ice",
    labelRu: "Охранник (1 Интра-ЛЁД)",
    labelEn: "Guard (1 Self-ICE)",
    nameRu: "Охранник NCPD",
    nameEn: "NCPD Officer",
    role: "gonk",
    hp: 30,
    will: 5,
    conc: 2,
    intraIce: 1,
    blackIce: false,
    preset: "ice1",
  }),
  Object.freeze({
    id: "corpo_2ice",
    labelRu: "Корпорат (2 Интра-Льда)",
    labelEn: "Corpo (2 Self-ICE)",
    nameRu: "Оперативник Arasaka",
    nameEn: "Arasaka Operative",
    role: "corpo",
    hp: 35,
    will: 6,
    conc: 4,
    intraIce: 2,
    blackIce: false,
    preset: "ice2",
  }),
  Object.freeze({
    id: "elite_3ice",
    labelRu: "Элита (3 Интра-Льда)",
    labelEn: "Elite (3 Self-ICE)",
    nameRu: "Элитный Соло Arasaka",
    nameEn: "Arasaka Elite Solo",
    role: "corpo",
    hp: 45,
    will: 7,
    conc: 5,
    intraIce: 3,
    blackIce: false,
    preset: "custom",
  }),
  Object.freeze({
    id: "netrunner_hellhound",
    labelRu: "Вражеский Нетраннер + Гончая",
    labelEn: "Hostile Netrunner + Hellhound",
    nameRu: "Вражеский Нетраннер",
    nameEn: "Hostile Netrunner",
    role: "netrunner",
    hp: 30,
    will: 7,
    conc: 6,
    intraIce: 2,
    blackIce: true,
    preset: "ice2_deck",
  }),
]);

/**
 * Strict permission guard: Netrunning 2070s Deck is accessible ONLY to:
 *  - a GM, OR
 *  - the owner of a Netrunner character (Interface Rank >= 1).
 *
 * Non-owners (including Observers) and non-Netrunner players are denied.
 *
 * @param {object|null} actor
 * @param {object|null} user
 * @returns {boolean}
 */
export function canAccessNetrunningDeck(actor, user) {
  if (!actor || !user) return false;
  if (user.isGM) return true;
  if (!actor.isOwner) return false;
  const profile = computeNeuroportProfile(actor);
  return profile.interfaceRank > 0;
}

/**
 * Compute effective NET Actions per turn factoring in Interface Rank,
 * Direct Personal Link connection (+1), and 2+ installed MegaDrives (+1 on direct link).
 *
 * @param {{ interfaceRank: number, directConnection?: boolean, megadriveCount?: number }} params
 * @returns {number}
 */
export function computeEffectiveNetActions({
  interfaceRank,
  directConnection = false,
  megadriveCount = 0,
}) {
  const base = computeNetActionsForRank(interfaceRank);
  if (base <= 0) return 0;
  let total = base;
  if (directConnection) {
    total += 1;
    if (Number(megadriveCount) >= 2) {
      total += 1;
    }
  }
  return total;
}

/**
 * Build Neuroport NET Architecture floor stack per CEMK page 27-28 rules.
 * Supports official preset layouts (including `ice2_deck` where Black ICE sits
 * between Passwall 1 and Passwall 2) as well as real borrowed Cyberdeck Black ICE.
 *
 * @param {{
 *   intraIceCount?: number,
 *   hasBlackIce?: boolean,
 *   blackIceList?: Array<{ id?: string, name?: string, atk?: number, damage?: string }>,
 *   preset?: string,
 *   breachedIds?: string[],
 * }} config
 * @returns {Array<object>}
 */
export function buildNeuroportFloors({
  intraIceCount = 0,
  hasBlackIce = false,
  blackIceList = [],
  preset = "custom",
  breachedIds = [],
} = {}) {
  const count = Math.max(
    0,
    Math.min(3, Math.floor(Number(intraIceCount) || 0)),
  );
  const { breachDv } = computeSelfIceDefense(count);
  const breachedSet = new Set(breachedIds);
  const iceEntries =
    blackIceList.length > 0
      ? blackIceList
      : hasBlackIce
        ? [
            {
              id: "bi_hellhound",
              name: "Адская Гончая",
              nameEn: "Hellhound",
              atk: 6,
              damage: "2d6",
            },
          ]
        : [];

  const makePasswall = (id, idx) => ({
    id,
    idx,
    type: "passwall",
    dv: breachDv,
    breached: breachedSet.has(id),
  });

  const makeBlackIce = (bi, idx) => ({
    id: bi.id || `bi_${idx}`,
    idx,
    type: "black_ice",
    name: bi.name || "Hellhound",
    atk: Number(bi.atk) || 6,
    damage: bi.damage || "2d6",
    dv: null,
    breached: false,
  });

  const makeControl = () => ({
    id: "control_holophone",
    type: "control",
    dv: 10,
    breached: false,
  });

  const floors = [];

  if (preset === "ice2_deck" && count === 2 && iceEntries.length === 1) {
    // Official CEMK diagram: Passwall (8) -> Black ICE -> Passwall (8) -> Control Node (10)
    floors.push(makePasswall("pw_1", 1));
    floors.push(makeBlackIce(iceEntries[0], 1));
    floors.push(makePasswall("pw_2", 2));
    floors.push(makeControl());
    return floors;
  }

  if (preset === "ice1_deck" && count === 1 && iceEntries.length === 1) {
    // Official CEMK diagram: Black ICE -> Passwall (6) -> Control Node (10)
    floors.push(makeBlackIce(iceEntries[0], 1));
    floors.push(makePasswall("pw_1", 1));
    floors.push(makeControl());
    return floors;
  }

  // General layout: Borrowed Black ICE(s) -> Self-ICE Passwalls -> Holophone Control Node
  iceEntries.forEach((bi, idx) => {
    floors.push(makeBlackIce(bi, idx + 1));
  });
  for (let i = 1; i <= count; i += 1) {
    floors.push(makePasswall(`pw_${i}`, i));
  }
  floors.push(makeControl());
  return floors;
}

/**
 * Normalize a 1d10 CEMK roll (single explode on 10, single fumble on 1).
 *
 * @param {number} first
 * @param {number|null} [second=null]
 * @returns {{ first: number, second: number|null, total: number, type: "normal"|"crit"|"fumble" }}
 */
export function resolveD10RollData(first, second = null) {
  const f = Math.max(1, Math.min(10, Math.floor(Number(first) || 1)));
  if (f === 10 && second !== null && second !== undefined) {
    const s = Math.max(1, Math.min(10, Math.floor(Number(second) || 1)));
    return { first: f, second: s, total: 10 + s, type: "crit" };
  }
  if (f === 1 && second !== null && second !== undefined) {
    const s = Math.max(1, Math.min(10, Math.floor(Number(second) || 1)));
    return { first: f, second: s, total: 1 - s, type: "fumble" };
  }
  return { first: f, second: null, total: f, type: "normal" };
}

/**
 * Evaluate Jack-In per CEMK 2070s rules:
 * 1. Interface Rank 1-2 must first beat Base Neuroport Firewall DV 6 (failure does not alert target).
 * 2. Interface Rank 3+ auto-bypasses base firewall.
 * 3. Contested check `Interface + 1d10 + luck + mod` vs `Target WILL + 1d10`:
 *    - Netrunner STILL connects on failure, but target is alerted!
 *    - Direct Personal Link (on awake target) and hostile Netrunner targets always alert.
 *
 * @param {object} params
 * @returns {object}
 */
export function evaluateJackIn({
  interfaceRank,
  luckSpent = 0,
  firewallLuckSpent = null,
  stealthLuckSpent = null,
  checkMod = 0,
  firewallRollTotal = null,
  atkRollTotal,
  defWill,
  defRollTotal,
  directConnection = false,
  targetIsNetrunner = false,
  targetUnconscious = false,
}) {
  const rank = Number(interfaceRank) || 0;
  const autoBypassFirewall = rank >= 3;
  // Never double-apply the same Luck points to both Firewall and Stealth checks.
  const fwLuck =
    firewallLuckSpent !== null
      ? Number(firewallLuckSpent) || 0
      : !autoBypassFirewall
        ? Number(luckSpent) || 0
        : 0;
  const stLuck =
    stealthLuckSpent !== null
      ? Number(stealthLuckSpent) || 0
      : autoBypassFirewall
        ? Number(luckSpent) || 0
        : 0;

  if (!autoBypassFirewall && firewallRollTotal !== null) {
    const fwTotal = rank + firewallRollTotal + fwLuck + checkMod;
    if (fwTotal <= 6) {
      return {
        connected: false,
        firewallBlocked: true,
        firewallTotal: fwTotal,
        status: NET_CONNECTION_STATUS.OFFLINE,
        atkTotal: fwTotal,
        defTotal: 6,
      };
    }
  }

  const atkTotal = rank + atkRollTotal + stLuck + checkMod;
  const defTotal = (Number(defWill) || 0) + defRollTotal;
  const stealthRollWon = atkTotal > defTotal;
  const awakeDirect = directConnection && !targetUnconscious;
  const alerted = targetIsNetrunner || awakeDirect || !stealthRollWon;

  return {
    connected: true,
    firewallBlocked: false,
    autoBypassFirewall,
    firewallLuckUsed: fwLuck,
    stealthLuckUsed: stLuck,
    atkTotal,
    defTotal,
    stealth: !alerted,
    status: alerted
      ? NET_CONNECTION_STATUS.DETECTED
      : NET_CONNECTION_STATUS.STEALTH,
  };
}

/**
 * Evaluate Passwall Breach or Quickhack Check (official rule: must strictly beat DV `>`).
 *
 * @param {{ interfaceRank: number, rollTotal: number, luckSpent?: number, checkMod?: number, dv: number }} params
 * @returns {{ total: number, dv: number, success: boolean }}
 */
export function evaluateInterfaceCheck({
  interfaceRank,
  rollTotal,
  luckSpent = 0,
  checkMod = 0,
  dv,
}) {
  const total =
    (Number(interfaceRank) || 0) +
    (Number(rollTotal) || 0) +
    (Number(luckSpent) || 0) +
    (Number(checkMod) || 0);
  return {
    total,
    dv: Number(dv) || 0,
    success: total > (Number(dv) || 0),
  };
}

/**
 * Evaluate target Eject countermeasure:
 * `Target (WILL + Concentration + 1d10)` vs `Netrunner (Interface + 1d10 + mod)`.
 * Target must strictly beat Netrunner to force an Unsafe Jack Out (60 min lockout).
 *
 * @param {object} params
 * @returns {{ targetTotal: number, runnerTotal: number, ejected: boolean }}
 */
export function evaluateEjectAttempt({
  targetWill,
  targetConc,
  targetRollTotal,
  runnerInterface,
  runnerRollTotal,
  runnerMod = 0,
}) {
  const targetTotal =
    (Number(targetWill) || 0) +
    (Number(targetConc) || 0) +
    (Number(targetRollTotal) || 0);
  const runnerTotal =
    (Number(runnerInterface) || 0) +
    (Number(runnerRollTotal) || 0) +
    (Number(runnerMod) || 0);
  return {
    targetTotal,
    runnerTotal,
    ejected: targetTotal > runnerTotal,
  };
}

/**
 * Check whether a target lockout timestamp is still active against current worldTime.
 *
 * @param {number|null|undefined} lockedUntilWorldTime
 * @param {number} currentWorldTime
 * @returns {boolean}
 */
export function isTargetLockedOut(lockedUntilWorldTime, currentWorldTime) {
  if (!Number.isFinite(lockedUntilWorldTime) || lockedUntilWorldTime <= 0) {
    return false;
  }
  return currentWorldTime < lockedUntilWorldTime;
}

/**
 * Remaining minutes of a 60-minute Neuroport lockout.
 *
 * @param {number|null|undefined} lockedUntilWorldTime
 * @param {number} currentWorldTime
 * @returns {number}
 */
export function getLockoutRemainingMinutes(
  lockedUntilWorldTime,
  currentWorldTime,
) {
  if (!isTargetLockedOut(lockedUntilWorldTime, currentWorldTime)) return 0;
  return Math.max(1, Math.ceil((lockedUntilWorldTime - currentWorldTime) / 60));
}

function getCyberwareLabel(item) {
  const orig = item?.flags?.babele?.originalName || "";
  return `${orig} ${item?.name || ""}`.toLowerCase();
}

function isInstalledCyberwareItem(item) {
  if (!item || item.type !== "cyberware") return false;
  if (item.system?.core) return false;
  return Boolean(item.system?.isInstalledInActor ?? item.system?.isInstalled);
}

function isNeuroportOrDeckPort(item) {
  const label = getCyberwareLabel(item);
  const sysFlags = item?.flags?.["cyberpunk-red-core"] ?? {};
  return Boolean(
    sysFlags.isNeuroport2077 ||
    sysFlags.isNeuroportDeckPort ||
    /\bneuroport\b|нейропорт|cyberdeck\s*port|порт.*кибердек/i.test(label),
  );
}

function isProtectedCoreForShortCircuit(item) {
  if (isNeuroportOrDeckPort(item)) return true;
  if (!item.system?.isFoundational) return false;
  const cwType = String(item.system?.type || "");
  if (
    ["cyberArm", "cyberLeg", "cyberEye", "cyberAudioSuite"].includes(cwType)
  ) {
    return true;
  }
  const label = getCyberwareLabel(item);
  return /\bcyberarm\b|\bcyberleg\b|\bcybereye\b|cyberaudio|киберрук|киберног|киберглаз|кибераудио/i.test(
    label,
  );
}

/**
 * Filter valid target cyberware for **Short Circuit (DV 8)**:
 * Excludes foundational Cyberarms, Cyberlegs, Cybereyes, Cyberaudio, Neuroport,
 * and Neuroport Cyberdeck Port, while ALLOWING their options (e.g. Mantis Blades,
 * Low Light/IR/UV) and all other cyberware.
 *
 * @param {object} actor
 * @returns {Array<{ id: string, name: string, type: string, isLimb: boolean }>}
 */
export function filterShortCircuitCandidates(actor) {
  const items = actor?.itemTypes?.cyberware ?? [];
  return items
    .filter(
      (cw) =>
        isInstalledCyberwareItem(cw) && !isProtectedCoreForShortCircuit(cw),
    )
    .map((cw) => ({
      id: cw.id ?? cw._id ?? "",
      name: cw.name || "Cyberware",
      type: String(cw.system?.type || "other"),
      isLimb: false,
    }));
}

/**
 * Filter valid target cyberware for **Cyberware Malfunction (DV 10)**:
 * Netrunner chooses 1 implant (except Neuroport / Neuroport Cyberdeck Port).
 * Disabling a foundational implant cascades to all installed child options, and
 * disabling a Cyberarm / Cyberleg inflicts Broken Arm / Broken Leg effects.
 *
 * @param {object} actor
 * @returns {Array<{ id: string, name: string, type: string, limbKind: "arm"|"leg"|null, childIds: string[], childNames: string[] }>}
 */
export function filterMalfunctionCandidates(actor) {
  const items = actor?.itemTypes?.cyberware ?? [];
  const byId = new Map(items.map((cw) => [cw.id ?? cw._id, cw]));

  return items
    .filter((cw) => isInstalledCyberwareItem(cw) && !isNeuroportOrDeckPort(cw))
    .map((cw) => {
      const cwType = String(cw.system?.type || "other");
      const isFoundational = Boolean(cw.system?.isFoundational);
      let limbKind = null;
      if (isFoundational && cwType === "cyberArm") limbKind = "arm";
      if (isFoundational && cwType === "cyberLeg") limbKind = "leg";
      const childIds = (cw.system?.installedItems?.list ?? []).filter((cid) =>
        byId.has(cid),
      );
      const childNames = childIds.map((cid) => byId.get(cid)?.name || cid);
      return {
        id: cw.id ?? cw._id ?? "",
        name: cw.name || "Cyberware",
        type: cwType,
        limbKind,
        childIds,
        childNames,
      };
    });
}

/**
 * Find installed chipware / shards eligible for **Shard Ejection (DV 12)**.
 *
 * @param {object} actor
 * @returns {Array<{ id: string, name: string, itemType: string }>}
 */
export function findTargetShards(actor) {
  const cyberware = actor?.itemTypes?.cyberware ?? [];
  const gear = actor?.itemTypes?.gear ?? [];
  const results = [];

  for (const cw of cyberware) {
    if (!isInstalledCyberwareItem(cw)) continue;
    const label = getCyberwareLabel(cw);
    if (
      cw.system?.type === "chipware" ||
      /chipware|skill\s*chip|memory\s*chip|shard|щепк|чип\s*навык/i.test(label)
    ) {
      results.push({
        id: cw.id ?? cw._id ?? "",
        name: cw.name || "Shard",
        itemType: "cyberware",
      });
    }
  }

  for (const g of gear) {
    const label = getCyberwareLabel(g);
    if (/memory\s*chip|\bshard\b|щепк/i.test(label)) {
      results.push({
        id: g.id ?? g._id ?? "",
        name: g.name || "Memory Shard",
        itemType: "gear",
      });
    }
  }

  return results;
}

/**
 * Build an exportable JSON snapshot of the Netrunner's current 2070s session.
 *
 * @param {object} sessionState
 * @param {object|null} activeTarget
 * @returns {string}
 */
export function exportNetrunningSessionJSON(sessionState, activeTarget) {
  return JSON.stringify(
    {
      system: "cyberpunk-red-core",
      era: "2077-cemk",
      module: "cpr-netrunning-deck-v14",
      netrunner: {
        actorId: sessionState.actorId,
        callsign: sessionState.callsign,
        interfaceRank: sessionState.interfaceRank,
        netActions: `${sessionState.netActions}/${sessionState.maxNetActions}`,
        luckPool: `${sessionState.luckCurrent}/${sessionState.luckMax}`,
        directConnection: Boolean(sessionState.directConnection),
        megadriveCount: sessionState.megadriveCount ?? 0,
        quickhackRange: sessionState.quickhackRange ?? 50,
      },
      activeTarget: activeTarget
        ? {
            id: activeTarget.id,
            name: activeTarget.name,
            isVirtual: Boolean(activeTarget.isVirtual),
            distanceMeters: activeTarget.distanceMeters ?? null,
            hp: `${activeTarget.hp}/${activeTarget.maxHp}`,
            will: activeTarget.will,
            conc: activeTarget.conc,
            intraIceCount: activeTarget.intraIce,
            hasBlackIce: activeTarget.blackIce,
            status: activeTarget.status,
            floors: activeTarget.floors,
            activeEffects: activeTarget.effects,
            holophoneHijacked: Boolean(activeTarget.holophoneHijacked),
            virusPlanted: Boolean(activeTarget.virusPlanted),
          }
        : null,
    },
    null,
    2,
  );
}
