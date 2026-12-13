import CPRCharacterActorSheet from "./sheet/cpr-character-sheet.js";
import CPRMookActorSheet from "./sheet/cpr-mook-sheet.js";
import SystemUtils from "../utils/cpr-systemUtils.js";
import Container from "../item/mixins/cpr-container.js";
import {
  buildActorRollData,
  canHoldWeapon,
  getEquippedCyberdeck,
  getFreeHands,
  getHands,
  getMultipleOwnedItems,
  getOwnedItem,
  getSkillLevel,
  getStat,
  getUpgradeMods,
  hasItemTypeEquipped,
} from "./blocks/actor-queries.js";
import {
  automaticallyStackItems,
  canStackOnto,
  createEmbeddedItemsPipeline,
  deleteEmbeddedItemsPipeline,
  handleMookDraggedItem,
} from "./blocks/actor-embedded-items.js";
import {
  calcMaxHp,
  calcMaxHumanity,
  calculateDerivedStats,
  getWoundStateMods,
  initActorBonuses,
  setMaxHumanity,
  setWoundState,
} from "./blocks/actor-derived-stats.js";
import {
  installCyberware,
  loseHumanityValue,
  uninstallCyberware,
} from "./blocks/actor-cyberware.js";
import {
  clearLedger,
  deltaLedgerProperty,
  isLedgerProperty,
  listLedgerRecords,
  setLedgerProperty,
} from "./blocks/actor-ledger.js";
import {
  ablateArmor,
  applyActorDamage,
  getArmorPenaltyMods,
  getArmorValue,
  getEquippedArmors,
  reverseActorDamage,
  updateTrackedArmor,
} from "./blocks/actor-armor-damage.js";
import {
  createActorRoll,
  createDeathSaveRoll,
  createFacedownRoll,
  createLuckRoll,
  createStatRoll,
  increaseDeathPenalty,
  processDeathSave,
  resetDeathPenalty,
} from "./blocks/actor-rolls.js";
import {
  copyActorEffect,
  createActorEffect,
  deleteActorEffect,
} from "./blocks/actor-effects.js";

/**
 * CPRActor contains common code between mooks and characters (NPCs and players).
 * Implementation is modularized into 8 focused blocks under `src/modules/actor/blocks/`.
 *
 * @extends {Actor}
 */
export default class CPRActor extends Actor {
  /** @override */
  static async create(data, options) {
    const createData = data;
    const newActor = typeof data.system === "undefined";
    if (!newActor) {
      return super.create(data, options);
    }

    // Preserve caller-supplied items intact (including effects/flags/install slots)
    // and only normalize core skills/cyberware injected for newly created actors.
    const existingItems = Array.isArray(data.items)
      ? data.items.map((item) => foundry.utils.duplicate(item))
      : [];
    const [coreSkills, coreCyberware] = await Promise.all([
      SystemUtils.GetCoreSkills(),
      SystemUtils.GetCoreCyberware(),
    ]);
    const containerTypes = SystemUtils.getDocTypesFromMixin("container");
    const preparedCoreItems = [...coreSkills, ...coreCyberware].map((item) => {
      const updatedSystem = foundry.utils.duplicate(item.system);
      if (containerTypes.includes(item.type)) {
        updatedSystem.installedItems.slots = 7;
        updatedSystem.installedItems.allowedTypes = [
          "itemUpgrade",
          "cyberware",
        ];
      }
      return {
        name: item.name,
        img: item.img,
        type: item.type,
        system: updatedSystem,
      };
    });

    createData.items = existingItems.concat(preparedCoreItems);

    const actor = await super.create(createData, options);
    if (!actor) return actor;

    const installedItems = actor.itemTypes.cyberware
      .filter((cw) => cw.system?.core)
      .map((cw) => cw.id);
    await actor.update({ "system.installedItems.list": installedItems });
    return actor;
  }

  /**
   * Bind the Container mixin once per actor instance (no per-render closure churn).
   *
   * @public
   */
  loadMixins() {
    if (this._cprMixinsBound) return;
    Container.call(this);
    this._cprMixinsBound = true;
  }

  /** @override */
  prepareBaseData() {
    super.prepareBaseData();
    this.loadMixins();
    initActorBonuses(this);
  }

  /** @override */
  prepareDerivedData() {
    super.prepareDerivedData();
    if (!this.compendium) {
      // Pure in-memory calculation — safe for all permission levels including Observers.
      this._calculateDerivedStats();
    }
  }

  /** @override */
  applyActiveEffects(phase) {
    if (!phase || phase === "initial") {
      for (const e of this.allApplicableEffects()) {
        e.determineSuppression();
      }
    }
    return super.applyActiveEffects(phase);
  }

  /** @override */
  async createEmbeddedDocuments(
    embeddedName,
    items,
    context = { createInstalled: true },
  ) {
    const apps = Object.values(this.apps);
    const allowStacking = apps.some(
      (app) =>
        app instanceof CPRCharacterActorSheet ||
        app instanceof CPRMookActorSheet,
    );
    const isMookSheet = apps.some((app) => app instanceof CPRMookActorSheet);

    return createEmbeddedItemsPipeline(
      this,
      embeddedName,
      items,
      context,
      (name, docs, ctx) => super.createEmbeddedDocuments(name, docs, ctx),
      {
        allowStacking,
        disallowDuplicateRoles: true,
        isMookSheet,
      },
    );
  }

  /** @override */
  async deleteEmbeddedDocuments(
    embeddedName,
    ids,
    options = {
      cprIsMigrating: false,
      unloadAmmo: true,
      deleteInstalled: false,
    },
  ) {
    return deleteEmbeddedItemsPipeline(
      this,
      embeddedName,
      ids,
      options,
      (name, deleteIds, opts) =>
        super.deleteEmbeddedDocuments(name, deleteIds, opts),
    );
  }

  _calculateDerivedStats() {
    return calculateDerivedStats(this);
  }

  getWoundState() {
    return this.system.derivedStats.currentWoundState;
  }

  _setWoundState() {
    return setWoundState(this);
  }

  getWoundStateMods() {
    return getWoundStateMods(this);
  }

  async installCyberware(itemId) {
    return installCyberware(this, itemId);
  }

  async uninstallCyberware(itemId, foundationalId, skipConfirm = false) {
    return uninstallCyberware(this, itemId, foundationalId, skipConfirm);
  }

  getOwnedItem(itemId) {
    return getOwnedItem(this, itemId);
  }

  getMultipleOwnedItems(itemIds) {
    return getMultipleOwnedItems(this, itemIds);
  }

  getSkillLevel(skillName) {
    return getSkillLevel(this, skillName);
  }

  processDeathSave(cprRoll) {
    return processDeathSave(this, cprRoll);
  }

  increaseDeathPenalty() {
    return increaseDeathPenalty(this);
  }

  resetDeathPenalty() {
    return resetDeathPenalty(this);
  }

  getStat(statName) {
    return getStat(this, statName);
  }

  /** @override */
  getRollData() {
    return buildActorRollData(this, super.getRollData());
  }

  getUpgradeMods(baseName) {
    return getUpgradeMods(this, baseName);
  }

  clearLedger(prop) {
    return clearLedger(this, prop);
  }

  deltaLedgerProperty(prop, value, reason) {
    return deltaLedgerProperty(this, prop, value, reason);
  }

  setLedgerProperty(prop, value, reason) {
    return setLedgerProperty(this, prop, value, reason);
  }

  listRecords(prop) {
    return listLedgerRecords(this, prop);
  }

  isLedgerProperty(prop) {
    return isLedgerProperty(this, prop);
  }

  getArmorPenaltyMods(stat) {
    return getArmorPenaltyMods(this, stat);
  }

  _getArmorValue(valueType, location) {
    return getArmorValue(this, valueType, location);
  }

  getEquippedArmors(location) {
    return getEquippedArmors(this, location);
  }

  async updateTrackedArmor(location, id = null) {
    return updateTrackedArmor(this, location, id);
  }

  createRoll(type, name) {
    return createActorRoll(this, type, name);
  }

  _createStatRoll(statName) {
    return createStatRoll(this, statName);
  }

  _createFacedownRoll() {
    return createFacedownRoll(this);
  }

  _createDeathSaveRoll() {
    return createDeathSaveRoll(this);
  }

  _createLuckRoll() {
    return createLuckRoll(this);
  }

  hasItemTypeEquipped(itemType) {
    return hasItemTypeEquipped(this, itemType);
  }

  getRoles() {
    return this.itemTypes.role;
  }

  _getHands() {
    return getHands(this);
  }

  _getFreeHands() {
    return getFreeHands(this);
  }

  canHoldWeapon(weapon) {
    return canHoldWeapon(this, weapon);
  }

  getEquippedCyberdeck() {
    return getEquippedCyberdeck(this);
  }

  automaticallyStackItems(newItem) {
    return automaticallyStackItems(this, newItem);
  }

  static _canStackOnto(itemTemplates, itemMatch, newItem) {
    return canStackOnto(itemTemplates, itemMatch, newItem);
  }

  async _applyDamage(
    damage,
    bonusDamage,
    location,
    ablation,
    ammoVariety,
    ignoreArmorPercent,
    ignoreBelowSP,
    damageLethal,
    formData,
  ) {
    return applyActorDamage(
      this,
      damage,
      bonusDamage,
      location,
      ablation,
      ammoVariety,
      ignoreArmorPercent,
      ignoreBelowSP,
      damageLethal,
      formData,
    );
  }

  async _reverseDamage(hpReduction, location, ablation, shieldAblation) {
    return reverseActorDamage(
      this,
      hpReduction,
      location,
      ablation,
      shieldAblation,
    );
  }

  async _ablateArmor(location, ablation) {
    return ablateArmor(this, location, ablation);
  }

  async createEffect(render = true) {
    return createActorEffect(this, render);
  }

  copyEffect(effect) {
    return copyActorEffect(this, effect);
  }

  static async deleteEffect(effect) {
    return deleteActorEffect(effect);
  }

  calcMaxHp() {
    return calcMaxHp(this);
  }

  _calcMaxHumanity() {
    return calcMaxHumanity(this);
  }

  async setMaxHumanity() {
    return setMaxHumanity(this);
  }

  async loseHumanityValue(itemArray, humanityLossType) {
    return loseHumanityValue(this, itemArray, humanityLossType);
  }

  setLifepath(lifepathData) {
    return this.update({ "system.lifepath": lifepathData });
  }

  async handleMookDraggedItem(item) {
    return handleMookDraggedItem(this, item);
  }
}
