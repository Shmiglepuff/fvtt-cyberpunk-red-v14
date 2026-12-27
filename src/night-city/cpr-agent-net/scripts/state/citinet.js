import { NIGHT_CITY_DISTRICTS } from "../data/constants.js";
import { extractHashtags, makeId, normalizeHandle, safeMediaUrl } from "./utils.js";

export const accents = {
  red: "#ff6965",
  ice: "#67ebf1",
  gold: "#ffcb68",
  violet: "#d397ff",
  rose: "#ff81a8",
  mint: "#6bf4bf",
};
export const storyLife = 24 * 60 * 60 * 1000;
const clean = (s, limit) => (typeof s === "string" ? s.trim().slice(0, limit) : "");
const accentKey = (key) => (typeof key === "string" && Object.hasOwn(accents, key) ? key : "ice");
export const isCitiNpc = (c) => c?.kind === "npc" && !c.ownerUserId;
export const commentKey = (author, post) => JSON.stringify([author, post]);
const pageFor = (state, id) => state.citiPages?.find((p) => p.id === id);
const liveStories = (page, now) => (page?.stories ?? []).filter((s) => s.expiresAt > now);

export function socialProfile(state, contact, now = Date.now()) {
  const page = pageFor(state, contact.id);
  // Foundry stores the owner's account name in the default actor contact.
  const actor = contact.source === "foundry-actor";
  return {
    ...contact,
    avatar: safeMediaUrl(page?.socialAvatar) || contact.avatar,
    socialAvatar: safeMediaUrl(page?.socialAvatar),
    name: page?.name || contact.name,
    handle: page?.handle || contact.handle,
    bio: page?.bio ?? contact.bio ?? "",
    district: page?.district ?? contact.district ?? "",
    faction: page?.faction ?? (actor ? "" : contact.faction || ""),
    statusText: page?.statusText ?? (actor ? "" : contact.statusText || ""),
    cover: safeMediaUrl(page?.cover),
    accent: accentKey(page?.accent),
    stories: liveStories(page, now),
    photos: page?.photos ?? [],
  };
}

export function profileGallery(profile, posts) {
  return [
    ...profile.photos,
    ...posts
      .filter((p) => p.authorId === profile.id && safeMediaUrl(p.image))
      .map(({ id, text, image, timestamp }) => ({ id, text, image, timestamp, post: true })),
  ].sort((a, b) => b.timestamp - a.timestamp);
}

export const pinsFirst = (a, b) => (b.pinnedAt || 0) - (a.pinnedAt || 0) || b.timestamp - a.timestamp;
const fail = (reason) => ({ ok: false, reason });
const media = (value) =>
  typeof value === "string" && value.length <= 2048 && !/^data:/i.test(value.trim())
    ? safeMediaUrl(value)
    : "";

// The GM supplies the resolved persona and time. No client-supplied owner or timestamp is used.
export function applyCiti(state, actor, data, contacts, { canPost, now = Date.now() }) {
  const { op, id } = data;
  if (!canPost && ["story", "photo", "edit"].includes(op)) return fail("permission");
  const current = pageFor(state, actor.id);
  const page = {
    ...current,
    id: actor.id,
    stories: liveStories(current, now),
    photos: current?.photos ?? [],
  };
  const image = media(data.image);
  if (["story", "photo", "edit"].includes(op) && data.image?.trim?.() && !image) return fail("media");
  switch (op) {
    case "profile": {
      const name = clean(data.name, 48);
      const handle = normalizeHandle(clean(data.handle, 60), "");
      if (!name || handle === "@") return fail("name");
      if (
        contacts.some((c) => c.id !== actor.id && (pageFor(state, c.id)?.handle || c.handle) === handle) ||
        state.citiPages?.some((p) => p.id !== actor.id && p.handle === handle)
      )
        return fail("taken");
      if (data.district && !NIGHT_CITY_DISTRICTS.some((d) => d.id === data.district)) return fail("district");
      const cover = media(data.cover);
      if (data.cover && !cover) return fail("media");
      if (isCitiNpc(actor) && data.socialAvatar !== undefined) {
        const avatar = media(data.socialAvatar);
        if (data.socialAvatar && !avatar) return fail("media");
        page.socialAvatar = avatar;
      }
      Object.assign(page, {
        name,
        handle,
        bio: clean(data.bio, 300),
        statusText: clean(data.statusText, 90),
        faction: clean(data.faction, 48),
        district: data.district || "",
        accent: accentKey(data.accent),
        cover,
      });
      break;
    }
    case "story":
    case "photo": {
      const story = op === "story";
      const text = clean(data.text, 240);
      if (!image && !(story && text)) return fail(story ? "empty" : "image");
      const list = story ? page.stories : page.photos;
      if (list.length >= (story ? 20 : 90)) return fail("full");
      const item = { id: makeId(op), image, text, timestamp: now };
      if (story) {
        item.expiresAt = now + storyLife;
        page.stories = [...list, item];
      } else page.photos = [item, ...list];
      break;
    }
    case "remove-photo":
    case "remove-story": {
      const key = op === "remove-story" ? "stories" : "photos";
      if (!page[key].some((item) => item.id === id)) return fail("missing");
      page[key] = page[key].filter((item) => item.id !== id);
      break;
    }
    case "pin":
    case "edit": {
      const post = state.posts?.find((p) => p.id === id);
      if (!post || post.authorId !== actor.id) return fail("permission");
      if (op === "pin") {
        if (post.pinnedAt) delete post.pinnedAt;
        else post.pinnedAt = now;
      } else {
        const text = clean(data.text, 1500);
        if (!text && !image) return fail("empty");
        Object.assign(post, { text, image, hashtags: extractHashtags(text), editedAt: now });
      }
      break;
    }
    default:
      return fail("unknown");
  }
  state.citiPages = [
    ...(state.citiPages ?? [])
      .filter((p) => p.id !== actor.id)
      .map((p) => ({ ...p, stories: liveStories(p, now) })),
    page,
  ];
  return { ok: true };
}
