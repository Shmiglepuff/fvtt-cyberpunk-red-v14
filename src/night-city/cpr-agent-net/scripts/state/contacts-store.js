/**
 * Unified Contact & Persona Directory (v2):
 * Combines Foundry VTT Actors (Player Characters + GM NPCs/Mooks) with live
 * Eurobucks & Humanity / Cyberpsychosis telemetry, Iconic Night City 2077 NPCs,
 * and custom GM-created NPC contacts.
 */

import { MODULE_ID } from "../data/constants.js";
import { makeId, normalizeHandle, safeMediaUrl } from "./utils.js";
import { tradeBase } from "./trade-roll.js";

const DEFAULT_AVATAR = `systems/cyberpunk-red-core/night-city/${MODULE_ID}/assets/avatars/npc-viktor.webp`;

// Keep the sheet portrait, social identity and holo-call picture independent.
// Foundry paths can contain Cyrillic characters. Keep separators and existing escapes.
export function portraitPath(value) {
  const raw = String(value ?? "").trim();
  if (!raw || raw.length > 2048 || /^(?:data:|blob:|file:|\/\/)/i.test(raw)) return "";
  const encoded = raw.toWellFormed().replace(/[^\x20-\x7e]+/gu, (s) => encodeURIComponent(s));
  return safeMediaUrl(encoded);
}

export function actorPhotos(actor) {
  const profile = portraitPath(actor?.flags?.[MODULE_ID]?.["profileImage"]);
  const call = portraitPath(actor?.flags?.[MODULE_ID]?.["callImage"]);
  const avatar = profile || portraitPath(actor.img) || safeMediaUrl(actor.img) || DEFAULT_AVATAR;
  return { profile, call, avatar, callAvatar: call || avatar };
}

/**
 * Compute cyberpsychosis glitch risk directly from a `cyberpunk-red-core` Actor's Humanity.
 */
export function readActorHumanity(actor) {
  const hum = actor?.system?.derivedStats?.humanity;
  if (!hum || typeof hum !== "object") {
    return { value: null, max: null, cyberpsychosis: false };
  }
  const value = Number(hum.value);
  const max = Number(hum.max);
  if (!Number.isFinite(value)) {
    return { value: null, max: null, cyberpsychosis: false };
  }
  const lowThreshold = Number.isFinite(max) && max > 0 ? Math.min(20, Math.floor(max * 0.3)) : 20;
  return {
    value: Math.trunc(value),
    max: Number.isFinite(max) ? Math.trunc(max) : 50,
    cyberpsychosis: value <= lowThreshold,
  };
}

/**
 * Convert a Foundry Actor document into an Agent Contact record.
 */
export function actorToContact(actor, users = []) {
  if (!actor?.id) return null;
  if (actor.type === "container" || actor.type === "blackIce" || actor.type === "demon") {
    return null;
  }

  const ownerUser = users.find((u) => !u.isGM && (u.character?.id === actor.id || u.character === actor.id));
  const hasPlayerOwner =
    Boolean(ownerUser) ||
    users.some((u) => !u.isGM && (actor.ownership?.[u.id] >= 3 || actor.testUserPermission?.(u, "OWNER")));

  const isPlayer = hasPlayerOwner || actor.type === "character";
  const roleVal =
    actor.system?.roleInfo?.activeRole || actor.system?.role || (isPlayer ? "Edgerunner" : "NPC");
  const wealthVal = Number(actor.system?.wealth?.value ?? 0);
  const humanity = readActorHumanity(actor);
  const { avatar, callAvatar } = actorPhotos(actor);

  return {
    id: `actor-${actor.id}`,
    actorId: actor.id,
    kind: isPlayer ? "player" : "npc",
    source: "foundry-actor",
    name: String(actor.name || "Unknown Merc").slice(0, 60),
    handle: normalizeHandle(actor.name, "merc"),
    role: String(roleVal).slice(0, 40),
    faction: ownerUser ? ownerUser.name : isPlayer ? "Crew" : "Night City",
    district: "watson",
    avatar,
    callAvatar,
    verified: isPlayer,
    online: ownerUser ? Boolean(ownerUser.active) : true,
    statusText: ownerUser ? `${ownerUser.name}` : isPlayer ? "Neuroport Link Active" : "CitiNet Contact",
    bio: "",
    ownerUserId: ownerUser?.id || "",
    eurobucks: Number.isFinite(wealthVal) ? Math.trunc(wealthVal) : 0,
    humanity,
    defaultSubscribed: false,
    mapPinId: "",
    baseFollowers: isPlayer ? 128 : 42,
  };
}

/**
 * Normalize a custom / starter NPC contact record.
 */
export function normalizeCustomContact(raw) {
  const name =
    String(raw?.name ?? "")
      .trim()
      .slice(0, 60) || "Unknown Contact";
  return {
    id: String(raw?.id || makeId("npc")).slice(0, 64),
    actorId: String(raw?.actorId || ""),
    kind: raw?.kind === "player" ? "player" : "npc",
    source: "custom",
    tradeBase: tradeBase(raw?.tradeBase),
    name,
    handle: normalizeHandle(raw?.handle || name, "nc_npc"),
    role: String(raw?.role ?? "NPC")
      .trim()
      .slice(0, 40),
    faction: String(raw?.faction ?? "Night City")
      .trim()
      .slice(0, 48),
    district: String(raw?.district ?? "watson")
      .trim()
      .slice(0, 32),
    avatar: safeMediaUrl(raw?.avatar) || DEFAULT_AVATAR,
    verified: Boolean(raw?.verified),
    online: raw?.online !== false,
    statusText: String(raw?.statusText ?? "")
      .trim()
      .slice(0, 90),
    bio: String(raw?.bio ?? "")
      .trim()
      .slice(0, 260),
    ownerUserId: "",
    eurobucks: Number.isFinite(Number(raw?.eurobucks)) ? Math.trunc(Number(raw?.eurobucks)) : 0,
    humanity: { value: null, max: null, cyberpsychosis: false },
    defaultSubscribed: Boolean(raw?.defaultSubscribed),
    mapPinId: String(raw?.mapPinId || ""),
    baseFollowers: Math.max(0, Number.parseInt(raw?.baseFollowers ?? 250, 10) || 0),
  };
}

export function buildContactsDirectory(worldState, actors = [], users = []) {
  const map = new Map();

  for (const actor of actors) {
    const contact = actorToContact(actor, users);
    if (contact) map.set(contact.id, contact);
  }

  for (const raw of worldState?.customContacts ?? []) {
    const contact = normalizeCustomContact(raw);
    if (contact.actorId && map.has(`actor-${contact.actorId}`)) {
      const base = map.get(`actor-${contact.actorId}`);
      map.set(base.id, {
        ...base,
        handle: contact.handle || base.handle,
        role: contact.role || base.role,
        faction: contact.faction || base.faction,
        verified: contact.verified || base.verified,
        tradeBase: contact.tradeBase ?? base.tradeBase,
        bio: contact.bio || base.bio,
        district: contact.district || base.district,
        statusText: contact.statusText || base.statusText,
        mapPinId: contact.mapPinId || base.mapPinId,
      });
    } else {
      map.set(contact.id, contact);
    }
  }

  return [...map.values()].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "player" ? -1 : 1;
    if (a.online !== b.online) return a.online ? -1 : 1;
    return a.name.localeCompare(b.name, "ru");
  });
}

export function resolveActivePersona({ user, contacts, preferredPersonaId = "" }) {
  const byId = new Map(contacts.map((c) => [c.id, c]));

  if (user?.isGM) {
    if (preferredPersonaId && byId.has(preferredPersonaId)) {
      return byId.get(preferredPersonaId);
    }
    return (
      byId.get("npc-rogue") ||
      contacts.find((c) => c.kind === "npc") ||
      contacts[0] ||
      buildFallbackUserPersona(user)
    );
  }

  if (user?.character?.id && byId.has(`actor-${user.character.id}`)) {
    return byId.get(`actor-${user.character.id}`);
  }
  if (typeof user?.character === "string" && byId.has(`actor-${user.character}`)) {
    return byId.get(`actor-${user.character}`);
  }

  if (preferredPersonaId && byId.has(preferredPersonaId)) {
    const candidate = byId.get(preferredPersonaId);
    if (candidate.ownerUserId === user?.id) return candidate;
  }

  const owned = contacts.find((c) => c.ownerUserId === user?.id);
  if (owned) return owned;

  return buildFallbackUserPersona(user);
}

export function buildFallbackUserPersona(user) {
  const name = String(user?.name || "Netrunner");
  return {
    id: `user-${user?.id || "local"}`,
    actorId: "",
    kind: "player",
    source: "user",
    name,
    handle: normalizeHandle(name, "runner"),
    role: user?.isGM ? "NetWatch / GM" : "Edgerunner",
    faction: "Night City",
    district: "watson",
    avatar: safeMediaUrl(user?.avatar) || DEFAULT_AVATAR,
    verified: Boolean(user?.isGM),
    online: true,
    statusText: "Neuroport Online",
    bio: "",
    ownerUserId: user?.id || "",
    eurobucks: 0,
    humanity: { value: null, max: null, cyberpsychosis: false },
    defaultSubscribed: false,
    mapPinId: "",
    baseFollowers: 15,
  };
}

export function upsertCustomContact(worldState, rawContact) {
  const clean = normalizeCustomContact(rawContact);
  const existing = (worldState.customContacts ?? []).filter((c) => c.id !== clean.id);
  return {
    ...worldState,
    customContacts: [clean, ...existing],
  };
}

export function deleteCustomContact(worldState, contactId) {
  return {
    ...worldState,
    customContacts: (worldState.customContacts ?? []).filter((c) => c.id !== contactId),
  };
}
