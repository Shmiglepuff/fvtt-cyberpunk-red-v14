import LOGGER from "../../../utils/cpr-logger.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";

/**
 * Compendium index field lists and normalized browser-entry builders for
 * CPRBrowserIndex.
 */

export const ITEM_INDEX_FIELDS = [
  "img",
  "system.type",
  "system.variety",
  "system.style",
  "system.weaponType",
  "system.weaponTechType",
  "system.isFoundational",
  "system.installLocation",
  "system.isWeapon",
  "system.modifiers.secondaryWeapon.configured",
  "system.isElectronic",
  "system.providesHardening",
  "system.isBodyLocation",
  "system.isHeadLocation",
  "system.isShield",
  "system.class",
  "system.blackIceType",
  "system.quality",
  "system.sources",
  "system.brand",
  "system.installedItems",
  "system.ignoredByBrowser",
  "system.price.market",
  "system.rof",
  "system.fireModes.autoFire",
  "system.fireModes.suppressiveFire",
  "system.damage",
  "system.attackmod",
  "system.magazine.max",
  "system.handsReq",
  "system.concealable.concealable",
  "system.bodyLocation.sp",
  "system.headLocation.sp",
  "system.shieldHitPoints.max",
  "system.penalty",
  "system.ablationValue",
  "system.overrides.damage.mode",
  "system.overrides.damage.value",
  "system.humanityLoss.static",
  "system.humanityLoss.roll",
  "system.atk",
  "system.def",
  "system.per",
  "system.spd",
  "system.rez.max",
  "system.floors",
  "system.sdp",
  "system.seats",
  "system.speedCombat",
];

export const ACTOR_INDEX_FIELDS = ["img"];

function translatePackEntryName(pack, indexEntry) {
  const babele = game.babele;
  if (!babele) return indexEntry.name;
  try {
    if (typeof babele.translateField === "function") {
      return (
        babele.translateField("name", pack.metadata.id, indexEntry) ??
        indexEntry.name
      );
    }
    if (typeof babele.translate === "function") {
      return (
        babele.translate(pack.metadata.id, indexEntry)?.name ?? indexEntry.name
      );
    }
  } catch (error) {
    LOGGER.warn(
      `Babele name translation failed for ${pack.metadata.id}: ${error}`,
    );
  }
  return indexEntry.name;
}

function armorLocationFor(source) {
  if (foundry.utils.getProperty(source, "type") !== "armor") return undefined;
  if (foundry.utils.getProperty(source, "system.isShield")) return "shield";
  const body = foundry.utils.getProperty(source, "system.isBodyLocation");
  const head = foundry.utils.getProperty(source, "system.isHeadLocation");
  if (body && head) return "both";
  if (head) return "head";
  if (body) return "body";
  return undefined;
}

function drugTypeFor(source) {
  if (foundry.utils.getProperty(source, "type") !== "drug") return undefined;
  const market = foundry.utils.getProperty(source, "system.price.market");
  if (typeof market !== "number") return undefined;
  return market === 0 ? "pharmaceutical" : "street";
}

function priceCategoryFor(source) {
  const market = foundry.utils.getProperty(source, "system.price.market");
  if (typeof market !== "number") return undefined;
  return Handlebars.helpers.cprGetPriceCategory(market);
}

function buildEntry(
  raw,
  { uuid, name, img, docClass, type, source, sourceLabel },
) {
  return {
    uuid,
    name,
    img,
    docClass,
    type,
    system: raw.system ?? {},
    priceCategory: priceCategoryFor(raw),
    armorLocation: armorLocationFor(raw),
    drugType: drugTypeFor(raw),
    source,
    sourceLabel,
  };
}

export function entryFromDocument(doc) {
  const pack = doc.pack ? game.packs.get(doc.pack) : null;
  return buildEntry(doc, {
    uuid: doc.uuid,
    name: doc.name,
    img: doc.img,
    docClass: doc.documentName,
    type: doc.type,
    source: pack ? pack.metadata.id : "world",
    sourceLabel: pack
      ? pack.metadata.label
      : SystemUtils.Localize("CPR.browser.source.world"),
  });
}

export function entryFromIndex(indexEntry, pack) {
  return buildEntry(indexEntry, {
    uuid: indexEntry.uuid,
    name: translatePackEntryName(pack, indexEntry),
    img: indexEntry.img,
    docClass: pack.documentName,
    type: indexEntry.type,
    source: pack.metadata.id,
    sourceLabel: pack.metadata.label,
  });
}
