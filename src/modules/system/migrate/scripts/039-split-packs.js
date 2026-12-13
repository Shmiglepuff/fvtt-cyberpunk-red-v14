import CPR from "../../config.js";
import BaseMigrationScript from "../base-migration-script.js";
import CPRSystemUtils from "../../../utils/cpr-systemUtils.js";
import { IMG_MAP, PACK_MAP } from "./data/split-packs-maps.js";

export { IMG_MAP, PACK_MAP };

export default class SplitPacks extends BaseMigrationScript {
  static version = 39;

  static name = "Migrate Image paths and references following pack split";

  static documentFilters = {
    Item: { types: [], mixins: [] },
    Actor: { types: ["character", "mook", "blackIce", "demon"], mixins: [] },
  };

  /*
   * Helper functions
   */

  _processString(str) {
    if (!str) {
      return str;
    }
    const compRegex =
      /@UUID\[Compendium\.cyberpunk-red-core\.([a-zA-Z0-9_-]*)\.([a-zA-Z]*)\.([a-zA-Z0-9]*)\]/g;
    return str.replace(compRegex, (match, _, type, itemId) => {
      const newPack = PACK_MAP[itemId];
      if (newPack) {
        return `@UUID[Compendium.cyberpunk-red-core.${newPack}.${type}.${itemId}]`;
      }
      return match;
    });
  }

  async _updatePageContent(doc) {
    const updates = [];
    for (const page of doc.pages ?? []) {
      const newText = this._processString(page.text?.content);
      if (newText !== page.text?.content) {
        updates.push({ _id: page.id, "text.content": newText });
      }
    }
    if (updates.length > 0) {
      await doc.updateEmbeddedDocuments("JournalEntryPage", updates, {
        noHook: true,
      });
    }
  }

  async _updateTableResult(doc) {
    const updates = [];
    for (const result of doc.results ?? []) {
      const update = {};
      const uuid = result.documentUuid;
      if (
        typeof uuid === "string" &&
        uuid.startsWith("Compendium.cyberpunk-red-core.")
      ) {
        // Foundry v14 TableResult stores references in `documentUuid`:
        // Compendium.<pkg>.<pack>.<DocumentType>.<id>
        const parts = uuid.split(".");
        const itemId = parts[parts.length - 1];
        const newComp = PACK_MAP[itemId];
        if (newComp && parts.length >= 5) {
          parts[2] = newComp;
          update.documentUuid = parts.join(".");
        }
      } else if (result.documentId && PACK_MAP[result.documentId]) {
        update.documentCollection = `cyberpunk-red-core.${PACK_MAP[result.documentId]}`;
      }

      const { img } = result;
      if (IMG_MAP[img]) {
        update.img = IMG_MAP[img];
      }

      if (Object.keys(update).length) {
        updates.push({ _id: result.id, ...update });
      }
    }
    if (updates.length > 0) {
      await doc.updateEmbeddedDocuments("TableResult", updates, {
        noHook: true,
      });
    }
  }

  static _filterEligibleModuleComps(moduleComps) {
    const app = game.cpr?.MigrationRunner?.app;
    // Match by selected module IDs (`modChoiceIds`) so user-selected modules'
    // JournalEntry and RollTable packs are also migrated (modPackChoiceIds only
    // lists Actor/Item/Scene packs).
    const allowedModuleIds = new Set(app?.modChoiceIds ?? []);
    const allowedModPackIds = new Set(app?.modPackChoiceIds ?? []);
    const ignoredModules = new Set(CPR.migrationIgnoredModules ?? []);
    return moduleComps.filter(
      (comp) =>
        !ignoredModules.has(comp.metadata.packageName) &&
        (allowedModuleIds.has(comp.metadata.packageName) ||
          allowedModPackIds.has(comp.metadata.id)),
    );
  }

  /*
   * Migrations
   */

  async updateItem(doc) {
    const { img } = doc;
    if (IMG_MAP[img]) {
      doc.img = IMG_MAP[img];
    }
    if (doc.system?.description?.value) {
      doc.system.description.value = this._processString(
        doc.system.description.value,
      );
    }
  }

  async updateActor(doc) {
    if (["character", "mook"].includes(doc.type)) {
      if (doc.system?.information?.notes) {
        doc.system.information.notes = this._processString(
          doc.system.information.notes,
        );
      }

      const lifepath = doc.system?.lifepath;
      if (lifepath && typeof lifepath === "object") {
        for (const lp of Object.keys(lifepath)) {
          lifepath[lp] = this._processString(lifepath[lp]);
        }
      }

      const lifestyle = doc.system?.lifestyle;
      if (lifestyle && typeof lifestyle === "object") {
        for (const ls of Object.keys(lifestyle)) {
          const entry = lifestyle[ls];
          if (!entry || typeof entry !== "object") continue;
          if ("description" in entry) {
            entry.description = this._processString(entry.description);
          }
          if ("desription" in entry) {
            entry.desription = this._processString(entry.desription);
          }
        }
      }
    }

    if (["demon", "blackIce"].includes(doc.type) && doc.system?.notes) {
      doc.system.notes = this._processString(doc.system.notes);
    }
  }

  async _withUnlockedPack(packId, handler) {
    const pack = game.packs.get(packId);
    if (!pack) return;
    const wasLocked = pack.locked;
    if (wasLocked) {
      await pack.configure({ locked: false });
    }
    try {
      const docs = await pack.getDocuments();
      for (const doc of docs) {
        await handler(doc);
      }
    } finally {
      if (wasLocked) {
        await pack.configure({ locked: true });
      }
    }
  }

  async migrateMisc() {
    /*
     * Journals
     */
    const journalsWorldComp = CPRSystemUtils.GetCompendiaByType(
      "world",
      "JournalEntry",
    );
    const journalsModuleComp = SplitPacks._filterEligibleModuleComps(
      CPRSystemUtils.GetCompendiaByType("module", "JournalEntry"),
    );

    for (const journal of game.journal) {
      await this._updatePageContent(journal);
    }
    for (const comp of [...journalsWorldComp, ...journalsModuleComp]) {
      await this._withUnlockedPack(comp.metadata.id, (doc) =>
        this._updatePageContent(doc),
      );
    }

    /*
     * RollTables
     */
    const tablesWorldComp = CPRSystemUtils.GetCompendiaByType(
      "world",
      "RollTable",
    );
    const tablesModuleComp = SplitPacks._filterEligibleModuleComps(
      CPRSystemUtils.GetCompendiaByType("module", "RollTable"),
    );

    for (const table of game.tables) {
      await this._updateTableResult(table);
    }
    for (const comp of [...tablesWorldComp, ...tablesModuleComp]) {
      await this._withUnlockedPack(comp.metadata.id, (doc) =>
        this._updateTableResult(doc),
      );
    }

    /*
     * Scenes
     */
    const scenesWorldComp = CPRSystemUtils.GetCompendiaByType("world", "Scene");
    const scenesModuleComp = SplitPacks._filterEligibleModuleComps(
      CPRSystemUtils.GetCompendiaByType("module", "Scene"),
    );

    const migrateSceneTiles = async (scene) => {
      const updates = [];
      for (const tile of scene.tiles ?? []) {
        const img = tile.texture?.src;
        if (IMG_MAP[img]) {
          updates.push({ _id: tile.id, "texture.src": IMG_MAP[img] });
        }
      }
      if (updates.length > 0) {
        await scene.updateEmbeddedDocuments("Tile", updates, { noHook: true });
      }
    };

    for (const scene of game.scenes) {
      await migrateSceneTiles(scene);
    }
    for (const comp of [...scenesWorldComp, ...scenesModuleComp]) {
      await this._withUnlockedPack(comp.metadata.id, migrateSceneTiles);
    }
  }
}
