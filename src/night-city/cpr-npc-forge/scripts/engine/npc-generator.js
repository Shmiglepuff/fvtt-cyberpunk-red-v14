/**
 * Corebook-accurate Cyberpunk RED + 2077 Procedural NPC Generator & Blueprint Hydrator.
 */

import {
  ARCHETYPES,
  ARCHETYPE_MAP,
  computeCorebookDerived,
  FACTION_MAP,
  LIFEPATH_TABLES,
  SKILLS_CATALOG,
  STAT_KEYS,
  THREAT_TIER_MAP,
} from "../data/corebook-rules.js";
import { clamp, createRng, pickOne, randInt } from "./utils.js";

function armorByTier(tierId, archetypeId) {
  if (archetypeId === "cyberpsycho") {
    return { body: "Subdermal Armor", head: "Subdermal Armor", sp: 11 };
  }
  if (archetypeId === "fixer" || archetypeId === "ripperdoc" || archetypeId === "exec") {
    return tierId === "miniboss" || tierId === "boss"
      ? { body: "Light Armorjack (Body)", head: "Light Armorjack (Head)", sp: 11 }
      : { body: "Kevlar® (Body)", head: "Kevlar® (Head)", sp: 7 };
  }
  switch (tierId) {
    case "mook":
      return { body: "Kevlar® (Body)", head: "Kevlar® (Head)", sp: 7 };
    case "hardened":
    case "lieutenant":
      return { body: "Light Armorjack (Body)", head: "Light Armorjack (Head)", sp: 11 };
    case "miniboss":
      return { body: "Medium Armorjack (Body)", head: "Medium Armorjack (Head)", sp: 12 };
    case "boss":
      return { body: "Heavy Armorjack (Body)", head: "Heavy Armorjack (Head)", sp: 13 };
    default:
      return { body: "Light Armorjack (Body)", head: "Light Armorjack (Head)", sp: 11 };
  }
}

/**
 * Compute sorted top skill bases (STAT + Skill Level) for instant GM readability.
 */
export function computeTopSkillBases(stats, skills = {}, limit = 8) {
  const rows = [];
  for (const [key, level] of Object.entries(skills || {})) {
    const def = SKILLS_CATALOG[key];
    if (!def || !Number.isFinite(Number(level)) || Number(level) <= 0) continue;
    const statVal = Number(stats[def.stat] ?? 5);
    rows.push({
      key,
      stat: def.stat,
      en: def.en,
      ru: def.ru,
      level: Number(level),
      base: statVal + Number(level),
    });
  }
  rows.sort((a, b) => b.base - a.base || b.level - a.level);
  return rows.slice(0, limit);
}

/**
 * Hydrate a static Pregen (or generated blueprint) with exact Corebook derived metrics
 * and formatted Skill Bases ready for UI preview & Foundry Actor spawning.
 */
export function hydrateNpcBlueprint(raw) {
  const derived = computeCorebookDerived(raw.stats, raw.cyberwareHL || 0);
  const statsWithCurrentEmp = {
    ...raw.stats,
    emp: raw.stats.emp !== undefined ? raw.stats.emp : derived.empCurrent,
    empMax: raw.stats.empMax ?? raw.stats.emp ?? derived.empMax,
  };
  const topSkills = computeTopSkillBases(statsWithCurrentEmp, raw.skills, 8);
  const tier = THREAT_TIER_MAP[raw.tier] || THREAT_TIER_MAP.mook;
  const faction = FACTION_MAP[raw.faction] || FACTION_MAP.street;

  return {
    ...raw,
    stats: statsWithCurrentEmp,
    derived,
    topSkills,
    tierMeta: tier,
    factionMeta: faction,
  };
}

/**
 * Procedurally generate a Corebook-legal Cyberpunk RED / 2077 NPC blueprint for any purpose.
 */
export function generateCorebookNpc({
  archetypeId = "trooper",
  factionId = "street",
  tierId = "hardened",
  era = "2077",
  sheetType = "auto",
  customName = "",
  includeLifepath = true,
  seed = null,
} = {}) {
  const rng = createRng(seed);
  const arch = ARCHETYPE_MAP[archetypeId] || ARCHETYPES[0];
  const tier = THREAT_TIER_MAP[tierId] || THREAT_TIER_MAP.hardened;
  const faction = FACTION_MAP[factionId] || FACTION_MAP.street;

  // 1. Roll Corebook-balanced STAT array based on Tier + Archetype priority
  const stats = {};
  for (const k of STAT_KEYS) {
    let base = tier.statSpread.dump;
    if (arch.primaryStats.includes(k)) base = tier.statSpread.primary;
    else if (arch.secondaryStats.includes(k)) base = tier.statSpread.secondary;

    // Small organic variance (-1 .. +1) clamped strictly to Cyberpunk RED human limits (2..8)
    const jitter = rng() < 0.28 ? -1 : rng() > 0.72 ? 1 : 0;
    const maxCap = k === "body" && (arch.id === "cyberpsycho" || (arch.id === "heavy" && tier.id === "boss")) ? 12 : 8;
    stats[k] = clamp(base + jitter, 2, maxCap);
  }

  // Enforce iconic Corebook rules:
  // - Bosses & cyber-ninjas/snipers/MaxTac get REF 8 (bullet dodge)
  if (
    tier.id === "boss" ||
    tier.id === "miniboss" ||
    arch.id === "blade" ||
    arch.id === "sniper" ||
    faction.id === "maxtac"
  ) {
    stats.ref = Math.max(stats.ref, 8);
  }
  // - Linear Frame cyberpsycho/heavy bosses get BODY 12
  if (arch.id === "cyberpsycho" || (arch.id === "heavy" && (tier.id === "miniboss" || tier.id === "boss"))) {
    stats.body = 12;
  }
  // - Mooks have LUCK 0 per Corebook p. 412; named characters/lieutenants get modest LUCK
  stats.luck = tier.id === "mook" || tier.id === "hardened" ? 0 : randInt(2, 6, rng);

  // Cyberware scaling by Tier
  const cwScale = tier.id === "mook" ? 0.5 : tier.id === "hardened" ? 0.8 : tier.id === "lieutenant" ? 1 : 1.3;
  const cyberwareList =
    tier.id === "mook"
      ? (arch.cyberware || []).slice(0, 1)
      : tier.id === "hardened"
        ? (arch.cyberware || []).slice(0, 2)
        : [...(arch.cyberware || [])];
  if (era === "2077" && !cyberwareList.includes("Biomonitor") && tier.id !== "mook") {
    cyberwareList.push("Biomonitor");
  }
  const cyberwareHL = Math.round((arch.cyberwareHL || 0) * cwScale);
  stats.empMax = clamp(stats.emp, 3, 8);
  const derivedPre = computeCorebookDerived(stats, cyberwareHL);
  stats.emp = arch.id === "cyberpsycho" ? 0 : derivedPre.empCurrent;

  // 2. Compute Skills so Primary Combat/Role Base matches Corebook Tier target (10/12/14/15/17)
  const skills = {};
  for (const skKey of arch.primarySkills) {
    const def = SKILLS_CATALOG[skKey];
    if (!def) continue;
    const statVal = stats[def.stat] || 5;
    const target = tier.combatBase + (rng() > 0.7 ? 1 : 0);
    skills[skKey] = clamp(target - statVal, 2, 10);
  }
  for (const skKey of arch.secondarySkills) {
    const def = SKILLS_CATALOG[skKey];
    if (!def) continue;
    const statVal = stats[def.stat] || 5;
    const target = tier.secondaryBase + (rng() > 0.7 ? 1 : 0);
    skills[skKey] = clamp(target - statVal, 2, 8);
  }

  // 3. Equipment & Weapons (Corebook RED vs 2077 CEMK + Quality scaling by Tier)
  const baseWeapons = era === "2077" ? arch.weapons2077 : arch.weaponsCore;
  const weapons = (baseWeapons || ["Heavy Pistol"]).map((w, idx) => {
    if (idx === 0 && tier.id === "mook" && faction.id === "scavs") return `${w} (Poor)`;
    if (idx === 0 && (tier.id === "boss" || tier.id === "miniboss")) return `${w} (Excellent)`;
    return w;
  });

  const armor = armorByTier(tier.id, arch.id);
  const roleRank =
    arch.roleName === "Netrunner"
      ? Math.max(4, tier.roleRank)
      : arch.purpose === "social"
        ? Math.max(3, tier.roleRank)
        : tier.roleRank;

  // 4. Identity & Lifepath
  const first = pickOne(LIFEPATH_TABLES.firstNamesRu, rng);
  const last = pickOne(LIFEPATH_TABLES.surnamesRu, rng);
  const callsign = pickOne(LIFEPATH_TABLES.callsignsRu, rng);
  const generatedName =
    customName.trim() ||
    (tier.id === "mook" || tier.id === "hardened"
      ? `${arch.ru.split(" / ")[0]} «${callsign}» (${faction.tag})`
      : `${first} «${callsign}» ${last}`);

  const lootEb = Math.round(randInt(tier.ebMin, tier.ebMax, rng) / 10) * 10;
  const pocketItem = pickOne(LIFEPATH_TABLES.pocketLootRu, rng);

  const blueprint = {
    id: `gen-${arch.id}-${faction.id}-${tier.id}-${Math.floor(rng() * 1e6)}`,
    isGenerated: true,
    nameRu: generatedName,
    nameEn: generatedName,
    source: `Кузница НПС (${era === "2077" ? "2077 CEMK" : "RED 2045"})`,
    faction: faction.id,
    tier: tier.id,
    purpose: arch.purpose,
    sheetType: sheetType === "auto" ? tier.sheetType : sheetType,
    role: arch.roleName,
    roleRank,
    stats,
    cyberwareHL,
    armor,
    skills,
    weapons,
    cyberware: cyberwareList,
    gear: [...(arch.gear || ["Agent"])],
    drugs: tier.id === "mook" ? [] : [...(arch.drugs || [])],
    programs: [...(arch.programs || [])],
    lootEb,
    pocketLootRu: pocketItem,
    appearanceRu: includeLifepath ? pickOne(LIFEPATH_TABLES.appearancesRu, rng) : "",
    quirkRu: includeLifepath ? pickOne(LIFEPATH_TABLES.quirksRu, rng) : "",
    motivationRu: includeLifepath ? pickOne(LIFEPATH_TABLES.motivationsRu, rng) : "",
    hookRu: includeLifepath ? pickOne(LIFEPATH_TABLES.hooksRu, rng) : "",
    tacticsRu: buildTacticalSummary(arch, tier, stats, armor, roleRank),
  };

  return hydrateNpcBlueprint(blueprint);
}

function buildTacticalSummary(arch, tier, stats, armor, roleRank) {
  const notes = [];
  if (stats.ref >= 8) notes.push("REF 8 — умеет уклоняться от пуль!");
  if (stats.body >= 11) notes.push("ТЕЛ 12 — рукопашный удар наносит 4d6 урона.");
  if (arch.roleName === "Netrunner") notes.push(`Интерфейс ${roleRank} — атакует деки и перехватывает камеры/турели.`);
  if (arch.purpose === "social") notes.push(`Социальный специалист (${arch.roleName} ${roleRank}): избегает прямого боя, решает через связи, деньги и охрану.`);
  if (arch.id === "sniper") notes.push("Держит дальнюю дистанцию (50+ м) и работает из скрытности.");
  if (arch.id === "blade") notes.push("Сближается рывком, рубит броню в ближнем бою (SP пополам).");
  if (!notes.length) notes.push(`Типовой боец уровня «${tier.ru}» (SP ${armor.sp}): держит укрытия и поддерживает отряд.`);
  return notes.join(" ");
}
