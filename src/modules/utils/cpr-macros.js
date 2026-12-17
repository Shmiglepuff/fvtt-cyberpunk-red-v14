import CPRChat from "../chat/cpr-chat.js";
import SystemUtils from "./cpr-systemUtils.js";

const VALID_ROLL_TYPES = new Set([
  "skill",
  "attack",
  "damage",
  "aimed",
  "autofire",
  "suppressive",
  "ricochet",
  "charged",
]);
const FIRE_MODES = new Set([
  "aimed",
  "autofire",
  "suppressive",
  "ricochet",
  "charged",
]);

export default class CPRMacro {
  static async rollItemMacro(itemName, extraRollArgs = {}) {
    const speaker = ChatMessage.getSpeaker();
    const extraData = {
      skipPrompt: false,
      rollType: "attack",
      ...extraRollArgs,
    };
    let actor = speaker.token ? game.actors.tokens[speaker.token] : null;
    if (!actor && speaker.actor) actor = game.actors.get(speaker.actor);
    if (!actor) {
      SystemUtils.DisplayMessage(
        "warn",
        `${SystemUtils.Localize("CPR.macro.itemMissing")} ${itemName}`,
      );
      return;
    }

    const item = actor.items.find((i) => i.name === itemName);
    if (!item) {
      SystemUtils.DisplayMessage(
        "warn",
        `[${actor.name}] ${SystemUtils.Localize("CPR.macro.itemMissing")} ${itemName}`,
      );
      return;
    }

    let rollType;
    switch (item.type) {
      case "weapon":
      case "itemUpgrade":
      case "cyberware":
        rollType = extraData.rollType;
        break;
      case "skill":
        rollType = "skill";
        break;
      default:
        break;
    }

    if (!VALID_ROLL_TYPES.has(rollType)) {
      SystemUtils.DisplayMessage(
        "warn",
        `[${actor.name}] ${SystemUtils.Localize("CPR.macro.invalidRollType")} ${rollType}`,
      );
      return;
    }

    const flagKey = `firetype-${item._id}`;
    const savedFireType = actor.getFlag(game.system.id, flagKey);
    if (rollType === "damage" && savedFireType) {
      extraData.damageType = savedFireType;
    }

    let cprRoll = item.createRoll(rollType, actor, extraData);
    if (!cprRoll) {
      SystemUtils.DisplayMessage(
        "warn",
        `[${actor.name}] ${SystemUtils.Localize("CPR.macro.invalidRollType")} ${rollType}`,
      );
      return;
    }
    const event = { ctrlKey: false, type: "macro" };

    const isFireMode = FIRE_MODES.has(rollType);
    const restoreFlag = async () => {
      if (!isFireMode || savedFireType === rollType) return;
      if (savedFireType) {
        await actor.setFlag(game.system.id, flagKey, savedFireType);
      } else {
        await actor.unsetFlag(game.system.id, flagKey);
      }
    };

    if (isFireMode && savedFireType !== rollType) {
      await actor.setFlag(game.system.id, flagKey, rollType);
    }

    try {
      if (!extraData.skipPrompt) {
        const keepRolling = await cprRoll.handleRollDialog(event, actor, item);
        if (!keepRolling) {
          return;
        }
      }

      cprRoll = await item.confirmRoll(cprRoll);
      await cprRoll.roll();
      cprRoll.entityData = {
        ...speaker,
        item: item.id,
        tokens: SystemUtils.getUserTargetedOrSelected("targeted"),
      };
      await CPRChat.RenderRollCard(cprRoll);
    } finally {
      await restoreFlag();
    }
  }
}
