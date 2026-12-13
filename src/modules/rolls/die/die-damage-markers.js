/**
 * Non-mutating damage roll markers (`dmg`, `ab`, `cd`) for CPRDie.
 */

const { DiceTerm } = foundry.dice.terms;

function warnMarkerNeedsDamage(modifier) {
  globalThis.ui?.notifications?.warn(
    game.i18n.format("CPR.rolls.modifiers.markerNeedsDamage", { modifier }),
  );
}

/**
 * Evaluate the `dmg` marker: flag as a damage roll and detect critical injury
 * trigger without altering the dice pool or total.
 *
 * @param {CPRDie} die
 * @param {string} modifier
 * @returns {false|void}
 */
export function applyDmgMarker(die, modifier) {
  const match = modifier.match(/^dmg([0-9]+)?([<>=]+)?([0-9]+)?$/i);
  if (!match) return false;
  const [n1, rawOp, n2] = match.slice(1);

  let count;
  let threshold;
  if (n1 !== undefined && Number.parseInt(n1, 10) === 0) {
    count = 0;
    threshold = n2 !== undefined ? Number.parseInt(n2, 10) : die.faces;
  } else if (n1 && !rawOp && !n2) {
    count = 2;
    threshold = Number.parseInt(n1, 10);
  } else {
    count = n1 !== undefined ? Number.parseInt(n1, 10) : 2;
    threshold = n2 !== undefined ? Number.parseInt(n2, 10) : die.faces;
  }
  const op = rawOp || ">=";

  die.options.cprDamage = true;
  die.options.cprDamageCrit = { count, op, threshold };

  const qualifying = die.results.filter(
    (r) => r.active && DiceTerm.compareResult(r.result, op, threshold),
  );
  const isCrit = count > 0 && qualifying.length >= count;
  die.options.cprDamageIsCrit = isCrit;
  if (isCrit) {
    for (const r of qualifying) r.cprDamageCrit = true;
  }
  return undefined;
}

/**
 * Evaluate the `ab` armor-ablation marker.
 *
 * @param {CPRDie} die
 * @param {string} modifier
 * @returns {false|void}
 */
export function applyAblationMarker(die, modifier) {
  const match = modifier.match(/^ab([0-9]+)?$/i);
  if (!match) return false;
  if (!die._cprHasDmg) {
    warnMarkerNeedsDamage(modifier);
    return undefined;
  }
  const [n] = match.slice(1);
  die.options.cprAblation = n !== undefined ? Number.parseInt(n, 10) : 1;
  return undefined;
}

/**
 * Evaluate the `cd` critical bonus damage marker.
 *
 * @param {CPRDie} die
 * @param {string} modifier
 * @returns {false|void}
 */
export function applyCritBonusMarker(die, modifier) {
  const match = modifier.match(/^cd([0-9]+)?$/i);
  if (!match) return false;
  if (!die._cprHasDmg) {
    warnMarkerNeedsDamage(modifier);
    return undefined;
  }
  const [n] = match.slice(1);
  die.options.cprCritBonus = n !== undefined ? Number.parseInt(n, 10) : 5;
  return undefined;
}
