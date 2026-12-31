// Distinguish an unlinked token from its parent actor, including on a sheet
// opened from a different scene. Never keep a deleted actor as a fallback.
export function ownedActors(seed) {
  const all = [
    ...game.actors,
    ...(globalThis.canvas?.tokens?.placeables ?? []).map((t) => t.actor),
  ];
  if (
    seed?.isToken &&
    game.scenes.get(seed.token.parent.id)?.tokens.get(seed.token.id)?.actor ===
      seed
  )
    all.push(seed);
  return [
    ...new Map(
      all
        .filter((a) => a?.isOwner && ["character", "mook"].includes(a.type))
        .map((a) => [a.uuid, a]),
    ).values(),
  ].sort((a, b) => a.name.localeCompare(b.name, "ru"));
}
export const actorLabel = (a) =>
  a.isToken
    ? a.name +
      " · " +
      game.i18n.localize("CPR.cityTools.token") +
      " " +
      a.token.name
    : a.name;
