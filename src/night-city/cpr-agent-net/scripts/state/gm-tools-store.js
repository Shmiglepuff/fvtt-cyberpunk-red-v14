/**
 * GM Control Deck Store:
 * 1. Scripted Drafts / Triggers — GMs prep NPC messages, CitiNet posts, N54 alerts,
 *    or Holo-Calls before session and fire them live in 1 click.
 * 2. Blackwall Signal Jammer — GM jams all players or specific personas (2077 Neuroport mechanic).
 */

import { makeId, safeMediaUrl } from "./utils.js";

export function normalizeJammer(raw) {
  return {
    allJammed: Boolean(raw?.allJammed),
    jammedIds: Array.isArray(raw?.jammedIds) ? [...new Set(raw.jammedIds.filter(Boolean))] : [],
    reason: String(raw?.reason || "").trim().slice(0, 120),
  };
}

export function isPersonaJammed(worldState, personaId, { isGM = false } = {}) {
  if (isGM) return false;
  const jam = normalizeJammer(worldState?.jammer);
  if (jam.allJammed) return true;
  return Boolean(personaId && jam.jammedIds.includes(personaId));
}

export function updateJammer(worldState, patch = {}) {
  const cur = normalizeJammer(worldState?.jammer);
  const next = {
    allJammed: typeof patch.allJammed === "boolean" ? patch.allJammed : cur.allJammed,
    jammedIds: Array.isArray(patch.jammedIds)
      ? [...new Set(patch.jammedIds.filter(Boolean))]
      : cur.jammedIds,
    reason: typeof patch.reason === "string" ? patch.reason.trim().slice(0, 120) : cur.reason,
  };
  return { ...worldState, jammer: next };
}

export function togglePersonaJam(worldState, personaId) {
  const cur = normalizeJammer(worldState?.jammer);
  const set = new Set(cur.jammedIds);
  if (set.has(personaId)) set.delete(personaId);
  else set.add(personaId);
  return updateJammer(worldState, { jammedIds: [...set] });
}

export function saveGmDraft(worldState, rawDraft, now = Date.now()) {
  const kind = ["message", "post", "news", "breach"].includes(rawDraft?.kind)
    ? rawDraft.kind
    : "post";
  const draft = {
    id: String(rawDraft?.id || makeId("draft")),
    kind,
    label: String(rawDraft?.label || "").trim().slice(0, 72) || "Draft",
    senderId: String(rawDraft?.senderId || "npc-rogue"),
    chatId: String(rawDraft?.chatId || "chat-afterlife-lobby"),
    headline: String(rawDraft?.headline || "").trim().slice(0, 140),
    text: String(rawDraft?.text || "").trim().slice(0, 1500),
    image: safeMediaUrl(rawDraft?.image || ""),
    priority: String(rawDraft?.priority || "breaking"),
    channelId: String(rawDraft?.channelId || "n54"),
    district: String(rawDraft?.district || "watson"),
    createdAt: Number(rawDraft?.createdAt || now),
  };
  const others = (worldState.gmDrafts ?? []).filter((d) => d.id !== draft.id);
  return {
    worldState: {
      ...worldState,
      gmDrafts: [draft, ...others].slice(0, 60),
    },
    draft,
  };
}

export function deleteGmDraft(worldState, draftId) {
  return {
    ...worldState,
    gmDrafts: (worldState.gmDrafts ?? []).filter((d) => d.id !== draftId),
  };
}
