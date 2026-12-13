/**
 * WeakMap cache for pre-parsed DV range bands (`[[start, end, dv], ...]`) so
 * the 60 FPS ruler waypoint callback never allocates or splits strings per frame.
 *
 * @type {WeakMap<object, Array<[number, number, string]>>}
 */
const parsedDvBandsCache = new WeakMap();

function getParsedDvBands(table) {
  if (!table || typeof table !== "object") return [];
  let bands = parsedDvBandsCache.get(table);
  if (bands) return bands;

  bands = [];
  for (const [range, rawDv] of Object.entries(table)) {
    const [startStr, endStr] = range.split("_");
    const start = Number(startStr);
    const end = Number(endStr);
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    const dv = typeof rawDv === "object" && rawDv !== null ? rawDv.description : rawDv;
    bands.push([start, end, dv]);
  }
  parsedDvBandsCache.set(table, bands);
  return bands;
}

export default function overrideRulerFunctions() {
  // Patch the ruler class prototype directly rather than a live instance from
  // `canvas.controls.ruler` — the latter is null when no scene is active.
  const proto = CONFIG.Canvas?.rulerClass?.prototype;
  const originalContext = proto?._getWaypointLabelContext;
  if (typeof originalContext !== "function" || originalContext.__cprWrapped) {
    return;
  }

  const wrappedContext = function (waypoint, state) {
    const context = originalContext.call(this, waypoint, state);
    if (!context) return context;

    if (this.user?.isSelf) {
      const token = canvas.tokens?.controlled?.[0];
      const dvTableFlag = token?.document?.getFlag(
        game.system.id,
        "cprDvTable",
      );
      if (dvTableFlag?.table) {
        const rawTotal =
          waypoint?.measurement?.distance ?? context.distance?.total;
        const rawDistance =
          typeof rawTotal === "string"
            ? Number(rawTotal.replace(/[\s,\u00A0]/g, ""))
            : Number(rawTotal);
        if (Number.isFinite(rawDistance)) {
          // Round fractional diagonal/gridless distances up to the nearest whole
          // unit so distances like 6.4m match band 7_12 instead of falling into
          // the integer gap between 0_6 and 7_12.
          const lookupDistance =
            rawDistance > 0 ? Math.ceil(rawDistance) : rawDistance;
          const bands = getParsedDvBands(dvTableFlag.table);
          let dv = null;
          for (const [start, end, bandDv] of bands) {
            if (lookupDistance >= start && lookupDistance <= end) {
              dv = bandDv;
              break;
            }
          }
          if (dv) {
            const labelName = String(dvTableFlag.name ?? "").replace(
              /^DV /,
              "",
            );
            context.dvLabel = `DV: ${dv} ${labelName}`.trim();
          }
        }
      }
    }

    return context;
  };
  wrappedContext.__cprWrapped = true;
  proto._getWaypointLabelContext = wrappedContext;
}

const foundryValidate = foundry.abstract.DataModel.prototype.validate;

/**
 * Override for the validate function of Foundry's DataModel.
 * If migration is pending/running, bypass validation so legacy documents load.
 *
 * @param {object} options
 * @returns {boolean}
 */
export function validateOverride(options) {
  const runner = game?.cpr?.MigrationRunner;
  if (runner) {
    // During pre-ready collection hydration on a lost-stamp world, collections
    // start empty so `needsMigration` would temporarily evaluate false and reject
    // legacy documents into `invalidDocumentIds`. Bypass validation until `ready`.
    if (runner.currentDataModelVersion === null && !game?.ready) return true;
    if (runner.needsMigration) return true;
  }
  return foundryValidate.call(this, options);
}
