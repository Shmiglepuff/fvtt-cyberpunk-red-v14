import SystemUtils from "../utils/cpr-systemUtils.js";
import { formulaHasRedAndDmg } from "./red-dmg-guard.js";

/**
 * Pure formula inspection and modifier-manipulation utilities for CPRRoll.
 */

const FLAVOR_TAG_RE = /\[[^\]]*\]/g;
const DIE_TERM_RE = /(\d*[dD]\d+)([^\s(){}[\]+\-*/]*)/;

/**
 * Strip bracketed flavor tags while preserving string length via spaces so
 * regex match indices map 1:1 back to the original formula string.
 *
 * @param {string} formula
 * @returns {string}
 */
export function maskFlavorTags(formula) {
  return formula.replace(FLAVOR_TAG_RE, (m) => " ".repeat(m.length));
}

/**
 * Extract the "dXX" denomination from the first die term (ignoring flavor tags).
 *
 * @param {string} formula
 * @returns {string}
 */
export function extractDieDenomination(formula) {
  const masked = maskFlavorTags(String(formula));
  const match = masked.match(/\d*d([0-9]+)/i);
  return match ? `d${match[1]}` : "d10";
}

/**
 * Append a CPR die modifier (`red`, `dmg`, ...) to the first real die term,
 * ignoring bracketed flavor tags and avoiding duplicate `dmg`/`red` appends.
 *
 * @param {string} formula
 * @param {string} modifier
 * @returns {string}
 */
export function appendDieModifierToFormula(formula, modifier) {
  const str = String(formula);
  if (!modifier) return str;

  const masked = maskFlavorTags(str);
  const match = DIE_TERM_RE.exec(masked);
  if (!match) return str;

  const existingMods = match[2] ?? "";
  if (/^dmg/i.test(modifier) && /dmg/i.test(existingMods)) return str;
  if (/^red/i.test(modifier) && /red/i.test(existingMods)) return str;

  const insertAt = match.index + match[0].length;
  return str.slice(0, insertAt) + modifier + str.slice(insertAt);
}

/**
 * Enforce mutual exclusivity of `red` and `dmg` modifiers in a single formula.
 *
 * @param {string} formula
 */
export function assertRedDmgExclusive(formula) {
  if (formulaHasRedAndDmg(formula)) {
    globalThis.ui?.notifications?.warn(
      SystemUtils.Localize("CPR.rolls.modifiers.redDmgExclusive"),
    );
    throw new Error(
      `CPRRoll: red and dmg are mutually exclusive in one formula ("${formula}").`,
    );
  }
}

/**
 * Strip `red` modifiers from all die terms on a roll (used when "Roll Criticals"
 * is unchecked in the roll dialog). Returns true if any term changed.
 *
 * @param {Array<object>} dice
 * @returns {boolean}
 */
export function stripRedModifiersFromDice(dice) {
  let stripped = false;
  for (const term of dice ?? []) {
    if (Array.isArray(term.modifiers) && term.modifiers.length > 0) {
      const nextMods = term.modifiers
        .map((m) => m.replace(/red[0-9]*/gi, ""))
        .filter(Boolean);
      if (nextMods.length !== term.modifiers.length || term._cprHasRed) {
        term.modifiers = nextMods;
        term._cprHasRed = false;
        stripped = true;
      }
    }
  }
  return stripped;
}
