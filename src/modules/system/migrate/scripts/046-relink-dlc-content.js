import BaseMigrationScript from "../base-migration-script.js";
import CPRSystemUtils from "../../../utils/cpr-systemUtils.js";
import {
  relinkDlcContent,
  relinkDlcString,
} from "./data/relink-dlc-transformer.js";

export { relinkDlcContent, relinkDlcString };

export default class RelinkDlcContent extends BaseMigrationScript {
  static version = 46;

  static name = "Relink content moved to the DLC module";

  static documentFilters = {
    Item: { types: [], mixins: [] },
    Actor: { types: [], mixins: [] },
  };

  async updateItem(itemData) {
    relinkDlcContent(itemData);
  }

  async updateActor(actorData) {
    // Embedded items are migrated separately by migrateActorData -> updateItem.
    relinkDlcContent(actorData, { skipActorItems: true });
  }

  async _relinkEmbedded(parentDoc, embeddedName, collection) {
    const updates = [];
    for (const document of collection ?? []) {
      const data = document.toObject();
      if (relinkDlcContent(data)) {
        updates.push(data);
      }
    }
    if (updates.length > 0) {
      await parentDoc.updateEmbeddedDocuments(embeddedName, updates, {
        noHook: true,
      });
    }
  }

  async _relinkWorldCompendiumDocuments(
    documentType,
    embeddedCollection,
    embeddedName,
  ) {
    const compendia = CPRSystemUtils.GetCompendiaByType("world", documentType);

    for (const compendium of compendia) {
      const pack = game.packs.get(compendium.metadata.id);
      if (!pack) continue;
      const wasLocked = pack.locked;

      if (wasLocked) await pack.configure({ locked: false });
      try {
        const documents = await pack.getDocuments();
        for (const document of documents) {
          await this._relinkEmbedded(
            document,
            embeddedName,
            document[embeddedCollection],
          );
        }
      } finally {
        if (wasLocked) await pack.configure({ locked: true });
      }
    }
  }

  async migrateMisc() {
    for (const journal of game.journal) {
      await this._relinkEmbedded(journal, "JournalEntryPage", journal.pages);
    }
    await this._relinkWorldCompendiumDocuments(
      "JournalEntry",
      "pages",
      "JournalEntryPage",
    );

    for (const table of game.tables) {
      await this._relinkEmbedded(table, "TableResult", table.results);
    }
    await this._relinkWorldCompendiumDocuments(
      "RollTable",
      "results",
      "TableResult",
    );

    for (const scene of game.scenes) {
      await this._relinkEmbedded(scene, "Tile", scene.tiles);
    }
    await this._relinkWorldCompendiumDocuments("Scene", "tiles", "Tile");

    const macroUpdates = [];
    for (const macro of game.macros ?? []) {
      const data = macro.toObject();
      if (relinkDlcContent(data)) {
        macroUpdates.push(data);
      }
    }
    if (macroUpdates.length > 0) {
      await Macro.updateDocuments(macroUpdates, { noHook: true });
    }
  }
}
