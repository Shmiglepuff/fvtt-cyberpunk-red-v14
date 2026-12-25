import LOGGER from "../cpr-logger.js";
import { DisplayMessage, Localize } from "./i18n-text-utils.js";
import {
  GetCompendiumDocs,
  invalidateCompendiumCache,
} from "./compendium-cache.js";
import {
  GetDvTables,
  GetFolder,
  GetRollTables,
  SetDvTable,
} from "./compendium-dv-tables.js";

/**
 * Compendium lookup facade. Caching lives in `compendium-cache.js`; DV table
 * and folder helpers live in `compendium-dv-tables.js`.
 */

export {
  GetCompendiumDocs,
  GetDvTables,
  GetFolder,
  GetRollTables,
  SetDvTable,
  invalidateCompendiumCache,
};

export function GetCompendiaByType(ptype, ctype = null) {
  if (!game.packs) return [];
  const packs = game.packs.filter((p) => p.metadata.packageType === ptype);
  if (ctype) {
    return packs.filter((p) => p.metadata.type === ctype);
  }
  return packs;
}

export async function GetCompendiumDoc(cname, dname) {
  const comp = game.packs?.get(cname);
  if (!comp) {
    LOGGER.warn(`GetCompendiumDoc: Compendium "${cname}" not found.`);
    return null;
  }
  if (comp.index.size === 0) {
    await comp.getIndex();
  }
  const entry = comp.index.find(
    (i) => i.name === dname || i.flags?.babele?.originalName === dname,
  );
  if (!entry) {
    LOGGER.warn(
      `GetCompendiumDoc: Document "${dname}" not found in "${cname}".`,
    );
    return null;
  }
  return comp.getDocument(entry._id);
}

export function GetCompendiumIdByLabel(label) {
  if (!game.packs) return null;
  const comps = game.packs.filter((p) => p.metadata.label === label);
  if (comps.length > 1) {
    DisplayMessage(
      "warn",
      `${Localize("CPR.messages.duplicateCompendiumLabel")} "${label}"`,
    );
  } else if (comps.length === 0) {
    DisplayMessage(
      "error",
      `${Localize("CPR.messages.noCompendiumLabel")} "${label}"`,
    );
    return null;
  }
  return comps[0].metadata.id;
}

export async function GetCoreSkills() {
  return GetCompendiumDocs(`${game.system.id}.internal_skills`);
}

export async function GetCoreCyberware() {
  return GetCompendiumDocs(`${game.system.id}.internal_cyberware-core`);
}
