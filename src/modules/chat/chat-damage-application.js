import SystemUtils from "../utils/cpr-systemUtils.js";
import { cprFormPrompt } from "../dialog/cpr-dialog.js";
import { resolveChatActor } from "./chat-actor-resolver.js";

const ALLOWED_DAMAGE_ACTOR_TYPES = new Set([
  "character",
  "mook",
  "demon",
  "blackIce",
]);

function parseIntAttr(raw, fallback = 0) {
  if (raw === undefined || raw === null || raw === "") return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseFloatAttr(raw, fallback = 0) {
  if (raw === undefined || raw === null || raw === "") return fallback;
  const parsed = Number.parseFloat(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Handle applying damage from a damage roll card click event.
 *
 * @param {Event} event
 * @returns {Promise<void>}
 */
export async function applyChatDamage(event) {
  const target =
    event?.target?.closest?.(".clickable") ??
    event?.currentTarget ??
    event?.target;
  const ds = target?.dataset ?? {};

  const totalDamage = parseIntAttr(ds.totalDamage, 0);
  const bonusDamage = parseIntAttr(ds.bonusDamage, 0);
  const damageLethal = /true/i.test(ds.damageLethal ?? "");
  const ammoVariety = ds.ammoVariety;
  let location = ds.damageLocation;
  if (location !== "head" && location !== "brain") {
    location = "body";
  }

  const ablation = parseIntAttr(ds.ablation, 0);
  const ignoreArmorPercent = parseFloatAttr(ds.ignoreArmorPercent, 0);
  const ignoreBelowSP = parseIntAttr(ds.ignoreBelowSp, 0);

  const showBrainDamageReduction = location === "brain";
  const allowedTypesMessage = `${SystemUtils.Format(
    "CPR.chat.damageApplication.prompt.allowedTypes",
    { location },
  )}`;
  const scope = ds.scope;

  const dialogOptions = {
    title: SystemUtils.Localize("CPR.chat.damageApplication.prompt.title"),
    template: `systems/${game.system.id}/templates/dialog/cpr-damage-application-prompt.hbs`,
  };

  let dialogData = {
    damageReductionRole: true,
    damageReductionAE: true,
    useShield: true,
    brainDamageReduction: true,
    allowedTypesMessage,
    allowedActors: [],
    showBrainDamageReduction,
  };

  if (scope === "local") {
    const actor = resolveChatActor({
      actorId: ds.actorId,
      tokenId: ds.tokenId,
    });
    if (!actor) return;
    if (!actor.isOwner) {
      SystemUtils.DisplayMessage(
        "warn",
        SystemUtils.Localize("CPR.messages.insufficientPermissions"),
      );
      return;
    }

    dialogData.allowedActors.push(actor);
    if (!(event.ctrlKey || event.metaKey)) {
      dialogData = await cprFormPrompt({
        data: dialogData,
        title: dialogOptions.title,
        template: dialogOptions.template,
      });
    }
    if (!dialogData) return;

    await actor._applyDamage(
      totalDamage,
      bonusDamage,
      location,
      ablation,
      ammoVariety,
      ignoreArmorPercent,
      ignoreBelowSP,
      damageLethal,
      dialogData,
    );
    return;
  }

  const tokens = SystemUtils.getUserTargetedOrSelected("selected");
  if (tokens.length === 0) {
    SystemUtils.DisplayMessage(
      "warn",
      "CPR.chat.damageApplication.noTokenSelected",
    );
    return;
  }

  const allowedActors = [];
  const forbiddenActors = [];
  for (const t of tokens) {
    const actor = t?.actor;
    if (!actor) continue;
    if (ALLOWED_DAMAGE_ACTOR_TYPES.has(actor.type)) {
      allowedActors.push(actor);
    } else {
      forbiddenActors.push(actor);
    }
  }

  allowedActors.sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));
  forbiddenActors.sort((a, b) => (a.name ?? "").localeCompare(b.name ?? ""));

  for (let count = 0; count < allowedActors.length; count += 1) {
    if (!dialogData) return;
    if (!(event.ctrlKey || event.metaKey)) {
      dialogData.count = count;
      dialogData.allowedActors = allowedActors;
      dialogData.forbiddenActors = forbiddenActors;

      dialogData = await cprFormPrompt({
        data: dialogData,
        title: dialogOptions.title,
        template: dialogOptions.template,
      });
    }
    if (!dialogData) return;

    await allowedActors[count]._applyDamage(
      totalDamage,
      bonusDamage,
      location,
      ablation,
      ammoVariety,
      ignoreArmorPercent,
      ignoreBelowSP,
      damageLethal,
      dialogData,
    );
  }
}
