import { feature, citySettings } from "../../../../modules/night-city/registry.js";
/**
 * Foundry VTT v14 Native Spawner for `cyberpunk-red-core` (`cpr-npc-forge`):
 * - Creates bootstrapped `mook` or `character` Actors (preserving all 66 Core Skills,
 *   Core Cyberware, and 2077 Gen-3 Neuroport automatically)
 * - Resolves REAL items from installed `cyberpunk-red-core` compendiums (both EN & RU Babele)
 * - Equips Armor (and syncs tracked Body/Head SP), equips Weapons, installs Cyberware, sets Role Rank
 * - Organizes Actors into Faction Folders, optionally spawns Tokens onto the active Scene canvas,
 *   whispers stat cards to the GM, and syncs NPCs directly into `cpr-agent-net` phone!
 */

import { MODULE_ID, SETTINGS_KEYS, SKILLS_CATALOG } from "../data/corebook-rules.js";
import { hydrateNpcBlueprint } from "./npc-generator.js";
import { escapeHtml, formatEb, normalizeNameKey, resolveLang, slugifyHandle } from "./utils.js";

const PACK_PRIORITY = Object.freeze({
  weapon: [
    "cyberpunk-red-core.core_weapons",
    "cyberpunk-red-core.cp2077_weapons",
    "cyberpunk-red-core.black-chrome_weapons",
    "cyberpunk-red-core.dlc_weapons",
  ],
  armor: [
    "cyberpunk-red-core.core_armor",
    "cyberpunk-red-core.cp2077_gear",
    "cyberpunk-red-core.black-chrome_armor",
  ],
  cyberware: [
    "cyberpunk-red-core.core_cyberware",
    "cyberpunk-red-core.cp2077_cyberware",
    "cyberpunk-red-core.black-chrome_cyberware",
  ],
  gear: [
    "cyberpunk-red-core.core_gear",
    "cyberpunk-red-core.cp2077_gear",
    "cyberpunk-red-core.black-chrome_gear",
  ],
  drug: ["cyberpunk-red-core.core_drugs", "cyberpunk-red-core.cp2077_gear"],
  program: ["cyberpunk-red-core.core_programs"],
  role: ["cyberpunk-red-core.core_roles"],
});

const indexCache = new Map();

async function getPackIndex(packId) {
  if (indexCache.has(packId)) return indexCache.get(packId);
  const pack = globalThis.game?.packs?.get(packId);
  if (!pack) return null;
  try {
    const idx = await pack.getIndex({ fields: ["name", "originalName", "type"] });
    indexCache.set(packId, { pack, idx });
    return { pack, idx };
  } catch {
    return null;
  }
}

async function resolveCompendiumItem(itemName, category) {
  const target = normalizeNameKey(itemName);
  if (!target) return null;
  const packIds = PACK_PRIORITY[category] || [];

  // Strip quality suffix for fallback matching if exact quality variant isn't in pack
  const qualityMatch = /\((poor|excellent)\)/i.exec(itemName);
  const strippedTarget = qualityMatch
    ? normalizeNameKey(itemName.replace(/\((poor|excellent)\)/i, ""))
    : "";

  for (const pass of ["exact", "stripped"]) {
    const query = pass === "exact" ? target : strippedTarget;
    if (!query) continue;
    for (const packId of packIds) {
      const entryWrap = await getPackIndex(packId);
      if (!entryWrap) continue;
      for (const entry of entryWrap.idx) {
        const n1 = normalizeNameKey(entry.name);
        const n2 = normalizeNameKey(entry.originalName || "");
        if (n1 === query || (n2 && n2 === query)) {
          try {
            const doc = await entryWrap.pack.getDocument(entry._id);
            if (!doc) continue;
            const obj = doc.toObject();
            delete obj._id;
            if (pass === "stripped" && qualityMatch && obj.system) {
              obj.system.quality = qualityMatch[1].toLowerCase();
            }
            return obj;
          } catch {
            // continue search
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
  const lower = name.toLowerCase();
  const isMelee = /melee|knife|bat|ripper|wolver|mono|katana|chainsaw/.test(lower);
  const isRifle = /rifle|shotgun|flamethrower|grenade|rocket/.test(lower);
  return {
    name,
    type: "weapon",
    system: {
      weaponSkill: isMelee ? "Melee Weapon" : isRifle ? "Shoulder Arms" : "Handgun",
      damage: lower.includes("very heavy") || lower.includes("assault") || lower.includes("sniper") || lower.includes("shotgun")
        ? "5d6"
        : lower.includes("heavy")
          ? "3d6"
          : "2d6",
      rof: isMelee || lower.includes("heavy pistol") || lower.includes("medium") ? 2 : 1,
      isRanged: !isMelee,
      equipped: "equipped",
    },
  };
}

function buildGmDossierHtml(bp) {
  const parts = [];
  parts.push(
    `<p><strong>${escapeHtml(bp.factionMeta?.ru || bp.faction)}</strong> · <em>${escapeHtml(bp.tierMeta?.ru || bp.tier)}</em> · ${escapeHtml(bp.source || "")}</p>`,
  );
  if (bp.tacticsRu) parts.push(`<p><strong>Тактика ГМа:</strong> ${escapeHtml(bp.tacticsRu)}</p>`);
  if (bp.appearanceRu) parts.push(`<p><strong>Внешность:</strong> ${escapeHtml(bp.appearanceRu)}</p>`);
  if (bp.quirkRu) parts.push(`<p><strong>Особенность:</strong> ${escapeHtml(bp.quirkRu)}</p>`);
  if (bp.motivationRu) parts.push(`<p><strong>Мотивация:</strong> ${escapeHtml(bp.motivationRu)}</p>`);
  if (bp.hookRu) parts.push(`<p><strong>Сюжетный крючок:</strong> ${escapeHtml(bp.hookRu)}</p>`);
  const lootParts = [];
  if (bp.lootEb > 0) lootParts.push(formatEb(bp.lootEb));
  if (bp.pocketLootRu) lootParts.push(bp.pocketLootRu);
  if (lootParts.length) {
    parts.push(`<p><strong>Карманный лут:</strong> ${escapeHtml(lootParts.join(" · "))}</p>`);
  }
  return parts.join("\n");
}

async function ensureFactionFolder(folderName) {
  if (!folderName || typeof globalThis.Folder?.create !== "function") return null;
  const existing = globalThis.game?.folders?.find(
    (f) => f.type === "Actor" && f.name === folderName,
  );
  if (existing) return existing.id;
  try {
    const created = await globalThis.Folder.create({
      name: folderName,
      type: "Actor",
      color: "#1b283c",
    });
    return created?.id || null;
  } catch {
    return null;
  }
}

/**
 * Create a single ready-to-roll Foundry VTT `mook` or `character` Actor from a blueprint.
 */
export async function spawnNpcActor(rawBlueprint, options = {}) {
  if (!globalThis.game?.user?.isGM) {
    globalThis.ui?.notifications?.warn("Только ГМ может создавать актёров НПС.");
    return null;
  }
  const bp = hydrateNpcBlueprint(rawBlueprint);
  const lang = resolveLang();
  const actorType = options.actorType || bp.sheetType || "mook";
  const displayName = options.nameOverride || (lang === "en" ? bp.nameEn || bp.nameRu : bp.nameRu);

  let folderId = options.folderId || null;
  const autoFolder =
    options.autoFolder !== undefined
      ? options.autoFolder
      : Boolean(citySettings.get(MODULE_ID, SETTINGS_KEYS.AUTO_FOLDER));
  if (!folderId && autoFolder) {
    const fLabel = lang === "en" ? bp.factionMeta?.en : bp.factionMeta?.ru;
    folderId = await ensureFactionFolder(`НПС // ${fLabel || "Найт-Сити"}`);
  }

  // Step 1: Create bootstrapped Actor WITHOUT `system` so cyberpunk-red-core attaches all 66 core skills + core cyberware
  const disposition = bp.purpose === "social" ? 0 : -1;
  const actor = await globalThis.Actor.create(
    {
      name: displayName,
      type: actorType,
      folder: folderId,
      prototypeToken: {
        name: displayName,
        disposition,
        actorLink: actorType === "character",
        sight: { enabled: true },
        bar1: { attribute: "derivedStats.hp" },
      },
    },
    { cprSkipWizard: true },
  );
  if (!actor) return null;

  // Step 2: Update core stats, derived HP/SW/Walk/Run/Humanity, role, notes & wealth
  const d = bp.derived;
  const dossierHtml = buildGmDossierHtml(bp);
  const systemPatch = {
    "stats.int.value": bp.stats.int,
    "stats.ref.value": bp.stats.ref,
    "stats.dex.value": bp.stats.dex,
    "stats.tech.value": bp.stats.tech,
    "stats.cool.value": bp.stats.cool,
    "stats.will.value": bp.stats.will,
    "stats.luck.value": bp.stats.luck,
    "stats.luck.max": bp.stats.luck,
    "stats.move.value": bp.stats.move,
    "stats.body.value": bp.stats.body,
    "stats.emp.value": d.empCurrent,
    "stats.emp.max": d.empMax,
    "derivedStats.hp.max": d.hp,
    "derivedStats.hp.value": d.hp,
    "derivedStats.seriouslyWounded": d.seriouslyWounded,
    "derivedStats.walk.value": d.walk,
    "derivedStats.run.value": d.run,
    "derivedStats.humanity.max": d.humanityMax,
    "derivedStats.humanity.value": d.humanity,
    "derivedStats.deathSave.value": 0,
    "roleInfo.activeRole": bp.role || "Solo",
    "information.alias": `${bp.factionMeta?.tag || "NC"} · ${bp.tierMeta?.shortRu || "NPC"}`,
    "information.description": dossierHtml,
    "information.notes": dossierHtml,
  };

  if (actorType === "character") {
    systemPatch["wealth.value"] = bp.lootEb || 0;
    if (bp.appearanceRu) systemPatch["lifepath.clothingStyle"] = bp.appearanceRu;
    if (bp.quirkRu) systemPatch["lifepath.personality"] = bp.quirkRu;
    if (bp.motivationRu) systemPatch["lifepath.lifeGoals"] = bp.motivationRu;
  }

  await actor.update({ system: systemPatch });

  // Step 3: Update bootstrapped Core Skills (matching both EN & RU Babele names)
  const actorSkills = actor.itemTypes?.skill ?? [];
  if (actorSkills.length && bp.skills) {
    const skillByKey = new Map();
    for (const item of actorSkills) {
      skillByKey.set(normalizeNameKey(item.name), item);
      const orig = item.flags?.babele?.originalName;
      if (orig) skillByKey.set(normalizeNameKey(orig), item);
    }
    const skillUpdates = [];
    for (const [skId, level] of Object.entries(bp.skills)) {
      const def = SKILLS_CATALOG[skId];
      if (!def || !Number(level)) continue;
      const match =
        skillByKey.get(normalizeNameKey(def.en)) || skillByKey.get(normalizeNameKey(def.ru));
      if (match) {
        skillUpdates.push({ _id: match.id, "system.level": Number(level) });
      }
    }
    if (skillUpdates.length) {
      await actor.updateEmbeddedDocuments("Item", skillUpdates);
    }
  }

  // Step 4: Resolve & embed Role, Armor, Weapons, Cyberware, Gear, Drugs & Programs from real compendiums
  const itemsToCreate = [];

  if (bp.role && (bp.roleRank > 0 || actorType === "character")) {
    const roleDoc = await resolveCompendiumItem(bp.role, "role");
    if (roleDoc) {
      roleDoc.system = { ...(roleDoc.system || {}), rank: Math.max(1, bp.roleRank || 1) };
      itemsToCreate.push(roleDoc);
    }
  }

  if (bp.armor?.body) {
    const bodyDoc =
      (await resolveCompendiumItem(bp.armor.body, "armor")) ||
      buildFallbackArmor(bp.armor.body, bp.armor.sp || 11, false);
    bodyDoc.system = { ...(bodyDoc.system || {}), equipped: "equipped" };
    itemsToCreate.push(bodyDoc);
  }
  if (bp.armor?.head && bp.armor.head !== bp.armor.body) {
    const headDoc =
      (await resolveCompendiumItem(bp.armor.head, "armor")) ||
      buildFallbackArmor(bp.armor.head, bp.armor.sp || 11, true);
    headDoc.system = { ...(headDoc.system || {}), equipped: "equipped" };
    itemsToCreate.push(headDoc);
  }

  for (const wName of bp.weapons || []) {
    const doc = (await resolveCompendiumItem(wName, "weapon")) || buildFallbackWeapon(wName);
    doc.system = { ...(doc.system || {}), equipped: "equipped" };
    itemsToCreate.push(doc);
  }

  for (const cwName of bp.cyberware || []) {
    const doc = await resolveCompendiumItem(cwName, "cyberware");
    if (doc) {
      doc.system = { ...(doc.system || {}), isInstalled: true };
      itemsToCreate.push(doc);
    }
  }

  for (const gName of bp.gear || []) {
    const doc = await resolveCompendiumItem(gName, "gear");
    if (doc) itemsToCreate.push(doc);
  }

  for (const dName of bp.drugs || []) {
    const doc = await resolveCompendiumItem(dName, "drug");
    if (doc) itemsToCreate.push(doc);
  }

  for (const pName of bp.programs || []) {
    const doc = await resolveCompendiumItem(pName, "program");
    if (doc) itemsToCreate.push(doc);
  }

  let createdItems = [];
  if (itemsToCreate.length) {
    createdItems = (await actor.createEmbeddedDocuments("Item", itemsToCreate)) || [];
  }

  // Step 5: Sync tracked Body & Head armor SP on the Actor sheet
  const bodyArmor = createdItems.find((i) => i.type === "armor" && i.system?.isBodyLocation);
  const headArmor = createdItems.find((i) => i.type === "armor" && i.system?.isHeadLocation);
  if (typeof actor.updateTrackedArmor === "function") {
    if (bodyArmor) await actor.updateTrackedArmor("body", bodyArmor.id).catch(() => {});
    if (headArmor) await actor.updateTrackedArmor("head", headArmor.id).catch(() => {});
  }

  // Optional: Place token directly onto active Scene canvas
  if (options.placeOnScene) {
    await placeActorsOnActiveScene([actor]);
  }

  // Optional: Sync NPC straight into Night City Agent OS phone (`cpr-agent-net`)
  const shouldSyncAgent =
    options.syncToAgent !== undefined
      ? options.syncToAgent
      : Boolean(citySettings.get(MODULE_ID, SETTINGS_KEYS.AUTO_SYNC_AGENT));
  if (shouldSyncAgent) {
    await syncNpcToAgentPhone(bp, actor);
  }

  return actor;
}

/**
 * Spawn a squad of multiple identical or numbered NPCs (e.g., x3 Maelstrom Gangers).
 */
export async function spawnNpcSquad(rawBlueprint, count = 3, options = {}) {
  const n = Math.max(1, Math.min(10, Math.round(Number(count) || 1)));
  const created = [];
  for (let i = 0; i < n; i += 1) {
    const baseName = options.nameOverride || rawBlueprint.nameRu;
    const numbered = n > 1 ? `${baseName} #${i + 1}` : baseName;
    const actor = await spawnNpcActor(rawBlueprint, {
      ...options,
      nameOverride: numbered,
      placeOnScene: false,
      syncToAgent: i === 0 ? options.syncToAgent : false,
    });
    if (actor) created.push(actor);
  }
  if (options.placeOnScene && created.length) {
    await placeActorsOnActiveScene(created);
  }
  return created;
}

/**
 * Place newly created Actors neatly in a tactical staggered grid at the center of the active Scene view.
 */
export async function placeActorsOnActiveScene(actors = []) {
  const scene = globalThis.canvas?.scene;
  if (!scene || !actors.length) return [];
  const gridSize = scene.grid?.size || 100;
  const pivot = globalThis.canvas?.stage?.pivot;
  const cx = Number.isFinite(pivot?.x) ? pivot.x : (scene.dimensions?.width || 2000) / 2;
  const cy = Number.isFinite(pivot?.y) ? pivot.y : (scene.dimensions?.height || 2000) / 2;

  const cols = Math.ceil(Math.sqrt(actors.length));
  const tokenDocs = [];
  for (let i = 0; i < actors.length; i += 1) {
    const actor = actors[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = Math.round((cx + (col - (cols - 1) / 2) * gridSize * 1.25) / gridSize) * gridSize;
    const y = Math.round((cy + row * gridSize * 1.25) / gridSize) * gridSize;
    try {
      const td =
        typeof actor.getTokenDocument === "function"
          ? (await actor.getTokenDocument({ x, y })).toObject()
          : { name: actor.name, actorId: actor.id, x, y, disposition: -1 };
      tokenDocs.push(td);
    } catch {
      tokenDocs.push({ name: actor.name, actorId: actor.id, x, y, disposition: -1 });
    }
  }
  try {
    return await scene.createEmbeddedDocuments("Token", tokenDocs);
  } catch (err) {
    console.warn(`[${MODULE_ID}] Failed to place tokens on scene:`, err);
    return [];
  }
}

/**
 * Bridge: Push forged NPC directly into Night City Agent OS (`cpr-agent-net`) contacts directory.
 */
export async function syncNpcToAgentPhone(rawBlueprint, actor = null) {
  const agentMod = feature("cpr-agent-net");
  if (!game.user?.isGM || !agentMod?.active || !agentMod.api?.dispatch) return false;
  const bp = hydrateNpcBlueprint(rawBlueprint);
  const name = actor?.name || bp.nameRu;
  try {
    // Match by identity, never by display name. Different actors can share a blueprint.
    const actorId = actor?.id || "";
    const id = actorId ? "actor-" + actorId : bp.id ? "forge-" + bp.id : undefined;
    const saved = agentMod.api.getWorldState?.()?.customContacts?.find(
      (c) => (actorId && c.actorId === actorId) || (id && c.id === id),
    );
    const result = await agentMod.api.dispatch("upsertNpc", {
      contact: {
        id,
        actorId,
        name,
        handle: slugifyHandle(name),
        role: `${bp.role || "NPC"} · ${bp.tierMeta?.shortRu || ""}`.trim(),
        faction: bp.factionMeta?.ru || "",
        district: bp.factionMeta?.district || "watson",
        avatar: actor?.img && !actor.img.includes("mystery-man") ? actor.img : "",
        bio: bp.appearanceRu || bp.tacticsRu || "",
        verified: bp.tier === "miniboss" || bp.tier === "boss" || bp.purpose === "social",
        defaultSubscribed: false,
        // Keep edits made in the phone, including links, status and trade skill.
        ...saved,
        ...(actorId ? { actorId, name } : {}),
      },
    });
    return result?.ok !== false;
  } catch (err) {
    console.warn(`[${MODULE_ID}] Agent phone sync skipped:`, err);
    return false;
  }
}

/**
 * Whisper a crisp Cyberpunk GM Stat-Block Card into Foundry Chat.
 */
export async function whisperBlueprintToGm(rawBlueprint) {
  if (typeof globalThis.ChatMessage?.create !== "function") return null;
  const bp = hydrateNpcBlueprint(rawBlueprint);
  const d = bp.derived;
  const topSkillsText = bp.topSkills.map((s) => `${s.ru} ${s.base}`).join(" · ");
  const content = `
    <div style="border:1px solid ${escapeHtml(bp.tierMeta.color)};border-left:4px solid ${escapeHtml(bp.tierMeta.color)};background:#0a101b;color:#f1f7ff;padding:10px 12px;font-family:'Jost',sans-serif;border-radius:6px;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
        <strong style="color:#fcee0a;font-size:14px;letter-spacing:0.05em;">${escapeHtml(bp.nameRu)}</strong>
        <span style="background:${escapeHtml(bp.tierMeta.color)};color:#070a10;padding:1px 6px;font-size:10px;font-weight:800;border-radius:3px;">${escapeHtml(bp.tierMeta.shortRu)}</span>
      </div>
      <div style="font-size:11px;color:#38f6ff;margin-bottom:6px;">${escapeHtml(bp.factionMeta.ru)} · ${escapeHtml(bp.role)} ${bp.roleRank || 0} · ОЗ ${d.hp} (ТР ${d.seriouslyWounded}) · SP ${bp.armor?.sp || 0}${d.canDodgeBullets ? " · ⚡ Уклонение от пуль" : ""}</div>
      <div style="font-size:11px;color:#cbd5e1;margin-bottom:5px;">
        ИНТ ${bp.stats.int} · РЕА ${bp.stats.ref} · ЛОВ ${bp.stats.dex} · ТЕХ ${bp.stats.tech} · ХАР ${bp.stats.cool} · ВОЛ ${bp.stats.will} · СКР ${bp.stats.move} · ТЕЛ ${bp.stats.body} · ЭМП ${d.empCurrent}
      </div>
      ${topSkillsText ? `<div style="font-size:11px;color:#9ab3cc;margin-bottom:5px;"><strong>Базы:</strong> ${escapeHtml(topSkillsText)}</div>` : ""}
      <div style="font-size:11px;color:#f1f7ff;margin-bottom:5px;"><strong>Арсенал:</strong> ${escapeHtml((bp.weapons || []).join(", ") || "—")}</div>
      ${bp.tacticsRu ? `<div style="font-size:11px;color:#fcee0a;"><strong>Тактика:</strong> ${escapeHtml(bp.tacticsRu)}</div>` : ""}
    </div>
  `;
  const gmRecipients = globalThis.ChatMessage.getWhisperRecipients?.("GM") ?? [];
  return globalThis.ChatMessage.create({
    content,
    whisper: gmRecipients.map((u) => u.id || u),
  });
}
