import CombatUtils from "../utils/cpr-combatUtils.js";
import CPRChat from "../chat/cpr-chat.js";
import SystemUtils from "../utils/cpr-systemUtils.js";

/**
 * Custom Combat class handling Cyberpunk RED initiative rules (including Black ICE
 * and Demons placing 1 point above the highest rolled initiative) with batched DB updates.
 *
 * @extends Combat
 */
export default class CPRCombat extends Combat {
  static _getInitiativeFormula(combatant, knownBestInit = undefined) {
    const actorType = combatant?.actor?.type;
    if (actorType === "blackIce" || actorType === "demon") {
      // `undefined` means caller didn't pre-scan; `null` means scanned and no
      // combatant has rolled initiative yet (avoiding duplicate GetBestInit toasts).
      const bestInit =
        knownBestInit !== undefined
          ? knownBestInit
          : CombatUtils.GetBestInit(combatant.combat);
      if (bestInit === null || bestInit === undefined) return "30";
      if (bestInit !== combatant.initiative) {
        return String(bestInit + 1);
      }
      return String(combatant.initiative);
    }
    return "1d10";
  }

  /**
   * Roll initiative for one or multiple Combatants, batching embedded updates so
   * multi-combatant rolls (e.g. Roll All / Roll NPCs) avoid N×2 round-trips.
   *
   * @override
   */
  async rollInitiative(
    ids,
    { formula = null, updateTurn = true, messageOptions = {} } = {},
  ) {
    const combatantIds = typeof ids === "string" ? [ids] : [...ids];
    const rollingSet = new Set(combatantIds);
    const currentId = this.combatant ? this.combatant.id : null;

    // Evaluate non-net combatants first so Black ICE / Demons see the true best initiative.
    const standardIds = [];
    const topInitIds = [];
    for (const id of combatantIds) {
      const combatant = this.combatants.get(id);
      if (!combatant?.isOwner) continue;
      const actor = combatant.actor;
      if (!actor) continue;
      if (actor.type === "blackIce" || actor.type === "demon") {
        topInitIds.push(id);
      } else {
        standardIds.push(id);
      }
    }

    const updates = [];
    const rollsToRender = [];
    // Seed bestRolled only from combatants NOT being re-rolled (and not Black ICE/Demons
    // themselves so multiple net entities don't cascade best+1, best+2, best+3).
    let bestRolled = null;
    for (const c of this.combatants) {
      if (rollingSet.has(c.id)) continue;
      const t = c.actor?.type;
      if (t === "blackIce" || t === "demon") continue;
      if (typeof c.initiative === "number" && Number.isFinite(c.initiative)) {
        bestRolled =
          bestRolled === null ? c.initiative : Math.max(bestRolled, c.initiative);
      }
    }

    const processCombatant = async (id, isTopInit) => {
      const combatant = this.combatants.get(id);
      const actor = combatant?.actor;
      if (!combatant || !actor) return;

      if (actor.type === "container") {
        const warningMessage = `${SystemUtils.Localize(
          "CPR.messages.invalidCombatantType",
        )}: ${actor.name} (${actor.type})`;
        SystemUtils.DisplayMessage("warn", warningMessage);
        return;
      }

      const initFormula =
        formula ??
        CPRCombat._getInitiativeFormula(
          combatant,
          isTopInit ? bestRolled : undefined,
        );
      const cprRoll = await combatant.getInitiativeRoll(initFormula);
      if (!cprRoll) return; // User cancelled initiative dialog

      const total = cprRoll.resultTotal;
      if (
        !isTopInit &&
        typeof total === "number" &&
        Number.isFinite(total)
      ) {
        bestRolled = bestRolled === null ? total : Math.max(bestRolled, total);
      }

      updates.push({ _id: id, initiative: total });
      cprRoll.entityData = {
        actor: actor.id,
        token: combatant.token?.id ?? null,
      };
      rollsToRender.push(cprRoll);
    };

    for (const id of standardIds) {
      await processCombatant(id, false);
    }
    for (const id of topInitIds) {
      await processCombatant(id, true);
    }

    if (updates.length > 0) {
      await this.updateEmbeddedDocuments("Combatant", updates);
    }

    for (const cprRoll of rollsToRender) {
      await CPRChat.RenderRollCard(cprRoll, messageOptions);
    }

    if (updates.length > 0 && updateTurn && currentId) {
      const nextTurn = this.turns.findIndex((t) => t.id === currentId);
      if (nextTurn >= 0 && nextTurn !== this.turn) {
        await this.update({ turn: nextTurn });
      }
    }

    return this;
  }
}
