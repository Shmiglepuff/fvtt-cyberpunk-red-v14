import SystemUtils from "../../utils/cpr-systemUtils.js";
import { cprConfirm } from "../../dialog/cpr-dialog.js";

/**
 * ActiveEffect CRUD helpers for CPRActor.
 */

export async function createActorEffect(actor, render = true) {
  const effectDoc = await actor.createEmbeddedDocuments("ActiveEffect", [
    {
      name: SystemUtils.Localize("CPR.itemSheet.effects.newEffect"),
      img: "icons/svg/aura.svg",
      origin: actor.uuid,
      disabled: false,
    },
  ]);

  if (render && effectDoc[0]?.sheet) {
    return effectDoc[0].sheet.render({ force: true });
  }
  return effectDoc[0] ?? null;
}

export function copyActorEffect(actor, effect) {
  if (!effect) return Promise.resolve([]);
  const newEffect =
    typeof effect.toObject === "function"
      ? effect.toObject()
      : foundry.utils.duplicate(effect);
  delete newEffect._id;
  return actor.createEmbeddedDocuments("ActiveEffect", [newEffect]);
}

export async function deleteActorEffect(effect) {
  if (!effect) return undefined;
  const setting = game.settings.get(game.system.id, "deleteItemConfirmation");
  if (setting) {
    const dialogMessage = `${SystemUtils.Localize(
      "CPR.dialog.deleteConfirmation.message",
    )} ${effect.name}?`;
    const confirmDelete = await cprConfirm(dialogMessage, {
      title: SystemUtils.Localize("CPR.dialog.deleteConfirmation.title"),
    });
    if (!confirmDelete) return undefined;
  }
  return effect.delete();
}
