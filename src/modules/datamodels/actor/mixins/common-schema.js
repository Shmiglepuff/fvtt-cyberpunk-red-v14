import CPRSystemDataModel from "../../system-data-model.js";
import SystemUtils from "../../../utils/cpr-systemUtils.js";
import CPRMod from "../../../rolls/cpr-modifiers.js";

import StatSchema from "../components/stat-schema.js";
import DerivedStatsSchema from "../components/derivedStats-schema.js";
import ExternalResourceSchema from "../components/external-resource-schema.js";
import LedgerSchema from "../components/ledger-schema.js";
import ActorWeaponsSchema from "../components/weapons-schema.js";

export default class CommonSchema extends CPRSystemDataModel {
  static mixinName = "common";

  static defineSchema() {
    const { fields } = foundry.data;
    const includeMax = true;
    return {
      /**
       *  !IMPORTANT!
       *
       *  Do not alphabetise these, we need them in this order to order them
       *  correctly on the character sheet.
       */
      stats: new fields.SchemaField({
        int: new fields.SchemaField(StatSchema.defineSchema()),
        ref: new fields.SchemaField(StatSchema.defineSchema()),
        dex: new fields.SchemaField(StatSchema.defineSchema()),
        tech: new fields.SchemaField(StatSchema.defineSchema()),
        cool: new fields.SchemaField(StatSchema.defineSchema()),
        will: new fields.SchemaField(StatSchema.defineSchema()),
        luck: new fields.SchemaField(StatSchema.defineSchema({ includeMax })),
        move: new fields.SchemaField(StatSchema.defineSchema()),
        body: new fields.SchemaField(StatSchema.defineSchema()),
        emp: new fields.SchemaField(
          StatSchema.defineSchema({ includeMax, min: -10 }),
        ),
      }),
      externalData: new fields.SchemaField({
        currentArmorBody: new fields.SchemaField(
          ExternalResourceSchema.defineSchema(),
        ),
        currentArmorHead: new fields.SchemaField(
          ExternalResourceSchema.defineSchema(),
        ),
        currentArmorShield: new fields.SchemaField(
          ExternalResourceSchema.defineSchema(),
        ),
        currentWeapon: new fields.SchemaField(
          ExternalResourceSchema.defineSchema(),
        ),
      }),
      derivedStats: new fields.EmbeddedDataField(DerivedStatsSchema),
      information: new fields.SchemaField({
        alias: new fields.HTMLField({ initial: "" }),
        description: new fields.HTMLField({ initial: "" }),
        history: new fields.HTMLField({ initial: "" }),
        notes: new fields.HTMLField({ initial: "" }),
      }),
      reputation: new fields.SchemaField(LedgerSchema.defineSchema()),
      roleInfo: new fields.SchemaField({
        activeNetRole: new fields.DocumentIdField({
          required: true,
          blank: true,
        }),
        activeRole: new fields.StringField({
          required: true,
          blank: true,
        }),
      }),
      weapons: new fields.EmbeddedDataField(ActorWeaponsSchema),
    };
  }

  /**
   * Retrieves a structured collection of skills from the actor to display
   * level, base, and modifier totals.
   *
   * `level` is the level of the skill item
   * `base` is the level of the relevant STAT
   * `mods` are the total relevant mods applied by Active Effects.
   *        We only count those that add/subtract from a skill and if an
   *        Active Effect is situational we only count the ones that are
   *        on by default.
   *
   * NOTE: This may need refactoring if/when we introduce overrides
   *       like `set` for things like `Skill Chips`.
   *
   * @returns {Object} An object representing the collection of skills.
   * Each key in this object is a slugified version of the skill name,
   *
   * Example of returned object structure:
   * {
   *   "skillName": {
   *     level: Number,
   *     base: Number,
   *     mods: Number
   *   },
   *   ...
   * }
   */
  get skills() {
    const cached = skillsMicrotaskCache.get(this);
    if (cached) return cached;

    const actor = this.parent;
    const skills = actor?.itemTypes?.skill ?? [];
    const effects = actor ? Array.from(actor.allApplicableEffects()) : [];
    const allMods = CPRMod.getAllModifiers(effects);

    // Index all applicable add/subtract skill bonuses in a single O(M) pass.
    const modTotalsBySlug = new Map();
    for (const mod of allMods) {
      if (mod.isSituational && !mod.onByDefault) continue;
      if (mod.changeMode !== 2 && mod.changeType !== "add" && mod.changeType !== "subtract") {
        continue;
      }
      if (typeof mod.key !== "string" || !mod.key.startsWith("bonuses.")) {
        continue;
      }
      const slug = mod.key.slice("bonuses.".length);
      const delta =
        mod.changeType === "subtract" ? -Math.abs(mod.value) : mod.value;
      if (Number.isFinite(delta)) {
        modTotalsBySlug.set(slug, (modTotalsBySlug.get(slug) ?? 0) + delta);
      }
    }

    const output = {};
    for (const skill of skills) {
      const slug = SystemUtils.slugify(skill.name);
      output[slug] = {
        level: skill.system.level,
        stat: actor.system.stats[skill.system.stat]?.value ?? 0,
        mods: modTotalsBySlug.get(slug) ?? 0,
      };
    }

    skillsMicrotaskCache.set(this, output);
    queueMicrotask(() => skillsMicrotaskCache.delete(this));
    return output;
  }
}

const skillsMicrotaskCache = new WeakMap();
