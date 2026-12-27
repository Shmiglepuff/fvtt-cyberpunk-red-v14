import LOGGER from "../../utils/cpr-logger.js";
import {
  ACTOR_INDEX_FIELDS,
  ITEM_INDEX_FIELDS,
  entryFromDocument,
} from "./index/browser-index-fields.js";
import {
  buildBrowserIndexEntries,
  isPackEligible,
  shouldIndexDoc,
} from "./index/browser-index-builder.js";

/**
 * Lazy, session-scoped index coordinator powering CPRDocumentBrowser.
 * Field schemas, entry normalizers, and pack scanning live under
 * `src/modules/apps/browser/index/`.
 */
export default class CPRBrowserIndex {
  static #items = null;

  static #actors = null;

  static #building = { Item: null, Actor: null };

  static #epoch = { Item: 0, Actor: 0 };

  static #hooksRegistered = false;

  static ITEM_FIELDS = ITEM_INDEX_FIELDS;

  static ACTOR_FIELDS = ACTOR_INDEX_FIELDS;

  static async getEntries(docClass) {
    this.#registerHooks();
    const key = docClass === "Actor" ? "Actor" : "Item";
    const cache = this.#cacheFor(key);
    if (cache !== null) return cache;
    if (!this.#building[key]) {
      const buildEpoch = this.#epoch[key];
      const promise = this.#build(key, buildEpoch).finally(() => {
        if (
          this.#epoch[key] === buildEpoch &&
          this.#building[key] === promise
        ) {
          this.#building[key] = null;
        }
      });
      this.#building[key] = promise;
    }
    return this.#building[key];
  }

  static async rebuild() {
    this.#epoch.Item += 1;
    this.#epoch.Actor += 1;
    this.#items = null;
    this.#actors = null;
    this.#building.Item = null;
    this.#building.Actor = null;
  }

  static isPackEligible(pack) {
    return isPackEligible(pack);
  }

  static async #build(docClass, buildEpoch) {
    const entries = await buildBrowserIndexEntries(docClass);
    if (this.#epoch[docClass] === buildEpoch) {
      if (docClass === "Actor") this.#actors = entries;
      else this.#items = entries;
      LOGGER.debug(
        `Document browser indexed ${entries.length} ${docClass} entries`,
      );
    }
    // A save can invalidate the scan while pack indexes are in flight.
    // The pending render must consume the new scan as well.
    if (this.#epoch[docClass] !== buildEpoch) return this.getEntries(docClass);
    return entries;
  }

  static #registerHooks() {
    if (this.#hooksRegistered) return;
    this.#hooksRegistered = true;
    for (const docClass of ["Item", "Actor"]) {
      Hooks.on(`create${docClass}`, (doc) => this.#onCreate(doc));
      Hooks.on(`update${docClass}`, (doc) => this.#onUpdate(doc));
      Hooks.on(`delete${docClass}`, (doc) => this.#onDelete(doc));
    }
  }

  static #cacheFor(docClass) {
    return docClass === "Actor" ? this.#actors : this.#items;
  }

  static #onCreate(doc) {
    if (!doc || doc.isEmbedded || doc.parent) return;
    const cache = this.#cacheFor(doc.documentName);
    if (!cache || !shouldIndexDoc(doc)) return;
    if (cache.some((entry) => entry.uuid === doc.uuid)) return;
    cache.push(entryFromDocument(doc));
  }

  static #onUpdate(doc) {
    if (!doc || doc.isEmbedded || doc.parent) return;
    const cache = this.#cacheFor(doc.documentName);
    if (!cache) return;
    const index = cache.findIndex((entry) => entry.uuid === doc.uuid);
    const viewable = shouldIndexDoc(doc);
    if (index === -1) {
      if (viewable) cache.push(entryFromDocument(doc));
    } else if (viewable) {
      cache[index] = entryFromDocument(doc);
    } else {
      cache.splice(index, 1);
    }
  }

  static #onDelete(doc) {
    if (!doc || doc.isEmbedded || doc.parent) return;
    const cache = this.#cacheFor(doc.documentName);
    if (!cache) return;
    const index = cache.findIndex((entry) => entry.uuid === doc.uuid);
    if (index !== -1) cache.splice(index, 1);
  }
}
