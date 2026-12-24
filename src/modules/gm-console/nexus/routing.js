// Adapted from warhammer-dbc/module/apps/nexus/{context,teleport}.mjs.
// Keep requests independent of Foundry documents for validation and layout tests.
export const districts = [
  "watson",
  "city-center",
  "westbrook",
  "heywood",
  "santo-domingo",
  "pacifica",
  "dogtown",
  "morro-rock",
  "badlands",
];
export const limit = 50;

export function permitted(user, scene, route) {
  return Boolean(
    user &&
    scene &&
    (user.isGM ||
      (route?.open === true &&
        (scene.active || scene.testUserPermission(user, "OBSERVER")))),
  );
}

export function accepts(user, token) {
  return Boolean(
    token &&
    (user.isGM ||
      (!token.hidden &&
        !token.locked &&
        token.actor?.testUserPermission(user, "OWNER"))),
  );
}

export function requestIds(raw) {
  if (
    !Array.isArray(raw) ||
    !raw.length ||
    raw.length > limit ||
    raw.some((id) => typeof id !== "string" || !id)
  )
    return [];
  return [...new Set(raw)];
}

export function routes(route) {
  const list = Array.isArray(route?.districts)
    ? route.districts.filter((k) => districts.includes(k))
    : [];
  return list.length ? [...new Set(list)] : ["other"];
}

export function environment(weather) {
  return (
    {
      lightRain: "rain",
      heavyRain: "rainStorm",
      acidRain: "rain",
      bloodRain: "rain",
      inversionSmog: "fog",
      ashStorm: "fog",
      dustStorm: "fog",
      coldSnap: "snow",
    }[weather] ?? ""
  );
}

export function fractionOfDay(seconds, hour) {
  const current = ((seconds % 86400) + 86400) % 86400;
  return (hour * 3600 - current + 86400) % 86400;
}

// Pack from the entry outwards. Account for scene padding, existing tokens,
// different token footprints and v14 levels. Abort before writing if too full.
export function arrange(scene, entry, records) {
  const g = Number(scene.grid?.size) || 100;
  const d = scene.dimensions ?? {};
  const left = d.sceneX ?? 0,
    top = d.sceneY ?? 0;
  const width = d.sceneWidth || scene.width,
    height = d.sceneHeight || scene.height;
  const level = scene.levels?.get(entry?.level) ?? scene.initialLevel;
  const baseX = entry?.x ?? left + Math.floor(width / (2 * g)) * g;
  const baseY = entry?.y ?? top + Math.floor(height / (2 * g)) * g;
  const rect = (token, x = token.x, y = token.y) => ({
    x,
    y,
    w: Math.max(0.5, token.width || 1) * g,
    h: Math.max(0.5, token.height || 1) * g,
  });
  const used = Array.from(scene.tokens)
    .filter(
      (t) => !t.level || t.level === level?.id || t.level?.id === level?.id,
    )
    .map((t) => rect(t));
  const items = [];
  for (const raw of records) {
    const obj = { ...raw };
    delete obj._id;
    delete obj._regions;
    delete obj._movementHistory;
    obj.level = level?.id ?? null;
    obj.elevation = entry?.elevation ?? level?.elevation?.base ?? 0;
    const { w, h } = rect(obj);
    if (w > width || h > height) return null;
    const bx = Math.min(left + width - w, Math.max(left, baseX));
    const by = Math.min(top + height - h, Math.max(top, baseY));
    let fit;
    for (let ring = 0; !fit && ring < 32; ring++) {
      for (let dy = -ring; dy <= ring && !fit; dy++)
        for (let dx = -ring; dx <= ring; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
          const x = Math.round(bx + dx * g),
            y = Math.round(by + dy * g);
          if (
            x < left ||
            y < top ||
            x + w > left + width ||
            y + h > top + height
          )
            continue;
          if (
            used.some(
              (r) =>
                x < r.x + r.w && r.x < x + w && y < r.y + r.h && r.y < y + h,
            )
          )
            continue;
          fit = rect(obj, x, y);
          break;
        }
    }
    if (!fit) return null;
    used.push(fit);
    obj.x = fit.x;
    obj.y = fit.y;
    items.push(obj);
  }
  return items;
}

export async function moveBatch(from, to, tokens, entry) {
  const records = arrange(
    to,
    entry,
    tokens.map((t) => t.toObject()),
  );
  if (!records) return { error: "full" };
  const ids = tokens.map((t) => t.id);
  const created = await to.createEmbeddedDocuments("Token", records);
  try {
    if (created.length !== ids.length) throw Error("partial creation");
    if (tokens.some((t) => !from.tokens.has(t.id)))
      throw Error("stale selection");
    await from.deleteEmbeddedDocuments("Token", ids);
    if (ids.some((id) => from.tokens.has(id))) throw Error("partial deletion");
  } catch (error) {
    // Do not remove the only remaining copy if the source deletion was partial.
    const rollback = created
      .filter((t, i) => from.tokens.has(ids[i]))
      .map((t) => t.id);
    if (rollback.length) await to.deleteEmbeddedDocuments("Token", rollback);
    throw error;
  }
  return { count: created.length, ids: created.map((t) => t.id) };
}
