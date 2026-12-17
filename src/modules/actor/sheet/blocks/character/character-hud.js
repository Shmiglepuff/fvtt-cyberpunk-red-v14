import * as CPRRolls from "../../../../rolls/cpr-rolls.js";
import CPRMod from "../../../../rolls/cpr-modifiers.js";
import CPRChat from "../../../../chat/cpr-chat.js";
import CPR from "../../../../system/config.js";
import SystemUtils from "../../../../utils/cpr-systemUtils.js";

export {
  buildBreachHexBuffer,
  buildCharacterHudData,
  classifyHpState,
  classifyHumanityState,
  computeArmorSummary,
  computeBreachPortCode,
  computeCyberwareSummary,
  computeInventorySummary,
  computePercent,
} from "./character-hud-data.js";

/**
 * Interactive Cyberpunk 2077 HUD quick-action handlers for
 * CPRCharacterActorSheet (HP deltas, LUCK burn/restore, Initiative roll,
 * instant non-destructive Skills/Gear filters, and Theme cycle).
 */

const THEME_CYCLE_ORDER = ["nightcity", "dark", "light"];

/**
 * Adjust character HP by a signed delta, clamped to [0, max].
 *
 * @param {object} sheet
 * @param {number} delta
 */
export async function adjustCharacterHp(sheet, delta) {
  if (!sheet?.isEditable || !Number.isFinite(delta)) return;
  const hp = sheet.actor?.system?.derivedStats?.hp;
  if (!hp) return;
  const maxHp = Math.max(0, Number(hp.max) || 0);
  const currentHp = Number(hp.value) || 0;
  const nextHp = Math.max(0, Math.min(maxHp, currentHp + delta));
  if (nextHp === currentHp) return;
  await sheet.actor.update({ "system.derivedStats.hp.value": nextHp });
}

/**
 * Spend 1 point of current LUCK (clamped at 0).
 *
 * @param {object} sheet
 */
export async function burnCharacterLuck(sheet) {
  if (!sheet?.isEditable) return;
  const luck = sheet.actor?.system?.stats?.luck;
  if (!luck) return;
  const current = Number(luck.value) || 0;
  if (current <= 0) return;
  await sheet.actor.update({ "system.stats.luck.value": current - 1 });
}

/**
 * Restore current LUCK back to max LUCK (e.g. start of a new session).
 *
 * @param {object} sheet
 */
export async function restoreCharacterLuck(sheet) {
  if (!sheet?.isEditable) return;
  const luck = sheet.actor?.system?.stats?.luck;
  if (!luck) return;
  const maxLuck = Math.max(0, Number(luck.max) || 0);
  const current = Number(luck.value) || 0;
  if (current === maxLuck) return;
  await sheet.actor.update({ "system.stats.luck.value": maxLuck });
}

/**
 * Roll Cyberpunk RED Initiative from the sheet: uses the active Combatant if
 * the actor is in Foundry's active Combat Tracker, otherwise evaluates an
 * official CPRInitiative roll (1d10 + REF + Active Effect & Role bonuses) and
 * renders the CPR chat card.
 *
 * @param {object} sheet
 * @param {Event} event
 */
export async function rollCharacterInitiative(sheet, event) {
  const actor = sheet?.actor;
  if (!actor) return;

  const combat = game.combat;
  if (combat) {
    const tokenId = sheet.token?.id ?? null;
    const combatant = combat.combatants.find((c) =>
      tokenId ? c.tokenId === tokenId : c.actorId === actor.id,
    );
    if (combatant?.isOwner) {
      await combat.rollInitiative([combatant.id]);
      return;
    }
  }

  const statName = SystemUtils.Localize("CPR.global.stats.ref");
  const statValue = actor.getStat("ref");
  const cprInitiative = CPRRolls.CPRInitiative.create(
    actor.name,
    "1d10",
    statName,
    statValue,
  );

  const effects = Array.from(actor.allApplicableEffects());
  const allMods = CPRMod.getAllModifiers(effects);
  const initiativeMods = CPRMod.getRelevantMods(
    allMods.filter((m) => !m.isSituational || m.onByDefault),
    "initiative",
  );
  cprInitiative.addMod(initiativeMods);

  let allRoleMods = [];
  for (const role of actor.itemTypes?.role ?? []) {
    allRoleMods = allRoleMods.concat(role.getRoleMods("initiative", true));
  }
  cprInitiative.addMod(
    allRoleMods.filter((m) => !m.isSituational || m.onByDefault),
  );

  const keepRolling = await cprInitiative.handleRollDialog(event ?? {}, actor);
  if (!keepRolling) return;

  await cprInitiative.roll();
  cprInitiative.entityData = {
    actor: actor.id,
    token: sheet.token?.id ?? null,
  };
  await CPRChat.RenderRollCard(cprInitiative);
}

/**
 * Apply instant non-destructive client-side skill filter ("all" | "pinned" | "trained")
 * without mutating Foundry's persisted `collapsedSections`.
 *
 * @param {HTMLElement} root
 * @param {string} mode
 */
export function applySkillQuickFilter(root, mode) {
  if (!root) return;
  const resolvedMode = ["all", "pinned", "trained"].includes(mode)
    ? mode
    : "all";

  root
    .querySelectorAll(".cpr-hud-filter-pill[data-skill-filter]")
    .forEach((btn) => {
      const active = btn.dataset.skillFilter === resolvedMode;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

  const sections = root.querySelectorAll(".skills-tab .collapsible");
  for (const section of sections) {
    const rows = section.querySelectorAll("ol.items-list > li.item");
    let visibleCount = 0;
    for (const row of rows) {
      let show = true;
      if (resolvedMode === "pinned") {
        show = row.classList.contains("favorite");
      } else if (resolvedMode === "trained") {
        const level = Number.parseInt(row.dataset.skillLevel ?? "0", 10);
        show = Number.isFinite(level) && level > 0;
      }
      row.classList.toggle("cpr-hud-filtered-out", !show);
      if (show && !row.classList.contains("hide")) {
        visibleCount += 1;
      }
    }
    section.classList.toggle(
      "cpr-hud-section-empty",
      resolvedMode !== "all" && visibleCount === 0,
    );
  }
}

/**
 * Apply instant non-destructive client-side gear filter
 * ("all" | "equipped" | "carried" | "owned").
 *
 * @param {HTMLElement} root
 * @param {string} mode
 */
export function applyGearQuickFilter(root, mode) {
  if (!root) return;
  const resolvedMode = ["all", "equipped", "carried", "owned"].includes(mode)
    ? mode
    : "all";

  root
    .querySelectorAll(".cpr-hud-filter-pill[data-gear-filter]")
    .forEach((btn) => {
      const active = btn.dataset.gearFilter === resolvedMode;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

  const sections = root.querySelectorAll(".gear-tab .collapsible");
  for (const section of sections) {
    const rows = section.querySelectorAll(":scope > ol.items-list > li.item");
    let visibleCount = 0;
    for (const row of rows) {
      const equipState =
        row.dataset.equipState ||
        (row.querySelector("a.equip i.fa-hand")
          ? "equipped"
          : row.querySelector("a.equip i.fa-suitcase")
            ? "carried"
            : row.querySelector("a.equip i.fa-circle-notch")
              ? "owned"
              : "none");
      const show = resolvedMode === "all" || equipState === resolvedMode;
      row.classList.toggle("cpr-hud-filtered-out", !show);
      if (show && !row.classList.contains("hide")) {
        visibleCount += 1;
      }
    }
    section.classList.toggle(
      "cpr-hud-section-empty",
      resolvedMode !== "all" && visibleCount === 0,
    );
  }
}

/**
 * Expand or collapse all sections belonging to a tab prefix ("skillTab" | "gearTab").
 *
 * @param {object} sheet
 * @param {"skillTab"|"gearTab"} prefix
 * @param {boolean} expand
 */
export function toggleAllCollapsibleSections(sheet, prefix, expand) {
  if (!sheet || !Array.isArray(sheet.collapsedSections)) return;
  const keys =
    prefix === "skillTab"
      ? Object.keys(CPR.skillCategories ?? {}).map((c) => `skillTab-${c}`)
      : Object.keys(CPR.inventoryCategories ?? {}).map((c) => `gearTab-${c}`);

  if (expand) {
    sheet.collapsedSections = sheet.collapsedSections.filter(
      (id) => !id.startsWith(`${prefix}-`),
    );
  } else {
    const merged = new Set(sheet.collapsedSections);
    for (const key of keys) {
      merged.add(key);
    }
    sheet.collapsedSections = Array.from(merged);
  }
  sheet.render();
}

/**
 * Cycle the client's CPR theme setting through Night City 2077 -> Dark -> Light.
 *
 * @returns {Promise<string>}
 */
export async function cycleCprTheme() {
  const current =
    document.documentElement.getAttribute("data-cpr-theme") ||
    game.settings.get(game.system.id, "theme") ||
    "nightcity";
  const index = THEME_CYCLE_ORDER.indexOf(current);
  const next = THEME_CYCLE_ORDER[(index + 1) % THEME_CYCLE_ORDER.length];
  await game.settings.set(game.system.id, "theme", next);
  return next;
}
