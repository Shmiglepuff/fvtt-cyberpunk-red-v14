import LOGGER from "../../../utils/cpr-logger.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";

/**
 * ActiveEffect CRUD and event dispatch helpers for the Effects item mixin.
 */

export function manageEffects(event) {
  event.preventDefault();
  LOGGER.debug("effect listener fired");
  const action = SystemUtils.GetEventDatum(event, "data-action");
  switch (action) {
    case "create":
      return this.createEffect();
    case "edit":
      return this.editEffect(SystemUtils.GetEventDatum(event, "data-effect-id"));
    case "copy":
      return this.copyEffect(SystemUtils.GetEventDatum(event, "data-effect-id"));
    case "delete":
      return this.deleteEffect(
        SystemUtils.GetEventDatum(event, "data-effect-id"),
      );
    case "toggle":
      return this.toggleEffect(
        SystemUtils.GetEventDatum(event, "data-effect-id"),
      );
    default:
      LOGGER.error(`Unknown effects action: ${action}`);
  }
  return null;
}

export async function createEffect(render = true) {
  const disabled = this.system.usage === "snorted";
  const effectDoc = await this.createEmbeddedDocuments("ActiveEffect", [
    {
      name: SystemUtils.Localize("CPR.itemSheet.effects.newEffect"),
      img: "icons/svg/aura.svg",
      origin: this.uuid,
      disabled,
    },
  ]);

  if (render && effectDoc[0]?.sheet) {
    return effectDoc[0].sheet.render({ force: true });
  }
  return effectDoc[0] ?? null;
}

export function copyEffect(eid) {
  const existing = this.getEffect(eid);
  if (!existing) return null;
  const effect = existing.toObject();
  delete effect._id;
  return this.createEmbeddedDocuments("ActiveEffect", [effect]);
}

export function deleteEffect(eid) {
  const effect = this.getEffect(eid);
  if (!effect) return null;
  return effect.delete();
}

export function editEffect(eid) {
  const effect = this.getEffect(eid);
  if (!effect) return null;
  return effect.sheet.render({ force: true });
}

export function getEffect(eid) {
  const effect = this.effects.get(eid);
  if (!effect) {
    LOGGER.error(`Active effect ${eid} does not exist!`);
    return null;
  }
  return effect;
}

export function getEffectByName(name) {
  return this.effects.find((e) => e.name === name);
}

export function getEffectNames() {
  return this.effects.map((e) => ({
    value: e.name,
    label: e.name,
  }));
}

export function toggleEffect(eid) {
  const effect = this.getEffect(eid);
  if (!effect) return null;
  const value = !effect.disabled;
  LOGGER.debug(`Setting disabled on ${eid} to ${value}`);
  return effect.update({ disabled: value });
}
