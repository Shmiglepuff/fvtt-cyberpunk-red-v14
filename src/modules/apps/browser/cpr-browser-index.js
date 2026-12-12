import CPR from "../../system/config.js";
import LOGGER from "../../utils/cpr-logger.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";

const PACK_INDEX_CONCURRENCY = 8;

/**
 * Run async tasks over `items` with a bounded concurrency pool.
 *
 * @template T, R
 * @param {Array<T>} items
 * @param {number} limit
 * @param {(item: T) => Promise<R>} worker
 * @returns {Promise<Array<R>>}
 */
async function mapWithConcurrency(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  const workerCount = Math.min(limit, items.length);
  const runners = Array.from({ length: workerCount }, async () => {
    while (cursor < items.length) {
      const idx = cursor;
      cursor += 1;
      results[idx] = await worker(items[idx]);
    }
  });
  await Promise.all(runners);
  return results;
}

/**
 * Lazy, session-scoped index powering the document browser (CPRDocumentBrowser).
 */
export default class CPRBrowserIndex {
  /** @type {Array<object>|null} cached Item entries, null until built */
  static #items = null;

  /** @type {Array<object>|null} cached Actor entries, null until built */
  static #actors = null;

  /** @type {{Item: Promise|null, Actor: Promise|null}} in-flight build guards */
  static #building = { Item: null, Actor: null };

  /** @type {{Item: number, Actor: number}} monotonic epoch guards against stale rebuild races */
  static #epoch = { Item: 0, Actor: 0 };

  /** @type {boolean} whether freshness hooks have been wired */
  static #hooksRegistered = false;

  /**
   * Index fields requested from compendium packs for Items.
   * Only fields actually read by filters, stat chips, breadcrumbs, or rows are indexed
   * (omits bulky HTML `system.description.value` and unused `system.amount`).
   */
  static ITEM_FIELDS = [
    "img",
    "system.type",
    "system.variety",
    "system.style",
    "system.weaponType",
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

  /** Index fields requested from compendium packs for Actors. */
  static ACTOR_FIELDS = ["img"];

  /**
   * Return the cached entries for a document class, building the index on first
   * request. Concurrent callers share a single in-flight build.
   *
   * @async
   * @param {"Item"|"Actor"} docClass
   * @returns {Promise<Array<object>>}
   */
  static async getEntries(docClass) {
    this.#registerHooks();
    const key = docClass === "Actor" ? "Actor" : "Item";
    const cache = this.#cacheFor(key);
    if (cache !== null) return cache;
    if (!this.#building[key]) {
      const buildEpoch = this.#epoch[key];
      const promise = this.#build(key, buildEpoch).finally(() => {
        if (this.#epoch[key] === buildEpoch && this.#building[key] === promise) {
          this.#building[key] = null;
        }
      });
      this.#building[key] = promise;
    }
    return this.#building[key];
  }

  /**
   * Discard the cached indices and invalidate any in-flight build via epoch bump.
   *
   * @async
   */
  static async rebuild() {
    this.#epoch.Item += 1;
    this.#epoch.Actor += 1;
    this.#items = null;
    this.#actors = null;
    this.#building.Item = null;
    this.#building.Actor = null;
  }

  /**
   * Build the index for one document class from world docs + visible packs.
   *
   * @async
   * @private
   * @param {"Item"|"Actor"} docClass
   * @param {number} buildEpoch
   * @returns {Promise<Array<object>>}
   */
  static async #build(docClass, buildEpoch) {
    const isActor = docClass === "Actor";
    const fields = isActor ? this.ACTOR_FIELDS : this.ITEM_FIELDS;
    const worldCollection = isActor ? game.actors : game.items;
    const activeCompendia =
      game.settings.get(game.system.id, "browserActiveCompendia") ?? {};
    const entries = [];

    for (const doc of worldCollection) {
      if (this.#shouldIndexDoc(doc, activeCompendia)) {
        entries.push(this.#entryFromDocument(doc));
      }
    }

    const packs = game.packs.filter(
      (pack) =>
        pack.documentName === docClass &&
        this.isPackEligible(pack) &&
        activeCompendia[pack.metadata.id] !== false &&
        (game.user.isGM || pack.visible),
    );

    const results = await mapWithConcurrency(
      packs,
      PACK_INDEX_CONCURRENCY,
      async (pack) => {
        try {
          const index = await pack.getIndex({ fields });
          return { pack, index };
        } catch (error) {
          LOGGER.error(
            `Document browser failed to index pack ${pack.metadata.id}: ${error}`,
          );
          return null;
        }
      },
    );

    for (const result of results) {
      if (!result) continue;
      for (const indexEntry of result.index) {
        if (this.#isExcludedType(docClass, indexEntry.type)) continue;
        if (this.#isIgnoredByBrowser(indexEntry)) continue;
        entries.push(this.#entryFromIndex(indexEntry, result.pack));
      }
    }

    // Only commit the built array if no rebuild() superseded this build.
    if (this.#epoch[docClass] === buildEpoch) {
      if (isActor) this.#actors = entries;
      else this.#items = entries;
      LOGGER.debug(
        `Document browser indexed ${entries.length} ${docClass} entries`,
      );
    }
    return entries;
  }

  /**
   * @private
   * @param {Document} doc
   * @param {object} [activeCompendia]
   * @returns {boolean}
   */
  static #shouldIndexDoc(doc, activeCompendia) {
    if (doc.isEmbedded || doc.parent) return false;
    if (!this.#canView(doc)) return false;
    if (this.#isExcludedType(doc.documentName, doc.type)) return false;
    if (this.#isIgnoredByBrowser(doc)) return false;
    if (!doc.pack) return true;
    const pack = this.#packById(doc.pack);
    return (
      !!pack &&
      this.isPackEligible(pack) &&
      this.#isPackActive(pack, activeCompendia)
    );
  }

  /** @private */
  static #isIgnoredByBrowser(source) {
    return (
      foundry.utils.getProperty(source, "system.ignoredByBrowser") === true
    );
  }

  /** @private */
  static #canView(doc) {
    if (game.user.isGM) return true;
    if (doc.pack) return this.#packById(doc.pack)?.visible ?? false;
    return doc.testUserPermission(game.user, "LIMITED");
  }

  /** @private */
  static #isExcludedType(docClass, type) {
    return docClass === "Item" && CPR.browserExcludedItemTypes.includes(type);
  }

  /**
   * @param {CompendiumCollection} pack
   * @returns {boolean}
   */
  static isPackEligible(pack) {
    if (CPR.browserIgnoredPacks.includes(pack.metadata.id)) return false;
    if (pack.metadata.packageType === "world") return true;
    return pack.metadata.system === game.system.id;
  }

  /** @private */
  static #packById(id) {
    return game.packs.find((pack) => pack.metadata.id === id);
  }

  /** @private */
  static #isPackActive(pack, activeCompendia) {
    const active =
      activeCompendia ??
      game.settings.get(game.system.id, "browserActiveCompendia") ??
      {};
    return active[pack.metadata.id] !== false;
  }

  /** @private */
  static #entryFromDocument(doc) {
    const pack = doc.pack ? this.#packById(doc.pack) : null;
    return this.#entry(doc, {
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

  /** @private */
  static #entryFromIndex(indexEntry, pack) {
    return this.#entry(indexEntry, {
      uuid: indexEntry.uuid,
      name: this.#translateName(pack, indexEntry),
      img: indexEntry.img,
      docClass: pack.documentName,
      type: indexEntry.type,
      source: pack.metadata.id,
      sourceLabel: pack.metadata.label,
    });
  }

  /** @private */
  static #entry(raw, { uuid, name, img, docClass, type, source, sourceLabel }) {
    return {
      uuid,
      name,
      img,
      docClass,
      type,
      system: raw.system ?? {},
      priceCategory: this.#priceCategoryFor(raw),
      armorLocation: this.#armorLocationFor(raw),
      drugType: this.#drugTypeFor(raw),
      source,
      sourceLabel,
    };
  }

  /** @private */
  static #translateName(pack, indexEntry) {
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
          babele.translate(pack.metadata.id, indexEntry)?.name ??
          indexEntry.name
        );
      }
    } catch (error) {
      LOGGER.warn(
        `Babele name translation failed for ${pack.metadata.id}: ${error}`,
      );
    }
    return indexEntry.name;
  }

  /** @private */
  static #armorLocationFor(source) {
    if (foundry.utils.getProperty(source, "type") !== "armor") return undefined;
    if (foundry.utils.getProperty(source, "system.isShield")) return "shield";
    const body = foundry.utils.getProperty(source, "system.isBodyLocation");
    const head = foundry.utils.getProperty(source, "system.isHeadLocation");
    if (body && head) return "both";
    if (head) return "head";
    if (body) return "body";
    return undefined;
  }

  /** @private */
  static #drugTypeFor(source) {
    if (foundry.utils.getProperty(source, "type") !== "drug") return undefined;
    const market = foundry.utils.getProperty(source, "system.price.market");
    if (typeof market !== "number") return undefined;
    return market === 0 ? "pharmaceutical" : "street";
  }

  /** @private */
  static #priceCategoryFor(source) {
    const market = foundry.utils.getProperty(source, "system.price.market");
    if (typeof market !== "number") return undefined;
    return Handlebars.helpers.cprGetPriceCategory(market);
  }

  /** @private */
  static #registerHooks() {
    if (this.#hooksRegistered) return;
    this.#hooksRegistered = true;
    for (const docClass of ["Item", "Actor"]) {
      Hooks.on(`create${docClass}`, (doc) => this.#onCreate(doc));
      Hooks.on(`update${docClass}`, (doc) => this.#onUpdate(doc));
      Hooks.on(`delete${docClass}`, (doc) => this.#onDelete(doc));
    }
  }

  /** @private */
  static #cacheFor(docClass) {
    return docClass === "Actor" ? this.#actors : this.#items;
  }

  /** @private @param {Document} doc */
  static #onCreate(doc) {
    if (!doc || doc.isEmbedded || doc.parent) return;
    const cache = this.#cacheFor(doc.documentName);
    if (!cache || !this.#shouldIndexDoc(doc)) return;
    if (cache.some((entry) => entry.uuid === doc.uuid)) return;
    cache.push(this.#entryFromDocument(doc));
  }

  /** @private @param {Document} doc */
  static #onUpdate(doc) {
    if (!doc || doc.isEmbedded || doc.parent) return;
    const cache = this.#cacheFor(doc.documentName);
    if (!cache) return;
    const index = cache.findIndex((entry) => entry.uuid === doc.uuid);
    const viewable = this.#shouldIndexDoc(doc);
    if (index === -1) {
      if (viewable) cache.push(this.#entryFromDocument(doc));
    } else if (viewable) {
      cache[index] = this.#entryFromDocument(doc);
    } else {
      cache.splice(index, 1);
    }
  }

  /** @private @param {Document} doc */
  static #onDelete(doc) {
    if (!doc || doc.isEmbedded || doc.parent) return;
    const cache = this.#cacheFor(doc.documentName);
    if (!cache) return;
    const index = cache.findIndex((entry) => entry.uuid === doc.uuid);
    if (index !== -1) cache.splice(index, 1);
  }
}
