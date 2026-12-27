/**
 * Fixer Gig / Contract Board Store:
 * Manages Night City 2077 gigs (fixer, brief, district, 3D map pin, reward eb,
 * status lifecycle, crew assignment) and 1-click crew payout math.
 */

import { GIG_STATUSES } from "../data/constants.js";
import { makeId } from "./utils.js";

export function buildStarterGigs(lang = "ru", now = Date.now()) {
  const isRu = lang === "ru";
  return [
    {
      id: "gig-seed-corpo-data",
      title: isRu ? "КОНТРАКТ: ТИХИЙ ВЫНОС У КОРПО-ПЛАЗЫ" : "GIG: SILENT EXTRACTION NEAR CORPO PLAZA",
      fixerId: "npc-rogue",
      brief: isRu
        ? "Извлечь зашифрованную щепку курьера Арасаки до того, как Сетевой Дозор зачистит узел. Без шума и камер — за чистоту работы премия."
        : "Pull an encrypted Arasaka courier shard before NetWatch wipes the relay. Stay off optics for a clean-run bonus.",
      district: "city-center",
      rewardEb: 2500,
      splitReward: false,
      status: GIG_STATUSES.OPEN,
      assignedIds: [],
      mapPin: {
        id: "nc-corpo-plaza",
        name: isRu ? "Корпо-Плаза" : "Corpo Plaza",
        district: "city-center",
        category: "gig",
      },
      paidAt: 0,
      createdAt: now - 3_200_000,
    },
    {
      id: "gig-seed-dogtown-crate",
      title: isRu ? "ЗАКАЗ: ПРОПАВШИЙ ГРУЗ БАРГЕСТ" : "GIG: MISSING BARGHEST CRATE",
      fixerId: "npc-mrhands",
      brief: isRu
        ? "Найти контейнер Милитеха, выпавший из конвоя у Чёрного сапфира, и доставить содержимое моему человеку на Стадионе Дог-Тауна."
        : "Locate the Militech crate dropped near Black Sapphire and hand it off to my courier inside Dogtown Stadium.",
      district: "dogtown",
      rewardEb: 3000,
      splitReward: true,
      status: GIG_STATUSES.OPEN,
      assignedIds: [],
      mapPin: {
        id: "nc-dogtown-stadium",
        name: isRu ? "Стадион Дог-Тауна (Чёрный рынок)" : "Dogtown Stadium Black Market",
        district: "dogtown",
        category: "gig",
      },
      paidAt: 0,
      createdAt: now - 6_400_000,
    },
  ];
}

export function createGig(
  worldState,
  {
    title,
    fixerId,
    brief = "",
    district = "watson",
    rewardEb = 1000,
    splitReward = false,
    assignedIds = [],
    mapPin = null,
  },
  now = Date.now(),
) {
  const cleanTitle = String(title ?? "").trim().slice(0, 96);
  if (!cleanTitle) return { worldState, gig: null };

  const gig = {
    id: makeId("gig"),
    title: cleanTitle,
    fixerId: String(fixerId || "npc-rogue"),
    brief: String(brief ?? "").trim().slice(0, 800),
    district: String(district || "watson"),
    rewardEb: Math.max(0, Math.trunc(Number(rewardEb) || 0)),
    splitReward: Boolean(splitReward),
    status: GIG_STATUSES.OPEN,
    assignedIds: [...new Set((assignedIds || []).filter(Boolean))],
    mapPin: mapPin
      ? {
          id: String(mapPin.id || ""),
          name: String(mapPin.name || "").slice(0, 80),
          district: String(mapPin.district || district),
          category: String(mapPin.category || "gig"),
        }
      : null,
    paidAt: 0,
    createdAt: now,
  };

  return {
    worldState: {
      ...worldState,
      gigs: [gig, ...(worldState.gigs ?? [])].slice(0, 80),
    },
    gig,
  };
}

export function updateGig(worldState, gigId, patch = {}) {
  const gigs = (worldState.gigs ?? []).map((g) => {
    if (g.id !== gigId) return g;
    const next = { ...g };
    if (typeof patch.title === "string" && patch.title.trim()) {
      next.title = patch.title.trim().slice(0, 96);
    }
    if (typeof patch.brief === "string") next.brief = patch.brief.trim().slice(0, 800);
    if (Object.values(GIG_STATUSES).includes(patch.status)) next.status = patch.status;
    if (Array.isArray(patch.assignedIds)) {
      next.assignedIds = [...new Set(patch.assignedIds.filter(Boolean))];
    }
    if (Number.isFinite(Number(patch.rewardEb))) {
      next.rewardEb = Math.max(0, Math.trunc(Number(patch.rewardEb)));
    }
    if (typeof patch.splitReward === "boolean") next.splitReward = patch.splitReward;
    if (Number.isFinite(Number(patch.paidAt))) next.paidAt = Number(patch.paidAt);
    return next;
  });
  return { ...worldState, gigs };
}

export function toggleGigAssignee(worldState, gigId, personaId) {
  const gig = (worldState.gigs ?? []).find((g) => g.id === gigId);
  if (!gig || !personaId) return worldState;
  const set = new Set(gig.assignedIds ?? []);
  if (set.has(personaId)) set.delete(personaId);
  else set.add(personaId);
  const nextStatus =
    gig.status === GIG_STATUSES.OPEN && set.size > 0 ? GIG_STATUSES.ACTIVE : gig.status;
  return updateGig(worldState, gigId, { assignedIds: [...set], status: nextStatus });
}

export function deleteGig(worldState, gigId) {
  return {
    ...worldState,
    gigs: (worldState.gigs ?? []).filter((g) => g.id !== gigId),
  };
}

/**
 * Compute per-recipient payout amount for a gig.
 * - If `splitReward` is true: divides `rewardEb` evenly across recipients.
 * - If `splitReward` is false: each assigned runner receives the full `rewardEb`.
 */
export function computeGigPayoutShare(gig, recipientCount) {
  const count = Math.max(1, Math.trunc(Number(recipientCount) || 0));
  const reward = Math.max(0, Math.trunc(Number(gig?.rewardEb) || 0));
  if (reward <= 0) return 0;
  return gig?.splitReward ? Math.floor(reward / count) : reward;
}
