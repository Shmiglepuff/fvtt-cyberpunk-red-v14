import { feature } from "../../night-city/registry.js";
/**
 * Full-featured Corebook-accurate NPC & Squad Generator for GM Console 2.0:
 *  - Tab 1: Procedural NPC Constructor (13 archetypes × 17 factions × 5 threat tiers × 2077/2045)
 *           with live editable STATs, exact HP/SW/SP/Humanity/Bullet-Dodge preview, top-8 skill bases,
 *           real compendium Weapons/Armor/Cyberware/Gear/Drugs/Programs & native Foundry v14 spawner.
 *  - Tab 2: 12 Canonical Night City Quick Presets (1-click preview or instant spawn).
 *  - Tab 3: Auto-Balanced Squad Generator (party size × difficulty × faction -> 1-click scene + combat spawn).
 */

import {
  CSS_ROOT,
  SYSTEM_ID,
  TEMPLATE_BASE,
  esc,
  formatEb,
  normName,
  partyActors,
  refuse,
} from "../core/util.js";
import { postSimpleCard } from "../core/cards.js";
import { callAppAction } from "../core/app-registry.js";
import { getWorldEraMode } from "../../system/era-2077.js";
import {
  NPC_ARCHETYPES,
  NPC_FACTIONS,
  NPC_QUICK_PRESETS,
  NPC_SKILLS_MAP,
  NPC_STAT_KEYS,
  NPC_STAT_LABELS,
  NPC_THREAT_TIERS,
  buildSquadPlan,
  generateCprNpc,
  hydrateNpcBlueprint,
} from "../npc-generator-data.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export const NPC_FORGE_APP_ID = `${SYSTEM_ID}-npc-forge`;

const COMPENDIUM_PRIORITY = Object.freeze({
  weapon: [
    `${SYSTEM_ID}.core_weapons`,
    `${SYSTEM_ID}.cp2077_weapons`,
    `${SYSTEM_ID}.black-chrome_weapons`,
    `${SYSTEM_ID}.dlc_weapons`,
  ],
  armor: [
    `${SYSTEM_ID}.core_armor`,
    `${SYSTEM_ID}.cp2077_gear`,
    `${SYSTEM_ID}.black-chrome_armor`,
    `${SYSTEM_ID}.dlc_armor`,
  ],
  cyberware: [
    `${SYSTEM_ID}.core_cyberware`,
    `${SYSTEM_ID}.cp2077_cyberware`,
    `${SYSTEM_ID}.black-chrome_cyberware`,
    `${SYSTEM_ID}.dlc_cyberware`,
  ],
  gear: [
    `${SYSTEM_ID}.core_gear`,
    `${SYSTEM_ID}.cp2077_gear`,
    `${SYSTEM_ID}.black-chrome_gear`,
    `${SYSTEM_ID}.dlc_gear`,
  ],
  drug: [
    `${SYSTEM_ID}.core_drugs`,
    `${SYSTEM_ID}.cp2077_gear`,
    `${SYSTEM_ID}.dlc_consumables`,
  ],
  program: [`${SYSTEM_ID}.core_programs`],
  role: [`${SYSTEM_ID}.core_roles`],
});

const packIndexCache = new Map();

function looseNameKey(str) {
  return normName(str)
    .replace(/[®™©∑β]/g, "")
    .replace(/[^a-zа-я0-9]+/gi, " ")
    .trim();
}

async function getCachedPackIndex(packId) {
  if (packIndexCache.has(packId)) return packIndexCache.get(packId);
  const pack = game.packs?.get(packId);
  if (!pack) return null;
  try {
    const idx = await pack.getIndex({
      fields: ["name", "flags.babele.originalName", "originalName", "type"],
    });
    const wrap = { pack, idx };
    packIndexCache.set(packId, wrap);
    return wrap;
  } catch {
    return null;
  }
}

async function resolveCompendiumItem(itemName, category) {
  const queryExact = normName(itemName);
  if (!queryExact) return null;
  const packIds = COMPENDIUM_PRIORITY[category] ?? [];
  const qualityMatch = /\((poor|excellent)\)/i.exec(itemName);
  const strippedRaw = qualityMatch
    ? itemName.replace(/\((poor|excellent)\)/i, "").trim()
    : "";
  const queryStripped = strippedRaw ? normName(strippedRaw) : "";
  const queryLoose = looseNameKey(itemName);
  const queryStrippedLoose = strippedRaw ? looseNameKey(strippedRaw) : "";

  const passes = [
    { target: queryExact, loose: false, stripped: false },
    { target: queryLoose, loose: true, stripped: false },
    ...(queryStripped
      ? [
          { target: queryStripped, loose: false, stripped: true },
          { target: queryStrippedLoose, loose: true, stripped: true },
        ]
      : []),
  ];

  for (const pass of passes) {
    if (!pass.target) continue;
    for (const packId of packIds) {
      const wrap = await getCachedPackIndex(packId);
      if (!wrap) continue;
      for (const entry of wrap.idx) {
        const candidates = [
          entry.flags?.babele?.originalName,
          entry.originalName,
          entry.name,
        ].filter(Boolean);
        const matched = candidates.some((c) =>
          pass.loose
            ? looseNameKey(c) === pass.target
            : normName(c) === pass.target,
        );
        if (matched) {
          try {
            const doc = await wrap.pack.getDocument(entry._id);
            if (!doc) continue;
            const obj = doc.toObject();
            delete obj._id;
            if (pass.stripped && qualityMatch && obj.system) {
              obj.system.quality = qualityMatch[1].toLowerCase();
            }
            return obj;
          } catch {
            // Try next pack
          }
        }
      }
    }
  }
  return null;
}

function buildFallbackArmor(name, sp, isHead) {
  return {
    name,
    type: "armor",
    system: {
      isBodyLocation: !isHead,
      isHeadLocation: Boolean(isHead),
      isShield: false,
      bodyLocation: { sp: isHead ? 0 : sp, ablation: 0 },
      headLocation: { sp: isHead ? sp : 0, ablation: 0 },
      equipped: "equipped",
    },
  };
}

function buildFallbackWeapon(name) {
  const low = String(name || "").toLowerCase();
  const isMelee = /melee|knife|bat|ripper|wolver|mono|katana|chainsaw/.test(
    low,
  );
  const isRifle = /rifle|shotgun|flamethrower|grenade|rocket/.test(low);
  let damage = "2d6";
  if (/very heavy|assault|sniper|shotgun/.test(low)) damage = "5d6";
  else if (/heavy/.test(low)) damage = "3d6";
  const magMax = isMelee ? 0 : isRifle ? 25 : 12;

  return {
    name,
    type: "weapon",
    system: {
      weaponSkill: isMelee
        ? "Melee Weapon"
        : isRifle
          ? "Shoulder Arms"
          : "Handgun",
      damage,
      rof: isMelee || /heavy pistol|medium/.test(low) ? 2 : 1,
      isRanged: !isMelee,
      magazine: { value: magMax, max: magMax },
      equipped: "equipped",
    },
  };
}

function buildFallbackRole(roleName, rank) {
  return {
    name: roleName || "Solo",
    type: "role",
    system: {
      mainRoleAbility: roleName || "Solo",
      rank: Math.max(1, Number(rank) || 1),
    },
  };
}

function ensureWeaponLoaded(wDoc) {
  if (!wDoc?.system) return wDoc;
  const doc = wDoc;
  doc.system.equipped = "equipped";
  if (doc.system.isRanged && doc.system.magazine) {
    const maxMag = Number(doc.system.magazine.max) || 0;
    if (maxMag > 0 && !(Number(doc.system.magazine.value) > 0)) {
      doc.system.magazine.value = maxMag;
    }
  }
  return doc;
}

const OPTION_HOST_REQUIREMENTS = Object.freeze({
  neuralWare: "Neural Link",
  cyberEye: "Cybereye",
  cyberAudio: "Cyberaudio Suite",
  cyberArm: "Cyberarm",
  cyberLeg: "Cyberleg",
});

function buildDossierHtml(bp) {
  const parts = [
    `<p><strong>${esc(bp.factionMeta?.label || bp.factionId)}</strong> · <em>${esc(bp.tierMeta?.label || bp.tierId)}</em> · ${esc(bp.role)} ${bp.roleRank || 0}</p>`,
  ];
  if (bp.tactics)
    parts.push(`<p><strong>Тактика ГМ:</strong> ${esc(bp.tactics)}</p>`);
  if (bp.appearance)
    parts.push(`<p><strong>Внешность:</strong> ${esc(bp.appearance)}</p>`);
  if (bp.voice) parts.push(`<p><strong>Голос:</strong> ${esc(bp.voice)}</p>`);
  if (bp.quirk)
    parts.push(`<p><strong>Привычка:</strong> ${esc(bp.quirk)}</p>`);
  if (bp.motivation)
    parts.push(`<p><strong>Мотив:</strong> ${esc(bp.motivation)}</p>`);
  if (bp.hook)
    parts.push(`<p><strong>Сюжетный крючок:</strong> ${esc(bp.hook)}</p>`);
  const loot = [bp.coins > 0 ? formatEb(bp.coins) : "", bp.pocketLoot]
    .filter(Boolean)
    .join(" · ");
  if (loot) parts.push(`<p><strong>Карманный лут:</strong> ${esc(loot)}</p>`);
  return parts.join("\n");
}

async function ensureFactionFolder(folderName) {
  if (!folderName) return null;
  const existing = game.folders?.find(
    (f) => f.type === "Actor" && f.name === folderName,
  );
  if (existing) return existing.id;
  try {
    const FolderCls = game.folders?.documentClass;
    if (typeof FolderCls?.create !== "function") return null;
    const created = await FolderCls.create({
      name: folderName,
      type: "Actor",
    });
    return created?.id ?? null;
  } catch {
    return null;
  }
}

async function placeActorsInGrid(
  actors,
  { hidden = false, addToCombat = false } = {},
) {
  const scene = canvas?.scene;
  if (!scene || !actors.length) return [];
  const grid = Number(scene.grid?.size) || 100;
  const pivot = canvas?.stage?.pivot;
  const cx = Number.isFinite(pivot?.x)
    ? pivot.x
    : (Number(scene.dimensions?.width) || 2000) / 2;
  const cy = Number.isFinite(pivot?.y)
    ? pivot.y
    : (Number(scene.dimensions?.height) || 2000) / 2;

  const cols = Math.ceil(Math.sqrt(actors.length));
  const tokenDocs = [];
  for (let i = 0; i < actors.length; i += 1) {
    const actor = actors[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x =
      Math.round((cx + (col - (cols - 1) / 2) * grid * 1.2) / grid) * grid;
    const y = Math.round((cy + row * grid * 1.2) / grid) * grid;
    const td = await actor.getTokenDocument({ x, y, hidden });
    tokenDocs.push(td.toObject());
  }

  const createdTokens =
    (await scene.createEmbeddedDocuments("Token", tokenDocs)) ?? [];

  if (addToCombat && createdTokens.length) {
    let combat = game.combat;
    if (!combat) combat = await Combat.create({ scene: scene.id });
    const cData = createdTokens.map((td) => ({
      tokenId: td.id,
      sceneId: scene.id,
      actorId: td.actorId,
      hidden,
    }));
    await combat.createEmbeddedDocuments("Combatant", cData);
  }
  return createdTokens;
}

/**
 * Spawn a combat-ready Foundry v14 Actor (`mook` or `character`) from a generated NPC blueprint:
 * - Bootstraps all 66 CPR skills & 2077 Gen-3 Neuroport (`{ cprSkipWizard: true }`)
 * - Applies top-level flat `"system.*"` & `"prototypeToken.*"` updates (schema-strict for Foundry v14)
 * - Updates bilingual EN/RU skill levels (creating fallback skills if missing)
 * - Embeds Role (`activeRole` + `activeNetRole`), loaded Weapons, equipped Armor, Gear, Drugs,
 *   Cyberdeck + installed Programs, and Cyberware (installed into matching foundational hosts)
 * - Syncs final exact HP / Humanity / EMP / BODY and tracked Head/Body armor SP
 */
export async function spawnGeneratedNpcActor(
  rawBp,
  {
    nameOverride = "",
    autoFolder = true,
    spawnOnScene = false,
    hidden = false,
    addToCombat = false,
    openSheet = false,
  } = {},
) {
  if (!game.user?.isGM) {
    return refuse("Создавать актёров НПС может только ведущий.");
  }
  const bp = hydrateNpcBlueprint(rawBp);
  const actorType = bp.sheetType === "character" ? "character" : "mook";
  const displayName = String(nameOverride || bp.name || "НПС Найт-Сити").trim();
  const folderId = autoFolder
    ? await ensureFactionFolder(
        `НПС // ${bp.factionMeta?.label || "Найт-Сити"}`,
      )
    : null;

  // Step 1: Create bootstrapped Actor WITHOUT `system` so CPR attaches 66 core skills + core cyberware + 2077 Neuroport
  const disposition = bp.purpose === "social" ? 0 : -1;
  const actor = await Actor.create(
    {
      name: displayName,
      type: actorType,
      folder: folderId,
    },
    { cprSkipWizard: true },
  );
  if (!actor) return null;

  // Step 2: Top-level flat dot-path update (never nest dotted keys inside `system`, never write read-only `isHardened`)
  const d = bp.derived;
  const dossierHtml = buildDossierHtml(bp);
  const actorUpdate = {
    "prototypeToken.name": displayName,
    "prototypeToken.disposition": disposition,
    "prototypeToken.actorLink": actorType === "character",
    "prototypeToken.sight.enabled": true,
    "prototypeToken.bar1.attribute": "derivedStats.hp",
    "system.stats.int.value": bp.stats.int,
    "system.stats.ref.value": bp.stats.ref,
    "system.stats.dex.value": bp.stats.dex,
    "system.stats.tech.value": bp.stats.tech,
    "system.stats.cool.value": bp.stats.cool,
    "system.stats.will.value": bp.stats.will,
    "system.stats.luck.value": bp.stats.luck,
    "system.stats.luck.max": bp.stats.luck,
    "system.stats.move.value": bp.stats.move,
    "system.stats.body.value": bp.stats.body,
    "system.stats.emp.max": d.empMax,
    "system.stats.emp.value": d.empCurrent,
    "system.derivedStats.hp.max": d.hp,
    "system.derivedStats.hp.value": d.hp,
    "system.derivedStats.seriouslyWounded": d.seriouslyWounded,
    "system.derivedStats.walk.value": d.walk,
    "system.derivedStats.run.value": d.run,
    "system.derivedStats.humanity.max": d.humanityMax,
    "system.derivedStats.humanity.value": d.humanity,
    "system.derivedStats.deathSave.value": 0,
    "system.information.alias": `${bp.factionMeta?.tag || "NC"} · ${bp.tierMeta?.short || "NPC"}`,
    "system.information.description": dossierHtml,
    "system.information.notes": dossierHtml,
    [`flags.${SYSTEM_ID}.npcMeta`]: {
      location: bp.location || bp.factionMeta?.district || "Найт-Сити",
      faction: bp.factionMeta?.label || "",
      role: `${bp.role} ${bp.roleRank || 0}`.trim(),
      voice: bp.voice || "",
      attitude: bp.purpose === "social" ? 0 : -1,
      status: "alive",
      debts: "",
      notes: `${bp.motivation} ${bp.hook}`.trim(),
    },
  };

  if (actorType === "character") {
    actorUpdate["system.wealth.value"] = bp.coins || 0;
    actorUpdate["system.wealth.transactions"] = [
      [
        `Стартовые карманные (${bp.factionMeta?.label || "Найт-Сити"})`,
        `${bp.coins || 0} eb`,
      ],
    ];
    actorUpdate["system.lifepath.clothingStyle"] = bp.appearance || "";
    actorUpdate["system.lifepath.personality"] = bp.quirk || "";
    actorUpdate["system.lifepath.lifeGoals"] = bp.motivation || "";
    actorUpdate[`flags.${SYSTEM_ID}.charWizardDone`] = true;
    actorUpdate[`flags.${SYSTEM_ID}.charWizardEra`] =
      bp.era === "2077" ? "2077" : "2045";
  }

  await actor.update(actorUpdate);

  // Step 3: Update bootstrapped Core Skills (EN, RU Babele, loose names; create fallback if missing)
  const actorSkills = actor.itemTypes?.skill ?? [];
  const byName = new Map();
  const byLoose = new Map();
  for (const sk of actorSkills) {
    const names = [sk.flags?.babele?.originalName, sk.name].filter(Boolean);
    for (const nm of names) {
      byName.set(normName(nm), sk);
      byLoose.set(looseNameKey(nm), sk);
    }
  }
  const skillUpdates = [];
  const missingSkills = [];
  for (const [skKey, level] of Object.entries(bp.skills ?? {})) {
    const def = NPC_SKILLS_MAP[skKey];
    const lvl = Number(level);
    if (!def || !lvl) continue;
    const hit =
      byName.get(normName(def.en)) ??
      byName.get(normName(def.ru)) ??
      byLoose.get(looseNameKey(def.en)) ??
      byLoose.get(looseNameKey(def.ru));
    if (hit) {
      skillUpdates.push({ _id: hit.id, "system.level": lvl });
    } else {
      missingSkills.push({
        name: def.en,
        type: "skill",
        system: {
          level: lvl,
          stat: def.stat,
          category: "awarenessSkills",
          difficulty: "typical",
          core: false,
          basic: false,
        },
      });
    }
  }
  if (skillUpdates.length) {
    await actor.updateEmbeddedDocuments("Item", skillUpdates);
  }
  if (missingSkills.length) {
    await actor.createEmbeddedDocuments("Item", missingSkills);
  }

  // Step 4: Embed Role item & bind activeRole / activeNetRole
  if (bp.role && (bp.roleRank > 0 || actorType === "character")) {
    const roleDoc =
      (await resolveCompendiumItem(bp.role, "role")) ??
      buildFallbackRole(bp.role, bp.roleRank);
    roleDoc.system = {
      ...(roleDoc.system || {}),
      rank: Math.max(1, bp.roleRank || 1),
    };
    const createdRoles = await actor.createEmbeddedDocuments("Item", [roleDoc]);
    if (createdRoles?.[0]) {
      await actor.update({
        "system.roleInfo.activeRole": createdRoles[0].name,
        "system.roleInfo.activeNetRole": createdRoles[0].id,
      });
    }
  }

  // Step 5: Embed Armor, Weapons (loaded & equipped), Gear, Drugs, Programs
  const regularItems = [];

  if (bp.armor?.body) {
    const bodyDoc =
      (await resolveCompendiumItem(bp.armor.body, "armor")) ??
      buildFallbackArmor(bp.armor.body, bp.armor.sp || 11, false);
    bodyDoc.system = { ...(bodyDoc.system || {}), equipped: "equipped" };
    regularItems.push(bodyDoc);
  }
  if (bp.armor?.head && bp.armor.head !== bp.armor.body) {
    const headDoc =
      (await resolveCompendiumItem(bp.armor.head, "armor")) ??
      buildFallbackArmor(bp.armor.head, bp.armor.sp || 11, true);
    headDoc.system = { ...(headDoc.system || {}), equipped: "equipped" };
    regularItems.push(headDoc);
  }

  for (const wName of bp.weapons ?? []) {
    const wDoc =
      (await resolveCompendiumItem(wName, "weapon")) ??
      buildFallbackWeapon(wName);
    regularItems.push(ensureWeaponLoaded(wDoc));
  }

  for (const gName of bp.gear ?? []) {
    const doc = await resolveCompendiumItem(gName, "gear");
    if (doc) regularItems.push(doc);
  }

  for (const dName of bp.drugs ?? []) {
    const doc = await resolveCompendiumItem(dName, "drug");
    if (doc) regularItems.push(doc);
  }

  for (const pName of bp.programs ?? []) {
    const doc = await resolveCompendiumItem(pName, "program");
    if (doc) regularItems.push(doc);
  }

  let createdRegular = [];
  if (regularItems.length) {
    createdRegular =
      (await actor.createEmbeddedDocuments("Item", regularItems, {
        cprSkipMookAutoInstall: true,
      })) ?? [];
  }

  // Install programs into Cyberdeck if present
  const cyberdeck = (actor.itemTypes?.cyberdeck ?? []).find(
    (dk) => typeof dk.installItems === "function",
  );
  const createdPrograms = createdRegular.filter((i) => i.type === "program");
  if (cyberdeck && createdPrograms.length) {
    await cyberdeck.installItems(createdPrograms).catch(() => {});
  }

  // Step 6: Resolve & properly install Cyberware (foundational first, then options into matching hosts)
  const foundationalCw = [];
  const optionCw = [];
  for (const cwName of bp.cyberware ?? []) {
    const doc = await resolveCompendiumItem(cwName, "cyberware");
    if (!doc) continue;
    if (
      looseNameKey(cwName) === "neural link" &&
      (actor.itemTypes?.cyberware ?? []).some(
        (existing) =>
          existing.flags?.[SYSTEM_ID]?.isNeuroport2077 ||
          existing.system?.type === "neuralWare",
      )
    ) {
      continue;
    }
    if (doc.system?.isFoundational) foundationalCw.push(doc);
    else optionCw.push(doc);
  }

  const neededHostTypes = new Set();
  for (const opt of optionCw) {
    const cwType = opt.system?.type;
    if (!cwType || !OPTION_HOST_REQUIREMENTS[cwType]) continue;
    const alreadyOnActor = (actor.itemTypes?.cyberware ?? []).some(
      (cw) => cw.system?.isFoundational && cw.system?.type === cwType,
    );
    const alreadyQueued = foundationalCw.some(
      (cw) => cw.system?.type === cwType,
    );
    const isMeatArmOk =
      cwType === "cyberArm" &&
      /wolvers|rippers|tool\s*hand|subdermal\s*grip/i.test(opt.name || "");
    if (!alreadyOnActor && !alreadyQueued && !isMeatArmOk) {
      neededHostTypes.add(cwType);
    }
  }
  for (const hostType of neededHostTypes) {
    const hostDoc = await resolveCompendiumItem(
      OPTION_HOST_REQUIREMENTS[hostType],
      "cyberware",
    );
    if (hostDoc) foundationalCw.push(hostDoc);
  }

  if (foundationalCw.length) {
    const createdFound =
      (await actor.createEmbeddedDocuments("Item", foundationalCw, {
        cprSkipMookAutoInstall: true,
      })) ?? [];
    for (const cw of createdFound) {
      if (typeof actor.installItems === "function") {
        await actor.installItems([cw]).catch(() => {});
      }
    }
  }

  if (optionCw.length) {
    const createdOpts =
      (await actor.createEmbeddedDocuments("Item", optionCw, {
        cprSkipMookAutoInstall: true,
      })) ?? [];
    for (const cw of createdOpts) {
      const host = (actor.itemTypes?.cyberware ?? []).find(
        (h) =>
          h.id !== cw.id &&
          h.system?.isInstalled &&
          h.system?.isFoundational &&
          h.system?.type === cw.system?.type &&
          typeof h.availableInstallSlots === "function" &&
          h.availableInstallSlots() >= (cw.system?.size ?? 1),
      );
      if (host && typeof host.installItems === "function") {
        await host.installItems([cw]).catch(() => {});
      } else if (typeof actor.installItems === "function") {
        await actor.installItems([cw]).catch(() => {});
      }
    }
  }

  // Step 7: Final atomic sync of exact HP / Humanity / EMP / BODY + Tracked Armor SP
  await actor.update({
    "system.stats.body.value": bp.stats.body,
    "system.stats.emp.max": d.empMax,
    "system.stats.emp.value": d.empCurrent,
    "system.derivedStats.hp.max": d.hp,
    "system.derivedStats.hp.value": d.hp,
    "system.derivedStats.humanity.max": d.humanityMax,
    "system.derivedStats.humanity.value": d.humanity,
  });

  const allArmor = (actor.itemTypes?.armor ?? []).filter(
    (i) => i.system?.equipped === "equipped",
  );
  const bodyArmor = allArmor.find((i) => i.system?.isBodyLocation);
  const headArmor = allArmor.find((i) => i.system?.isHeadLocation);
  if (typeof actor.updateTrackedArmor === "function") {
    if (bodyArmor) {
      await actor.updateTrackedArmor("body", bodyArmor.id).catch(() => {});
    }
    if (headArmor) {
      await actor.updateTrackedArmor("head", headArmor.id).catch(() => {});
    }
  }

  if (spawnOnScene) {
    await placeActorsInGrid([actor], { hidden, addToCombat });
  }
  if (openSheet) {
    actor.sheet?.render(true);
  }
  return actor;
}

/** Whisper a crisp statblock card to the GM in Foundry Chat. */
export async function whisperNpcBlueprintToGm(rawBp) {
  const bp = hydrateNpcBlueprint(rawBp);
  const d = bp.derived;
  const statsRow = NPC_STAT_KEYS.map(
    (k) => `${NPC_STAT_LABELS[k]} ${k === "emp" ? d.empCurrent : bp.stats[k]}`,
  ).join(" · ");
  const skillsRow = bp.topSkills.map((s) => `${s.ru} ${s.base}`).join(" · ");
  const body = `
    <p><strong>${esc(bp.factionMeta.label)}</strong> · <span class="gmc-badge">${esc(bp.tierMeta.short)}</span> · ${esc(bp.role)} ${bp.roleRank || 0}</p>
    <p><strong>ПЗ:</strong> ${d.hp} (ТР ${d.seriouslyWounded}) · <strong>SP:</strong> ${bp.armor?.sp || 0} · <strong>Чел.:</strong> ${d.humanity}/${d.humanityMax}${d.canDodgeBullets ? ' · <span class="gmc-tag ok">⚡ Уклонение от пуль</span>' : ""}</p>
    <p class="gmc-mono" style="font-size: 0.72rem;">${esc(statsRow)}</p>
    ${skillsRow ? `<p><strong>Базы навыков:</strong> ${esc(skillsRow)}</p>` : ""}
    <p><strong>Арсенал:</strong> ${esc((bp.weapons || []).join(", ") || "—")} · <strong>Хром:</strong> ${esc((bp.cyberware || []).join(", ") || "—")}</p>
    <p><strong>Внешность:</strong> ${esc(bp.appearance)} · <em>${esc(bp.voice)}</em></p>
    <p><strong>Мотив / Крючок:</strong> ${esc(bp.motivation)} ${esc(bp.hook)}</p>
    <p><strong>Тактика:</strong> ${esc(bp.tactics)}</p>
    <p><strong>Лут:</strong> ${formatEb(bp.coins)} · ${esc(bp.pocketLoot)}</p>
  `;
  return postSimpleCard(null, bp.name, body, {
    subtitle: `${bp.archMeta.label} (${bp.era})`,
    whisperGm: true,
    icon: "fa-solid fa-user-gear",
  });
}

/* -------------------------------------------------------------------------- */
/*  3-Tab NPC Generator ApplicationV2                                         */
/* -------------------------------------------------------------------------- */

export class NpcForgeApp extends HandlebarsApplicationMixin(ApplicationV2) {
  activeTab = "builder";

  archetypeId = "trooper";

  factionId = "maelstrom";

  tierId = "hardened";

  era = "2077";

  sheetType = "auto";

  spawnCount = 1;

  autoFolder = true;

  spawnHidden = false;

  addToCombat = false;

  blueprint = null;

  squadFactionId = "maelstrom";

  squadPartySize = 4;

  squadDifficulty = "standard";

  squadPlan = null;

  static DEFAULT_OPTIONS = {
    id: NPC_FORGE_APP_ID,
    classes: ["cpr", CSS_ROOT],
    window: {
      title: "Генератор НПС — Cyberpunk RED / 2077",
      icon: "fa-solid fa-user-gear",
      resizable: true,
    },
    position: { width: 820, height: 680 },
    actions: {
      switchTab: NpcForgeApp.#onSwitchTab,
      generate: NpcForgeApp.#onGenerate,
      randomAll: NpcForgeApp.#onRandomAll,
      createActor: NpcForgeApp.#onCreateActor,
      createAndSpawn: NpcForgeApp.#onCreateAndSpawn,
      whisperCard: NpcForgeApp.#onWhisperCard,
      dropPocketLoot: NpcForgeApp.#onDropPocketLoot,
      syncAgent: NpcForgeApp.#onSyncAgent,
      openExternalForge: NpcForgeApp.#onOpenExternalForge,
      pickPreset: NpcForgeApp.#onPickPreset,
      spawnPreset: NpcForgeApp.#onSpawnPreset,
      buildSquad: NpcForgeApp.#onBuildSquad,
      spawnSquad: NpcForgeApp.#onSpawnSquad,
    },
  };

  static PARTS = {
    main: {
      template: `${TEMPLATE_BASE}/apps/gm-console/npc-forge.hbs`,
      scrollable: [".gmc-scroll"],
    },
  };

  static open(opts = null) {
    if (!game.user?.isGM) {
      return refuse("Генератор НПС доступен только ведущему.");
    }
    const existing = foundry.applications.instances?.get(NPC_FORGE_APP_ID);
    const app = existing ?? new this();
    app.era = getWorldEraMode();
    if (opts && typeof opts === "object") {
      if (opts.tab) app.activeTab = opts.tab;
      if (opts.archetypeId) app.archetypeId = opts.archetypeId;
      if (opts.factionId) app.factionId = opts.factionId;
      if (opts.tierId) app.tierId = opts.tierId;
      if (opts.archetypeId || opts.factionId || opts.tierId) {
        app.blueprint = generateCprNpc({
          archetypeId: app.archetypeId,
          factionId: app.factionId,
          tierId: app.tierId,
          era: app.era,
          sheetType: app.sheetType,
          location: canvas?.scene?.name || "",
        });
      }
    }
    app.render({ force: true });
    if (existing) app.bringToFront();
    return app;
  }

  async _prepareContext() {
    if (!this.blueprint) {
      this.era = getWorldEraMode();
      this.blueprint = generateCprNpc({
        archetypeId: this.archetypeId,
        factionId: this.factionId,
        tierId: this.tierId,
        era: this.era,
        sheetType: this.sheetType,
        location: canvas?.scene?.name || "",
      });
    } else {
      this.blueprint = hydrateNpcBlueprint(this.blueprint);
    }

    if (!this.squadPlan) {
      const pCount = partyActors().length;
      if (pCount > 0) this.squadPartySize = Math.clamp(pCount, 1, 8);
      this.squadPlan = buildSquadPlan({
        factionId: this.squadFactionId,
        partySize: this.squadPartySize,
        difficulty: this.squadDifficulty,
        era: this.era,
      });
    }

    const bp = this.blueprint;
    const statCells = NPC_STAT_KEYS.map((k) => ({
      key: k,
      label: NPC_STAT_LABELS[k],
      value: k === "emp" ? bp.derived.empCurrent : bp.stats[k],
    }));

    const forgeMod = feature("cpr-npc-forge");
    const agentMod = feature("cpr-agent-net");

    return {
      isBuilder: this.activeTab === "builder",
      isPresets: this.activeTab === "presets",
      isSquad: this.activeTab === "squad",
      archetypes: NPC_ARCHETYPES.map((a) => ({
        ...a,
        selected: a.id === this.archetypeId,
      })),
      factions: NPC_FACTIONS.map((f) => ({
        ...f,
        selected: f.id === this.factionId,
      })),
      squadFactions: NPC_FACTIONS.map((f) => ({
        ...f,
        selected: f.id === this.squadFactionId,
      })),
      tiers: NPC_THREAT_TIERS.map((t) => ({
        ...t,
        selected: t.id === this.tierId,
      })),
      era: this.era,
      sheetType: this.sheetType,
      spawnCount: this.spawnCount,
      autoFolder: this.autoFolder,
      spawnHidden: this.spawnHidden,
      addToCombat: this.addToCombat,
      bp,
      statCells,
      weaponsText: (bp.weapons || []).join(", "),
      cyberwareText: (bp.cyberware || []).join(", "),
      gearText: [
        ...(bp.gear || []),
        ...(bp.drugs || []),
        ...(bp.programs || []),
      ].join(", "),
      coinsText: formatEb(bp.coins),
      presets: NPC_QUICK_PRESETS,
      squadPartySize: this.squadPartySize,
      squadDifficulty: this.squadDifficulty,
      squadPlan: this.squadPlan,
      hasExternalForge: Boolean(forgeMod?.active),
      hasAgentMod: Boolean(agentMod?.active && agentMod.api?.dispatch),
    };
  }

  _onRender() {
    const root = this.element;
    if (!root) return;

    const bind = (sel, event, fn) => {
      const el = root.querySelector(sel);
      if (el && !el.dataset.gmcBound) {
        el.dataset.gmcBound = "1";
        el.addEventListener(event, () => fn(el));
      }
    };

    bind('[data-nf="archetype"]', "change", (el) => {
      this.archetypeId = el.value;
      this.#regenerateCurrent();
    });
    bind('[data-nf="faction"]', "change", (el) => {
      this.factionId = el.value;
      this.#regenerateCurrent();
    });
    bind('[data-nf="tier"]', "change", (el) => {
      this.tierId = el.value;
      this.#regenerateCurrent();
    });
    bind('[data-nf="era"]', "change", (el) => {
      this.era = el.value;
      this.#regenerateCurrent();
    });
    bind('[data-nf="sheetType"]', "change", (el) => {
      this.sheetType = el.value;
      if (this.blueprint) {
        this.blueprint.sheetType =
          el.value === "auto"
            ? this.blueprint.tierMeta?.sheetType || "mook"
            : el.value;
      }
    });
    bind('[data-nf="spawnCount"]', "change", (el) => {
      this.spawnCount = Math.clamp(Number(el.value) || 1, 1, 8);
    });
    bind('[data-nf="autoFolder"]', "change", (el) => {
      this.autoFolder = el.checked;
    });
    bind('[data-nf="spawnHidden"]', "change", (el) => {
      this.spawnHidden = el.checked;
    });
    bind('[data-nf="addToCombat"]', "change", (el) => {
      this.addToCombat = el.checked;
    });

    // Editable text fields on current blueprint
    for (const inp of root.querySelectorAll("[data-nf-field]")) {
      if (inp.dataset.gmcBound) continue;
      inp.dataset.gmcBound = "1";
      inp.addEventListener("input", () => {
        if (!this.blueprint) return;
        const field = inp.dataset.nfField;
        if (field === "weapons") {
          this.blueprint.weapons = inp.value
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
        } else if (field === "cyberware") {
          this.blueprint.cyberware = inp.value
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
        } else {
          this.blueprint[field] = inp.value;
        }
      });
    }

    // Editable 10 STAT cells (live re-hydration of HP / SW / Humanity / Skill Bases!)
    for (const inp of root.querySelectorAll("[data-nf-stat]")) {
      if (inp.dataset.gmcBound) continue;
      inp.dataset.gmcBound = "1";
      inp.addEventListener("change", () => {
        if (!this.blueprint) return;
        const k = inp.dataset.nfStat;
        const val = Math.clamp(Number(inp.value) || 1, 0, 14);
        this.blueprint.stats[k] = val;
        if (k === "emp") {
          this.blueprint.stats.empMax = Math.max(
            val,
            this.blueprint.stats.empMax || val,
          );
          this.blueprint.cyberwareHL = Math.max(
            0,
            (this.blueprint.stats.empMax - val) * 10,
          );
        }
        this.blueprint = hydrateNpcBlueprint(this.blueprint);
        this.render();
      });
    }

    // Squad controls
    bind('[data-sq="faction"]', "change", (el) => {
      this.squadFactionId = el.value;
      this.#rebuildSquad();
    });
    bind('[data-sq="partySize"]', "change", (el) => {
      this.squadPartySize = Math.clamp(Number(el.value) || 4, 1, 8);
      this.#rebuildSquad();
    });
    bind('[data-sq="difficulty"]', "change", (el) => {
      this.squadDifficulty = el.value;
      this.#rebuildSquad();
    });
  }

  #regenerateCurrent() {
    this.blueprint = generateCprNpc({
      archetypeId: this.archetypeId,
      factionId: this.factionId,
      tierId: this.tierId,
      era: this.era,
      sheetType: this.sheetType,
      location: canvas?.scene?.name || "",
    });
    this.render();
  }

  #rebuildSquad() {
    this.squadPlan = buildSquadPlan({
      factionId: this.squadFactionId,
      partySize: this.squadPartySize,
      difficulty: this.squadDifficulty,
      era: this.era,
    });
    this.render();
  }

  /* ------------------------------------------------------------------------ */
  /*  Action Handlers                                                         */
  /* ------------------------------------------------------------------------ */

  static #onSwitchTab(_ev, target) {
    const tab = target.dataset.tab;
    if (!tab || tab === this.activeTab) return;
    this.activeTab = tab;
    this.render();
  }

  static #onGenerate() {
    this.#regenerateCurrent();
  }

  static #onRandomAll() {
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    this.archetypeId = pick(NPC_ARCHETYPES).id;
    this.factionId = pick(NPC_FACTIONS).id;
    this.tierId = pick(NPC_THREAT_TIERS).id;
    this.#regenerateCurrent();
  }

  static async #onCreateActor() {
    const actor = await spawnGeneratedNpcActor(this.blueprint, {
      autoFolder: this.autoFolder,
      spawnOnScene: false,
      openSheet: true,
    });
    if (actor) {
      ui.notifications?.info(
        `Создан готовый НПС «${actor.name}» (66 навыков + экипировка).`,
      );
    }
  }

  static async #onCreateAndSpawn() {
    if (!canvas?.scene) {
      return refuse("Откройте сцену, чтобы выставить токены.");
    }
    const count = Math.clamp(Number(this.spawnCount) || 1, 1, 8);
    const created = [];
    for (let i = 0; i < count; i += 1) {
      const nameOverride =
        count > 1 ? `${this.blueprint.name} #${i + 1}` : this.blueprint.name;
      const actor = await spawnGeneratedNpcActor(this.blueprint, {
        nameOverride,
        autoFolder: this.autoFolder,
        spawnOnScene: false,
        openSheet: false,
      });
      if (actor) created.push(actor);
    }
    if (created.length) {
      await placeActorsInGrid(created, {
        hidden: this.spawnHidden,
        addToCombat: this.addToCombat,
      });
      ui.notifications?.info(
        `Создано и выставлено на сцену: ${created.length} НПС${this.addToCombat ? " (+ в трекер боя)" : ""}.`,
      );
    }
    return created;
  }

  static async #onWhisperCard() {
    if (this.blueprint) await whisperNpcBlueprintToGm(this.blueprint);
  }

  static async #onDropPocketLoot() {
    const bp = this.blueprint;
    if (!bp) return;
    await callAppAction("openShareLootDialog", {
      title: `Карманная добыча: ${bp.name}`,
      coins: bp.coins || 0,
    });
  }

  static async #onSyncAgent() {
    const agentMod = feature("cpr-agent-net");
    if (!agentMod?.active || !agentMod.api?.dispatch || !this.blueprint) return;
    const bp = this.blueprint;
    const handle = normName(bp.name).replace(/[^a-zа-я0-9]+/gi, "_") || "npc";
    await agentMod.api.dispatch("upsertNpc", {
      contact: {
        name: bp.name,
        handle,
        role: `${bp.role} · ${bp.tierMeta?.short || ""}`.trim(),
        faction: bp.factionMeta?.label || "",
        district: bp.factionMeta?.district || "Уотсон",
        bio: `${bp.appearance} ${bp.quirk}`.trim(),
        verified: bp.tierId === "boss" || bp.purpose === "social",
        defaultSubscribed: false,
      },
    });
    ui.notifications?.info(`Контакт «${bp.name}» добавлен в Агент OS.`);
  }

  static #onOpenExternalForge() {
    feature("cpr-npc-forge")?.api?.toggle?.();
  }

  static #onPickPreset(_ev, target) {
    const preset = NPC_QUICK_PRESETS.find(
      (p) => p.id === target.dataset.presetId,
    );
    if (!preset) return;
    this.archetypeId = preset.archetypeId;
    this.factionId = preset.factionId;
    this.tierId = preset.tierId;
    this.activeTab = "builder";
    this.blueprint = generateCprNpc({
      archetypeId: preset.archetypeId,
      factionId: preset.factionId,
      tierId: preset.tierId,
      era: this.era,
      sheetType: this.sheetType,
      customName: preset.name,
      location: canvas?.scene?.name || "",
    });
    this.render();
  }

  static async #onSpawnPreset(_ev, target) {
    const preset = NPC_QUICK_PRESETS.find(
      (p) => p.id === target.dataset.presetId,
    );
    if (!preset) return;
    const bp = generateCprNpc({
      archetypeId: preset.archetypeId,
      factionId: preset.factionId,
      tierId: preset.tierId,
      era: this.era,
      customName: preset.name,
      location: canvas?.scene?.name || "",
    });
    const actor = await spawnGeneratedNpcActor(bp, {
      autoFolder: this.autoFolder,
      spawnOnScene: Boolean(canvas?.scene),
      hidden: this.spawnHidden,
      addToCombat: this.addToCombat,
      openSheet: !canvas?.scene,
    });
    if (actor) {
      ui.notifications?.info(
        `Шаблон «${actor.name}» создан${canvas?.scene ? " и выставлен на сцену" : ""}.`,
      );
    }
  }

  static #onBuildSquad() {
    this.#rebuildSquad();
  }

  static async #onSpawnSquad() {
    if (!this.squadPlan?.members?.length) return;
    if (!canvas?.scene) {
      return refuse("Откройте сцену, чтобы выставить отряд.");
    }
    const created = [];
    for (const group of this.squadPlan.members) {
      for (let i = 0; i < group.count; i += 1) {
        const nameOverride =
          group.count > 1 ? `${group.bp.name} #${i + 1}` : group.bp.name;
        const actor = await spawnGeneratedNpcActor(group.bp, {
          nameOverride,
          autoFolder: this.autoFolder,
          spawnOnScene: false,
          openSheet: false,
        });
        if (actor) created.push(actor);
      }
    }
    if (created.length) {
      await placeActorsInGrid(created, {
        hidden: this.spawnHidden,
        addToCombat: this.addToCombat,
      });
      ui.notifications?.info(
        `Отряд «${this.squadPlan.faction.label}» (${created.length} бойцов) выставлен на сцену${this.addToCombat ? " и добавлен в бой" : ""}.`,
      );
    }
    return created;
  }
}

export default NpcForgeApp;
