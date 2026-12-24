/**
 * Pure Cyberpunk 2077 (Cyberpunk: Edgerunners Mission Kit / 2070s) ruleset
 * definitions, Neuroport / Self-ICE telemetry, 11 CEMK Quickhacks, Power / Tech /
 * Smart weapon engineering helpers, and Immunoblocker calculations.
 *
 * Intentionally Foundry-free (with guarded reads for `game.settings`) so every
 * calculation is directly unit-testable in Tier-1 Vitest.
 */

export const ERA_MODES = Object.freeze({
  2077: "2077",
  2045: "2045",
});

export const WEAPON_TECH_TYPES = Object.freeze({
  standard: "standard",
  power: "power",
  tech: "tech",
  smart: "smart",
});

export const WEAPON_TECH_RULES = Object.freeze({
  standard: Object.freeze({}),
  power: Object.freeze({
    critBonusDelta: 5,
    ricochetPenalty: -4,
  }),
  tech: Object.freeze({
    chargedIgnoreArmorPercent: 50,
  }),
  smart: Object.freeze({
    attackBonus: 1,
    smartAmmoMissThreshold: 5,
    smartAmmoRerollBase: 14,
  }),
});

export const QUICKHACKS_2077_CATALOG = Object.freeze([
  {
    id: "impairMovement",
    tier: "simple",
    minRank: 1,
    dv: 6,
    icon: "fa-person-walking-dashed-line-arrow-right",
    directDamage: "",
    stealthOnly: false,
    nameKey: "CPR.cp2077.quickhacks.impairMovement.name",
    effectKey: "CPR.cp2077.quickhacks.impairMovement.effect",
  },
  {
    id: "sonicShock",
    tier: "simple",
    minRank: 1,
    dv: 6,
    icon: "fa-ear-deaf",
    directDamage: "",
    stealthOnly: false,
    nameKey: "CPR.cp2077.quickhacks.sonicShock.name",
    effectKey: "CPR.cp2077.quickhacks.sonicShock.effect",
  },
  {
    id: "overheat",
    tier: "standard",
    minRank: 2,
    dv: 8,
    icon: "fa-fire-flame-curved",
    directDamage: "4",
    stealthOnly: false,
    nameKey: "CPR.cp2077.quickhacks.overheat.name",
    effectKey: "CPR.cp2077.quickhacks.overheat.effect",
  },
  {
    id: "shortCircuit",
    tier: "standard",
    minRank: 2,
    dv: 8,
    icon: "fa-bolt-lightning",
    directDamage: "",
    stealthOnly: false,
    nameKey: "CPR.cp2077.quickhacks.shortCircuit.name",
    effectKey: "CPR.cp2077.quickhacks.shortCircuit.effect",
  },
  {
    id: "cyberwareMalfunction",
    tier: "difficult",
    minRank: 3,
    dv: 10,
    icon: "fa-microchip",
    directDamage: "",
    stealthOnly: false,
    nameKey: "CPR.cp2077.quickhacks.cyberwareMalfunction.name",
    effectKey: "CPR.cp2077.quickhacks.cyberwareMalfunction.effect",
  },
  {
    id: "lure",
    tier: "difficult",
    minRank: 3,
    dv: 10,
    icon: "fa-magnet",
    directDamage: "",
    stealthOnly: true,
    nameKey: "CPR.cp2077.quickhacks.lure.name",
    effectKey: "CPR.cp2077.quickhacks.lure.effect",
  },
  {
    id: "slow",
    tier: "difficult",
    minRank: 3,
    dv: 10,
    icon: "fa-hourglass-half",
    directDamage: "",
    stealthOnly: false,
    nameKey: "CPR.cp2077.quickhacks.slow.name",
    effectKey: "CPR.cp2077.quickhacks.slow.effect",
  },
  {
    id: "synapseBurnout",
    tier: "difficult",
    minRank: 3,
    dv: 10,
    icon: "fa-brain",
    directDamage: "3d6",
    stealthOnly: false,
    nameKey: "CPR.cp2077.quickhacks.synapseBurnout.name",
    effectKey: "CPR.cp2077.quickhacks.synapseBurnout.effect",
  },
  {
    id: "puppet",
    tier: "advanced",
    minRank: 4,
    dv: 12,
    icon: "fa-masks-theater",
    directDamage: "",
    stealthOnly: false,
    nameKey: "CPR.cp2077.quickhacks.puppet.name",
    effectKey: "CPR.cp2077.quickhacks.puppet.effect",
  },
  {
    id: "shardEject",
    tier: "advanced",
    minRank: 4,
    dv: 12,
    icon: "fa-sd-card",
    directDamage: "",
    stealthOnly: false,
    nameKey: "CPR.cp2077.quickhacks.shardEject.name",
    effectKey: "CPR.cp2077.quickhacks.shardEject.effect",
  },
  {
    id: "systemReset",
    tier: "advanced",
    minRank: 4,
    dv: 12,
    icon: "fa-power-off",
    directDamage: "",
    stealthOnly: false,
    nameKey: "CPR.cp2077.quickhacks.systemReset.name",
    effectKey: "CPR.cp2077.quickhacks.systemReset.effect",
  },
]);

/**
 * Read active world era mode (`"2077"` or `"2045"`). Defaults safely to `"2077"`
 * when running outside Foundry or before settings register.
 *
 * @returns {"2077"|"2045"}
 */
export function getWorldEraMode() {
  try {
    const sysId = globalThis.game?.system?.id || "cyberpunk-red-core";
    const mode = globalThis.game?.settings?.get?.(sysId, "eraMode");
    if (mode === "2045" || mode === "2077") return mode;
  } catch {
    // Setting not registered yet or running in headless unit tests.
  }
  return "2077";
}

/**
 * Convenience predicate for Cyberpunk 2077 (CEMK) era mode.
 *
 * @returns {boolean}
 */
export function isEra2077() {
  return getWorldEraMode() === "2077";
}

/**
 * Normalize a weapon's 2077 engineering classification (`standard` | `power` | `tech` | `smart`).
 *
 * @param {object} [weaponSystem]
 * @returns {"standard"|"power"|"tech"|"smart"}
 */
export function resolveWeaponTechType(weaponSystem) {
  const raw = String(weaponSystem?.weaponTechType || "standard").toLowerCase();
  if (raw in WEAPON_TECH_TYPES) return raw;
  return "standard";
}

/**
 * Compute official CEMK/RED Net Actions per turn from Netrunner Interface Rank.
 *
 * @param {number} interfaceRank
 * @returns {number}
 */
export function computeNetActionsForRank(interfaceRank) {
  const rank = Math.max(0, Number(interfaceRank) || 0);
  if (rank <= 0) return 0;
  if (rank <= 3) return 2;
  if (rank <= 6) return 3;
  if (rank <= 9) return 4;
  return 5;
}

/**
 * Compute Self-ICE Passwall Breach DV per official CEMK 2077 rules:
 *   0 Self-ICE -> Base Neuroport firewall (DV 6, 0 extra Passwalls)
 *   1 Self-ICE -> 1 Passwall, DV 6
 *   2 Self-ICE -> 2 Passwalls, DV 8
 *   3 Self-ICE -> 3 Passwalls, DV 10
 *
 * @param {number} selfIceCount
 * @returns {{ passwalls: number, breachDv: number }}
 */
export function computeSelfIceDefense(selfIceCount) {
  const count = Math.max(0, Math.min(3, Math.floor(Number(selfIceCount) || 0)));
  if (count === 0) return { passwalls: 0, breachDv: 6 };
  if (count === 1) return { passwalls: 1, breachDv: 6 };
  if (count === 2) return { passwalls: 2, breachDv: 8 };
  return { passwalls: 3, breachDv: 10 };
}

function getItemLabelForMatch(item) {
  const orig = item?.flags?.babele?.originalName || "";
  return `${orig} ${item?.name || ""}`.toLowerCase();
}

function isCyberwareInstalled(item) {
  return Boolean(item?.system?.isInstalledInActor ?? item?.system?.isInstalled);
}

/**
 * Inspect an actor's installed cyberware, cyberdecks, skills, and role ranks
 * to build their live 2077 Neuroport & Quickhacking tactical profile.
 *
 * @param {object} actor
 * @returns {object}
 */
export function computeNeuroportProfile(actor) {
  const sysId = globalThis.game?.system?.id || "cyberpunk-red-core";
  const cyberware = actor?.itemTypes?.cyberware ?? [];
  const roles = actor?.itemTypes?.role ?? [];
  const skills = actor?.itemTypes?.skill ?? [];
  const decks = actor?.itemTypes?.cyberdeck ?? [];

  let hasNeuroport = false;
  let hasDeckPort = false;
  let selfIceCount = 0;
  let megadriveCount = 0;

  // A disabled Self-ICE or MegaDrive stays installed but grants no benefit.
  const offline = new Set(
    Array.from(actor?.effects ?? []).flatMap((e) =>
      e.disabled || e.isExpired
        ? []
        : (e.flags?.[sysId]?.quickhack2077?.disabledCyberwareIds ?? []),
    ),
  );
  for (const cw of cyberware) {
    if (!isCyberwareInstalled(cw) || offline.has(cw.id ?? cw._id)) continue;
    const label = getItemLabelForMatch(cw);
    const flags = cw?.flags?.[sysId] ?? {};

    if (flags.isNeuroport2077 || /\bneuroport\b|нейропорт/i.test(label)) {
      if (
        flags.isNeuroportDeckPort ||
        /cyberdeck\s*port|порт.*кибердек|порт нейропорта/i.test(label)
      ) {
        hasDeckPort = true;
      } else {
        hasNeuroport = true;
      }
    } else if (
      flags.isNeuroportDeckPort ||
      /cyberdeck\s*port|порт.*кибердек/i.test(label)
    ) {
      hasDeckPort = true;
    }

    if (flags.isSelfIce2077 || /self[\s-]*ice|интра[\s-]*л[её]д/i.test(label)) {
      selfIceCount += 1;
    }

    if (flags.isMegadrive2077 || /\bmegadrive\b|мегадиск/i.test(label)) {
      megadriveCount += 1;
    }
  }

  // Installing a Neuroport Cyberdeck Port implies a Neuroport exists.
  if (hasDeckPort) hasNeuroport = true;

  let interfaceRank = 0;
  let netRoleId = actor?.system?.roleInfo?.activeNetRole || "";
  for (const role of roles) {
    const mainAbility = String(
      role?.system?.mainRoleAbility || "",
    ).toLowerCase();
    const roleLabel = getItemLabelForMatch(role);
    const isNetrunner =
      mainAbility === "interface" ||
      /netrunner|нетраннер|интерфейс/i.test(`${mainAbility} ${roleLabel}`);
    if (isNetrunner) {
      const rRank = Number(role?.system?.rank) || 0;
      if (rRank > interfaceRank) {
        interfaceRank = rRank;
        netRoleId = role.id ?? role._id ?? netRoleId;
      }
    }
  }
  // Fallback to actor's explicitly selected activeNetRole (e.g. non-EN/RU custom role).
  if (interfaceRank === 0 && netRoleId) {
    const activeRole = roles.find(
      (r) => (r.id ?? r._id) === netRoleId || r.name === netRoleId,
    );
    if (activeRole) {
      interfaceRank = Number(activeRole?.system?.rank) || 0;
    }
  }

  const equippedDeck =
    decks.find((d) => d?.system?.equipped === "equipped") ?? null;
  const hasCyberdeck = Boolean(
    actor?.hasItemTypeEquipped?.("cyberdeck") || equippedDeck,
  );
  const programs = actor?.itemTypes?.program ?? [];
  const deckInstalledIds = new Set(
    equippedDeck?.system?.installedItems?.list ?? [],
  );
  const equippedBlackIce = programs
    .filter((p) => {
      if (p?.system?.class !== "blackice") return false;
      const pid = p.id ?? p._id;
      return deckInstalledIds.size > 0
        ? deckInstalledIds.has(pid)
        : Boolean(p?.system?.isInstalled || p?.system?.isRezzed);
    })
    .map((p) => ({
      id: p.id ?? p._id ?? "",
      name: p.name || "Black ICE",
      atk: Number(p.system?.atk) || 6,
      def: Number(p.system?.def) || 4,
      spd: Number(p.system?.spd) || 4,
      rez: Number(p.system?.rez?.value ?? p.system?.rez?.max) || 10,
      damage: p.system?.damage?.blackIce || p.system?.damage?.standard || "2d6",
    }));

  const willValue = Number(actor?.system?.stats?.will?.value) || 0;
  const localizedConc = String(
    globalThis.game?.i18n?.localize?.(
      "CPR.global.itemType.skill.concentration",
    ) || "",
  ).toLowerCase();
  const concentrationSkill = skills.find((s) => {
    const label = getItemLabelForMatch(s);
    return (
      /\bconcentration\b|концентрация/i.test(label) ||
      (localizedConc &&
        localizedConc !== "cpr.global.itemtype.skill.concentration" &&
        label.includes(localizedConc))
    );
  });
  const concentrationLevel = Number(concentrationSkill?.system?.level) || 0;

  const selfIce = computeSelfIceDefense(selfIceCount);
  const netActions = computeNetActionsForRank(interfaceRank);
  const quickhackRange = hasDeckPort ? 50 : 6;
  const netArchRange = hasDeckPort ? 20 : 6;

  return {
    hasNeuroport,
    hasDeckPort,
    selfIceCount: Math.min(3, selfIceCount),
    megadriveCount,
    passwalls: selfIce.passwalls,
    firewallDv: selfIce.breachDv,
    interfaceRank,
    netRoleId,
    netActions,
    quickhackRange,
    netArchRange,
    autoBypassBaseFirewall: interfaceRank >= 3,
    hasCyberdeck,
    equippedDeckName: equippedDeck?.name || "",
    equippedBlackIce,
    hasBlackIce: equippedBlackIce.length > 0,
    canQuickhack: interfaceRank > 0 && hasCyberdeck,
    willValue,
    concentrationLevel,
    ejectTotalBase: willValue + concentrationLevel,
    quickhacks: QUICKHACKS_2077_CATALOG.map((qh) => ({
      ...qh,
      unlocked: interfaceRank >= qh.minRank,
    })),
  };
}

/**
 * Pure CEMK Immunoblocker calculation:
 * Restores `rollTotal` (2d6) Humanity clamped to `maxHumanity`, and derives
 * updated current EMP (`Math.floor(clampedHumanity / 10)`).
 *
 * @param {{ currentHumanity: number, maxHumanity: number, rollTotal: number }} params
 * @returns {{ newHumanity: number, restored: number, newEmp: number }}
 */
export function computeImmunoblockerRestore({
  currentHumanity,
  maxHumanity,
  rollTotal,
}) {
  const cur = Number(currentHumanity) || 0;
  const max = Math.max(0, Number(maxHumanity) || 0);
  const roll = Math.max(0, Number(rollTotal) || 0);
  const newHumanity = cur >= max ? cur : Math.min(max, cur + roll);
  const restored = Math.max(0, newHumanity - cur);
  const newEmp = Math.floor(newHumanity / 10);
  return { newHumanity, restored, newEmp };
}

/**
 * Build a schema-valid Cyberpunk 2077 Gen-3 Neuroport cyberware document ready
 * for automatic free installation on newly created 2077 characters.
 *
 * @param {string} [sysId="cyberpunk-red-core"]
 * @param {string} [lang="en"]
 * @returns {object}
 */
export function buildNeuroportStarterItem(
  sysId = "cyberpunk-red-core",
  lang = "en",
) {
  const isRu = String(lang || "")
    .toLowerCase()
    .startsWith("ru");
  return {
    name: isRu ? "Нейропорт (Поколение 3)" : "Neuroport (Gen 3)",
    type: "cyberware",
    img: `systems/${sysId}/icons/compendium/cyberware/neural_link.svg`,
    flags: {
      [sysId]: {
        isNeuroport2077: true,
      },
    },
    system: {
      description: {
        value: isRu
          ? "<p><strong>Нейропорт (Cyberpunk 2077 / CEMK)</strong> — стандартный бесплатный нейроинтерфейс 2070-х (0 eb, 0 ПЧ). Включает Нейролинк (5 слотов), Голофон, Биомонитор, Вирту, HUD, 2 слота щепок и Личный порт. Открывает цель для Скриптов нетраннера; защищается установками Интра-ЛЁД (Self-ICE).</p>"
          : "<p><strong>Neuroport (Cyberpunk 2077 / CEMK)</strong> — ubiquitous Gen-3 neural interface standard in the 2070s (0 eb, 0 HL). Integrates Neural Link (5 slots), Holophone, Biomonitor, Virtuality, HUD, 2 Chipware Sockets, and Personal Link. Makes the bearer targetable by Quickhacks; protected via Self-ICE.</p>",
      },
      type: "neuralWare",
      isFoundational: true,
      core: false,
      isWeapon: false,
      size: 0,
      humanityLoss: { static: 0, roll: "0" },
      price: { market: 0 },
      installLocation: "clinic",
      installedItems: {
        allowed: true,
        allowedTypes: ["cyberware", "itemUpgrade"],
        slots: 5,
        list: [],
      },
    },
  };
}
