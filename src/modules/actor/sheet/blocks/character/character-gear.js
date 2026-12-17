import CPR from "../../../../system/config.js";
import SystemUtils from "../../../../utils/cpr-systemUtils.js";
import CPRDocumentBrowser from "../../../../apps/browser/cpr-document-browser.js";
import { GEAR_SLOT_META, itemMatchesGearSlot } from "./character-gear-data.js";

export {
  GEAR_SLOT_META,
  INVENTORY_DEFAULT_HERO,
  INVENTORY_HERO_VARIANTS,
  buildGearLoadoutData,
  itemMatchesGearSlot,
  resolveInventoryHeroMode,
} from "./character-gear-data.js";

const { DialogV2 } = foundry.applications.api;

/**
 * Interactive Cyberpunk 2077 Inventory Paper-Doll mechanics for CPRCharacterActorSheet:
 * - Click any empty or swap slot to pick & equip matching items from backpack
 * - 1-click open CPRDocumentBrowser pre-filtered to that equipment category
 * - 1-click create custom item pre-configured for that paper-doll slot
 * - 1-click unequip back to carried backpack state
 */

function escapeHtml(text) {
  return String(text ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * Persist the character's preferred Inventory center showcase mode (`merc` | `portrait`).
 *
 * @param {object} sheet
 * @param {"merc"|"portrait"} mode
 */
export async function setInventoryHeroMode(sheet, mode) {
  if (!["merc", "portrait"].includes(mode)) return;
  if (sheet?.isEditable && typeof sheet.actor?.setFlag === "function") {
    await sheet.actor.setFlag(game.system.id, "inventoryHeroMode", mode);
  }
}

/**
 * Open CPR's Document Browser pre-filtered to the requested equipment item type
 * with the shopping cart linked to this character.
 *
 * @param {object} sheet
 * @param {string} [itemType]
 */
export function openGearCatalog(sheet, itemType = "") {
  const browser = new CPRDocumentBrowser({ mode: "item" });
  if (itemType && CPR.inventoryCategories?.[itemType]) {
    browser.filterState.types[itemType] = "only";
  }
  if (sheet?.actor?.id) {
    browser.cartActorId = sheet.actor.id;
  }
  browser.render({ force: true });
}

/**
 * Move an equipped inventory item back to `carried` state (stays in Backpack).
 *
 * @param {object} sheet
 * @param {string} itemId
 */
export async function unequipGearItem(sheet, itemId) {
  if (!sheet?.isEditable || !sheet.actor || !itemId) return;
  const item = sheet.actor.getOwnedItem?.(itemId) ?? sheet.actor.items?.get(itemId);
  if (!item) return;
  await item.update({ "system.equipped": "carried" });
}

/**
 * Create a new owned item pre-configured for a Paper-Doll slot and open its sheet.
 *
 * @param {object} sheet
 * @param {string} slotKey
 */
export async function createSlotGearItem(sheet, slotKey) {
  if (!sheet?.isEditable || !sheet.actor) return null;
  const def = GEAR_SLOT_META[slotKey];
  if (!def) return null;

  const itemType = def.browserType || def.itemTypes[0] || "gear";
  const label = SystemUtils.Localize(def.labelKey);
  const system = { equipped: "equipped" };

  if (itemType === "armor") {
    system.isHeadLocation = def.armorLocation === "head";
    system.isBodyLocation = def.armorLocation === "body";
    system.isShield = def.armorLocation === "shield";
  } else if (itemType === "clothing" && def.clothingTypes?.[0]) {
    system.type = def.clothingTypes[0];
  }

  const created = await sheet.actor.createEmbeddedDocuments("Item", [
    {
      name: `${SystemUtils.Localize("CPR.global.generic.new")} ${label}`,
      type: itemType,
      system,
    },
  ]);
  const item = created?.[0];
  item?.sheet?.render({ force: true });
  return item ?? null;
}

/**
 * Open the Cyberpunk 2077 Inventory Slot Equip Picker listing all matching
 * unequipped items already in the actor's Backpack for 1-click equip, plus
 * instant triggers to browse the catalog or create a custom item.
 *
 * @param {object} sheet
 * @param {string} slotKey
 */
export async function openGearSlotPicker(sheet, slotKey) {
  if (!sheet?.actor) return;
  const def = GEAR_SLOT_META[slotKey];
  if (!def) return;

  const actor = sheet.actor;
  const slotLabel = SystemUtils.Localize(def.labelKey);
  const candidates = Array.from(actor.items ?? []).filter(
    (it) => it.system?.equipped !== "equipped" && itemMatchesGearSlot(it, slotKey),
  );

  const canCreate =
    sheet.isEditable &&
    (game.user.isGM ||
      Boolean(game.settings.get(game.system.id, "playersCreateInventory")));

  let listHtml;
  if (candidates.length > 0 && sheet.isEditable) {
    const equipLabel = SystemUtils.Localize(
      "CPR.characterSheet.inventory.equipNow",
    );
    const rows = candidates
      .map((it) => {
        const typeText = SystemUtils.Localize(
          CPR.objectTypes?.[it.type] ?? "CPR.global.itemTypes.gear",
        );
        const detail =
          it.type === "weapon"
            ? `${it.system.damage ?? "1d6"} · ROF ${it.system.rof ?? 1}`
            : it.type === "armor"
              ? `SP ${it.system.isHeadLocation ? it.system.headLocation?.sp : it.system.bodyLocation?.sp}`
              : `x${it.system.amount ?? 1}`;
        return `
          <div class="cpr-ripper-picker-row">
            <img class="cpr-ripper-picker-img" src="${escapeHtml(it.img)}" alt="" />
            <div class="cpr-ripper-picker-info">
              <div class="cpr-ripper-picker-name">${escapeHtml(it.name)}</div>
              <div class="cpr-ripper-picker-meta">
                <span class="cpr-ripper-picker-tag">${escapeHtml(typeText)}</span>
                <span>${escapeHtml(detail)}</span>
              </div>
            </div>
            <button type="button" class="cpr-ripper-picker-install" data-equip-id="${escapeHtml(it.id)}">
              <i class="fa-solid fa-hand"></i> ${escapeHtml(equipLabel)}
            </button>
          </div>`;
      })
      .join("");
    listHtml = `<div class="cpr-ripper-picker-list">${rows}</div>`;
  } else {
    listHtml = `<p class="cpr-ripper-picker-empty">${escapeHtml(
      SystemUtils.Localize("CPR.characterSheet.inventory.noMatchingInBag"),
    )}</p>`;
  }

  const content = `
    <div class="cpr-ripper-picker">
      <div class="cpr-ripper-picker-head">
        <span>${escapeHtml(slotLabel)}</span>
      </div>
      ${listHtml}
    </div>`;

  const buttons = [
    {
      action: "browser",
      icon: "fa-solid fa-store",
      label: SystemUtils.Localize("CPR.characterSheet.inventory.openCatalog"),
    },
  ];
  if (canCreate) {
    buttons.push({
      action: "create",
      icon: "fa-solid fa-plus",
      label: SystemUtils.Localize("CPR.characterSheet.inventory.createItem"),
    });
  }
  buttons.push({
    action: "close",
    icon: "fa-solid fa-xmark",
    label: SystemUtils.Localize("CPR.dialog.common.cancel"),
  });

  let selectedEquipId = null;

  const choice = await DialogV2.wait({
    window: {
      title: `${SystemUtils.Localize("CPR.characterSheet.inventory.equipTitle")} // ${slotLabel}`,
    },
    classes: ["cpr", "cpr-dialog", "cpr-ripper-dialog"],
    position: { width: 440 },
    content,
    buttons,
    rejectClose: false,
    render: (_event, dialog) => {
      const el = dialog?.element ?? dialog;
      el?.querySelectorAll("[data-equip-id]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          selectedEquipId = btn.dataset.equipId;
          await dialog.close();
        });
      });
    },
  });

  if (selectedEquipId) {
    const targetItem =
      actor.getOwnedItem?.(selectedEquipId) ?? actor.items?.get(selectedEquipId);
    if (targetItem) {
      await targetItem.update({ "system.equipped": "equipped" });
    }
    return;
  }
  if (choice === "browser") {
    openGearCatalog(sheet, def.browserType);
  } else if (choice === "create") {
    await createSlotGearItem(sheet, slotKey);
  }
}
