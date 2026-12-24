import { compareTie, resolveTies } from "./initiative-ties.js";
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
  _sortCombatants(a, b) {
    if (a.initiative === b.initiative && Number.isFinite(a.initiative)) {
      const tie = (c) => {
        const f = c.getFlag(game.system.id, "initiativeTie");
        return f?.value === c.initiative ? f.dice : [];
      };
      const order = compareTie(tie(a), tie(b));
      if (order) return order;
    }
    return super._sortCombatants(a, b);
  }

  async #breakTies(updates) {
    const changes = new Map(updates.map((u) => [u._id, u]));
    const flag = "flags." + game.system.id + ".initiativeTie";
    const groups = new Map();
    for (const c of this.combatants) {
      if (!["character", "mook"].includes(c.actor?.type)) continue;
      const update = changes.get(c.id);
      const value = update?.initiative ?? c.initiative;
      if (!Number.isFinite(value)) continue;
      const old = update?.[flag] ?? c.getFlag(game.system.id, "initiativeTie");
      const prev = old?.value === value ? old : null;
      const row = {
        c,
        value,
        dice: [...(prev?.dice ?? [])],
        base: prev?.base ?? c.actor.getStat("ref"),
      };
      if (!groups.has(value)) groups.set(value, []);
      groups.get(value).push(row);
    }
    const formula = game.settings.get(game.system.id, "criticalInitiative")
      ? "1d10red"
      : "1d10";
    const messages = [];
    for (const group of groups.values()) {
      if (group.length < 2 || !group.some((r) => changes.has(r.c.id))) continue;
      await resolveTies(group, async ({ c, base, value }) => {
        const die = await new foundry.dice.Roll(formula + " + @base", {
          base,
        }).evaluate();
        messages.push({ c, die, value });
        return die.total;
      });
      for (const { c, value, dice, base } of group) {
        let patch = changes.get(c.id);
        if (!patch) {
          patch = { _id: c.id };
          updates.push(patch);
        }
        patch[flag] = { value, dice, base };
      }
    }
    return messages;
  }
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
          bestRolled === null
            ? c.initiative
            : Math.max(bestRolled, c.initiative);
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
      if (!isTopInit && typeof total === "number" && Number.isFinite(total)) {
        bestRolled = bestRolled === null ? total : Math.max(bestRolled, total);
      }

      const patch = { _id: id, initiative: total };
      if (!isTopInit)
        patch["flags." + game.system.id + ".initiativeTie"] = {
          value: total,
          base: cprRoll.statValue + cprRoll.totalMods(),
          dice: [],
        };
      updates.push(patch);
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

    const ties =
      game.user.isGM && !formula && updates.length
        ? await this.#breakTies(updates)
        : [];
    if (updates.length > 0) {
      await this.updateEmbeddedDocuments("Combatant", updates, {
        turnEvents: false,
      });
    }

    for (const cprRoll of rollsToRender) {
      await CPRChat.RenderRollCard(cprRoll, messageOptions);
    }

    for (const { c, die, value } of ties) {
      const label = game.i18n.lang.startsWith("ru")
        ? "Ничья по инициативе"
        : "Initiative tie";
      await die.toMessage(
        {
          speaker: ChatMessage.getSpeaker({ actor: c.actor, token: c.token }),
          flavor: label + " · " + value,
        },
        {
          messageMode:
            c.hidden || messageOptions.rollMode === "gmroll"
              ? "gm"
              : messageOptions.messageMode,
        },
      );
    }

    if (updates.length > 0 && updateTurn && currentId && this.started) {
      const nextTurn = this.turns.findIndex((t) => t.id === currentId);
      if (nextTurn >= 0 && nextTurn !== this.turn) {
        await this.update({ turn: nextTurn }, { turnEvents: false });
      }
    }

    return this;
  }
}
