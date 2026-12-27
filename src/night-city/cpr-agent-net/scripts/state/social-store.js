/**
 * CitiNet Social Network & N54 / Screamsheet Broadcast Store:
 * Handles subscriptions (follows), post creation, likes, comments,
 * subscriber matching for live push alerts, and N54 news bulletins.
 */

import { NEWS_PRIORITIES } from "../data/constants.js";
import { extractHashtags, makeId, safeMediaUrl } from "./utils.js";

/**
 * Get the effective subscription list for a persona.
 * If the persona has not yet customized subscriptions, seed from starter contacts
 * marked `defaultSubscribed: true` so players immediately receive alerts from key NPCs.
 */
export function getSubscribedIds(worldState, personaId, contacts = []) {
  const map = worldState?.subscriptions ?? {};
  if (Array.isArray(map[personaId])) {
    return map[personaId];
  }
  return contacts
    .filter((c) => c.defaultSubscribed && c.id !== personaId)
    .map((c) => c.id);
}

export function isSubscribed(worldState, followerId, targetId, contacts = []) {
  if (!followerId || !targetId || followerId === targetId) return false;
  return getSubscribedIds(worldState, followerId, contacts).includes(targetId);
}

/**
 * Toggle follow/subscribe state for `followerId` -> `targetId`.
 */
export function toggleSubscription(worldState, followerId, targetId, contacts = []) {
  if (!followerId || !targetId || followerId === targetId) {
    return { worldState, subscribed: false };
  }
  const current = [...getSubscribedIds(worldState, followerId, contacts)];
  const idx = current.indexOf(targetId);
  let subscribed;
  if (idx >= 0) {
    current.splice(idx, 1);
    subscribed = false;
  } else {
    current.push(targetId);
    subscribed = true;
  }
  return {
    worldState: {
      ...worldState,
      subscriptions: {
        ...(worldState.subscriptions ?? {}),
        [followerId]: current,
      },
    },
    subscribed,
  };
}

/**
 * Count how many active personas subscribe to `targetId` (plus NPC base followers).
 */
export function getFollowerCount(worldState, targetContact, contacts = []) {
  if (!targetContact?.id) return 0;
  const map = worldState?.subscriptions ?? {};
  let dynamicCount = 0;
  for (const [followerId, list] of Object.entries(map)) {
    if (followerId !== targetContact.id && Array.isArray(list) && list.includes(targetContact.id)) {
      dynamicCount += 1;
    }
  }
  // Account for contacts whose defaultSubscribed applies implicitly
  if (targetContact.defaultSubscribed) {
    for (const c of contacts) {
      if (c.kind === "player" && c.id !== targetContact.id && !Array.isArray(map[c.id])) {
        dynamicCount += 1;
      }
    }
  }
  return (Number(targetContact.baseFollowers) || 0) + dynamicCount;
}

/**
 * Return all persona IDs that should receive a live notification when `authorId` publishes a CitiNet post.
 */
export function getSubscribersToNotify(worldState, authorId, contacts = []) {
  const subscribers = new Set();
  const map = worldState?.subscriptions ?? {};
  const author = contacts.find((c) => c.id === authorId);

  for (const [followerId, list] of Object.entries(map)) {
    if (followerId !== authorId && Array.isArray(list) && list.includes(authorId)) {
      subscribers.add(followerId);
    }
  }

  if (author?.defaultSubscribed) {
    for (const c of contacts) {
      if (c.kind === "player" && c.id !== authorId && !Array.isArray(map[c.id])) {
        subscribers.add(c.id);
      }
    }
  }

  return [...subscribers];
}

/**
 * Create a new CitiNet post.
 */
export function createPost(
  worldState,
  { authorId, text = "", image = "", mapPin = null, hashtags = null },
  now = Date.now(),
) {
  const cleanText = String(text ?? "").trim().slice(0, 1500);
  const cleanImage = safeMediaUrl(image);
  if (!cleanText && !cleanImage) {
    return { worldState, post: null };
  }

  const parsedTags = Array.isArray(hashtags)
    ? hashtags.map((t) => String(t).trim()).filter(Boolean).slice(0, 6)
    : extractHashtags(cleanText);

  const post = {
    id: makeId("post"),
    authorId: String(authorId || ""),
    text: cleanText,
    image: cleanImage,
    hashtags: parsedTags,
    mapPin: mapPin
      ? {
          id: String(mapPin.id || ""),
          name: String(mapPin.name || "").slice(0, 80),
          district: String(mapPin.district || "watson"),
          category: String(mapPin.category || "note"),
        }
      : null,
    likes: [],
    comments: [],
    timestamp: now,
  };

  return {
    worldState: {
      ...worldState,
      posts: [post, ...(worldState.posts ?? [])].filter((p, index) => index < 180 || p.pinnedAt),
    },
    post,
  };
}

export function deletePost(worldState, postId) {
  return {
    ...worldState,
    posts: (worldState.posts ?? []).filter((p) => p.id !== postId),
  };
}

export function togglePostLike(worldState, postId, personaId) {
  if (!personaId) return worldState;
  const posts = (worldState.posts ?? []).map((post) => {
    if (post.id !== postId) return post;
    const likes = Array.isArray(post.likes) ? [...post.likes] : [];
    const idx = likes.indexOf(personaId);
    if (idx >= 0) likes.splice(idx, 1);
    else likes.push(personaId);
    return { ...post, likes };
  });
  return { ...worldState, posts };
}

export function addPostComment(worldState, postId, { authorId, text }, now = Date.now()) {
  const cleanText = String(text ?? "").trim().slice(0, 500);
  if (!cleanText) return { worldState, comment: null };
  let created = null;
  const posts = (worldState.posts ?? []).map((post) => {
    if (post.id !== postId) return post;
    created = {
      id: makeId("cmt"),
      authorId: String(authorId || ""),
      text: cleanText,
      timestamp: now,
    };
    return {
      ...post,
      comments: [...(post.comments ?? []), created].slice(-80),
    };
  });
  return {
    worldState: { ...worldState, posts },
    comment: created,
  };
}

/**
 * Filter CitiNet posts by feed tab (`subscriptions` | `all`), optional hashtag, or authorId.
 */
export function filterFeedPosts(
  worldState,
  { personaId, mode = "all", hashtag = "", authorId = "", contacts = [] },
) {
  const posts = Array.isArray(worldState?.posts) ? worldState.posts : [];
  const subSet = new Set(getSubscribedIds(worldState, personaId, contacts));
  const tagLower = String(hashtag || "").toLowerCase();

  return posts
    .filter((post) => {
      if (authorId && post.authorId !== authorId) return false;
      if (mode === "subscriptions" && post.authorId !== personaId && !subSet.has(post.authorId)) {
        return false;
      }
      if (tagLower) {
        const hasTag = (post.hashtags ?? []).some((t) => t.toLowerCase() === tagLower);
        if (!hasTag) return false;
      }
      return true;
    })
    .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
}

/**
 * Create a new N54 / WNS / Dogtown Screamsheet bulletin (GM).
 */
export function createNewsBulletin(
  worldState,
  {
    channelId = "n54",
    priority = NEWS_PRIORITIES.CITY,
    headline = "",
    body = "",
    image = "",
    district = "city-center",
    mapPin = null,
    authorLabel = "N54 NEWS",
  },
  now = Date.now(),
) {
  const cleanHeadline = String(headline ?? "").trim().slice(0, 140);
  const cleanBody = String(body ?? "").trim().slice(0, 1600);
  if (!cleanHeadline && !cleanBody) return { worldState, item: null };

  const item = {
    id: makeId("news"),
    channelId: String(channelId || "n54"),
    priority: Object.values(NEWS_PRIORITIES).includes(priority) ? priority : NEWS_PRIORITIES.CITY,
    headline: cleanHeadline || cleanBody.slice(0, 80),
    body: cleanBody,
    image: safeMediaUrl(image),
    district: String(district || "city-center"),
    mapPin: mapPin
      ? {
          id: String(mapPin.id || ""),
          name: String(mapPin.name || "").slice(0, 80),
          district: String(mapPin.district || district),
          category: String(mapPin.category || "landmark"),
        }
      : null,
    authorLabel: String(authorLabel || "N54 NEWS").slice(0, 48),
    timestamp: now,
  };

  return {
    worldState: {
      ...worldState,
      news: [item, ...(worldState.news ?? [])].slice(0, 100),
    },
    item,
  };
}

export function deleteNewsBulletin(worldState, newsId) {
  return {
    ...worldState,
    news: (worldState.news ?? []).filter((n) => n.id !== newsId),
  };
}
