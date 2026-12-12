/**
 * O(1) actor and speaker resolution helpers for chat cards and listeners.
 */

/**
 * Resolve an Actor (synthetic token actor first, then world actor) in O(1).
 *
 * @param {object} [params]
 * @param {string|null} [params.actorId]
 * @param {string|null} [params.tokenId]
 * @param {Actor|null} [params.actor]
 * @returns {Actor|null}
 */
export function resolveChatActor({ actorId, tokenId, actor } = {}) {
  if (actor) return actor;
  if (tokenId && game.actors?.tokens?.[tokenId]) {
    return game.actors.tokens[tokenId];
  }
  if (actorId) {
    return game.actors?.get?.(actorId) ?? null;
  }
  return null;
}

/**
 * Build a Foundry speaker object from roll/item/damage card data.
 * Supports both `source.entityData` ({ actor, token }) and a direct `source.actor`.
 *
 * @param {object|null|undefined} source
 * @returns {object|undefined}
 */
export function resolveSpeakerFromData(source) {
  if (!source) return undefined;
  let actor = null;
  if (source.entityData !== undefined && source.entityData !== null) {
    actor = resolveChatActor({
      actorId: source.entityData.actor,
      tokenId: source.entityData.token,
    });
  } else if (source.actor) {
    actor = source.actor;
  }
  if (!actor) return undefined;
  return ChatMessage.getSpeaker({ actor });
}
