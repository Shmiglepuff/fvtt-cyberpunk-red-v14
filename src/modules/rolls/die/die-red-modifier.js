/**
 * Cyberpunk RED `red` check-die critical modifier (explode on max, implode on
 * natural 1 unless `cprIgnoreCritFail` is enabled for Solo Fumble Recovery)
 * and grouped keep/drop helper.
 */

/**
 * Evaluate the `red` check-die critical modifier on a CPRDie term.
 *
 * @param {CPRDie} die
 * @param {string} modifier
 * @returns {Promise<false|void>}
 */
export async function applyRedModifier(die, modifier) {
  const match = modifier.match(/^red([0-9]+)?$/i);
  if (!match) return false;
  const [rawThreshold] = match.slice(1);
  const parsedThreshold =
    rawThreshold !== undefined ? Number.parseInt(rawThreshold, 10) : die.faces;
  // Clamp threshold >= 2 so `red0`/`red1` cannot make natural 1s explode instead of implode.
  const threshold = Math.max(2, parsedThreshold);

  // A d1 is degenerate: ignore `red` entirely.
  if (die.faces <= 1) return undefined;

  const ignoreCritFail = Boolean(die.options?.cprIgnoreCritFail);
  const targets = die.results.filter((r) => r.active && !r.cprProcessed);
  for (const result of targets) {
    result.cprProcessed = true;
    const parentIndex = die.results.indexOf(result);
    if (result.result >= threshold) {
      result.exploded = true;
      const bonus = await die.roll();
      bonus.cprProcessed = true;
      bonus.cprBonus = true;
      bonus.cprSuccess = true;
      bonus.cprParentIndex = parentIndex;
    } else if (
      result.result === 1 &&
      ignoreCritFail &&
      die.options.corgoRecovery
    ) {
      result.count = 2;
    } else if (result.result === 1 && !ignoreCritFail) {
      const penalty = await die.roll();
      penalty.cprProcessed = true;
      penalty.cprBonus = true;
      penalty.cprFailure = true;
      penalty.count = -1 * penalty.result;
      penalty.cprParentIndex = parentIndex;
    }
  }
  return undefined;
}

/**
 * Group each `red` explode/implode die with its parent during keep/drop so
 * both are ranked by their combined value and kept/dropped together.
 *
 * @param {CPRDie} die
 * @param {Function} runCore
 * @returns {void|false}
 */
export function runGroupedKeepDrop(die, runCore) {
  const groups = new Map();
  for (const r of die.results) {
    if (r.cprBonus && Number.isInteger(r.cprParentIndex)) {
      const list = groups.get(r.cprParentIndex) ?? [];
      list.push(r);
      groups.set(r.cprParentIndex, list);
    }
  }
  if (groups.size === 0) return runCore();

  const folded = [];
  for (const [parentIndex, added] of groups) {
    const parent = die.results[parentIndex];
    if (!parent) continue;
    const delta = added.reduce((t, r) => t + (r.count ?? r.result), 0);
    folded.push({ parent, added, origResult: parent.result });
    parent.result += delta;
    added.forEach((r) => {
      r.active = false;
    });
  }

  try {
    return runCore();
  } finally {
    for (const { parent, added, origResult } of folded) {
      parent.result = origResult;
      added.forEach((r) => {
        r.active = parent.active;
        r.discarded = !parent.active;
      });
    }
  }
}
