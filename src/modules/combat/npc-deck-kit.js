import { iceTypes } from "../apps/netrunning/site-engine.js";
import { t } from "../apps/netrunning/site-strings.js";
import { label } from "./npc-labels.js";
import { computeNeuroportProfile } from "../system/era-2077.js";
import { duelProgram } from "../apps/netrunning/site-duel.js";

export function deckChoices(selected) {
  return ["", ...Object.keys(iceTypes)].map((id) => ({
    id,
    label: id ? t(id) : label("netNone"),
    active: id === selected,
  }));
}

// Encounter Builder passes only newly spawned unlinked NPCs. Never change a
// template or replace a player's loadout to make a particular AI tactic work.
export async function fitDeck(actor, blueprint, ice) {
  const deck = actor.itemTypes.cyberdeck?.find(
    (d) => d.system.equipped === "equipped",
  );
  if (!deck || !computeNeuroportProfile(actor).interfaceRank) return;
  const slots = deck.system.installedItems;
  const installed = new Set(slots.list);
  let room =
    slots.slots -
    Math.max(
      slots.usedSlots || 0,
      [...installed].reduce(
        (n, id) => n + (actor.items.get(id)?.system.size ?? 1),
        0,
      ),
    );
  const selected =
    Object.hasOwn(iceTypes, ice) &&
    !actor.itemTypes.program.some(
      (i) => installed.has(i.id) && duelProgram(i.system, i.name).ice === ice,
    );
  if (selected && room < 2)
    ui.notifications.warn(actor.name + " · " + label("netFull"));
  if (selected && room >= 2) {
    const [per, spd, atk, def, rez, dice, anti] = iceTypes[ice];
    const name = ice[0].toUpperCase() + ice.slice(1);
    const [item] = await actor.createEmbeddedDocuments("Item", [
      {
        name,
        type: "program",
        img: "icons/svg/skull.svg",
        system: {
          class: "blackice",
          size: 2,
          blackIceType: anti ? "antiprogram" : "antipersonnel",
          per,
          spd,
          atk,
          def,
          rez: { value: rez, max: rez },
          damage: {
            blackIce: dice ? dice + "d6" : "0",
            standard: dice ? dice + "d6" : "0",
          },
        },
      },
    ]);
    installed.add(item.id);
    room -= 2;
  }
  if (blueprint?.role === "Netrunner") {
    const names = new Set(blueprint.programs ?? []);
    for (const p of actor.itemTypes.program) {
      if (
        !names.has(p.flags.babele?.originalName || p.name) ||
        installed.has(p.id) ||
        p.system.isInstalled
      )
        continue;
      const size = Math.max(1, p.system.size || 1);
      if (room < size) continue;
      installed.add(p.id);
      room -= size;
    }
  }
  if (installed.size !== slots.list.length)
    await deck.update({ "system.installedItems.list": [...installed] });
}
