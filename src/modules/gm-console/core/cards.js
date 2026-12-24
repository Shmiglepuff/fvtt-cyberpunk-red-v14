/**
 * Unified chat card posting facade with anti-spoiler `hiddenName` masking and
 * native Foundry v14 `messageMode` handling.
 */

import { SYSTEM_ID, defaultMessageMode, esc, renderTemplate } from "./util.js";
import { resolveActor } from "./sockets.js";

/** Return the masked speaker object respecting `flags[SYSTEM_ID].hiddenName`. */
export function maskedSpeaker(actor, speaker) {
  if (speaker) return speaker;
  const sp = ChatMessage.getSpeaker({ actor });
  const alias = String(actor?.getFlag?.(SYSTEM_ID, "hiddenName") || "").trim();
  if (alias) sp.alias = alias;
  return sp;
}

/** Resolve any `hiddenName` anti-spoiler alias on an Actor, Token, or ref object. */
export function hiddenAliasOf(ref) {
  if (!ref || typeof ref !== "object") return "";
  const direct = String(ref.getFlag?.(SYSTEM_ID, "hiddenName") || "").trim();
  if (direct) return direct;
  const tokDoc = ref.tokenUuid ? fromUuidSync(ref.tokenUuid) : null;
  const tokAlias = String(
    tokDoc?.getFlag?.(SYSTEM_ID, "hiddenName") ||
      tokDoc?.actor?.getFlag?.(SYSTEM_ID, "hiddenName") ||
      "",
  ).trim();
  if (tokAlias) return tokAlias;
  const act = resolveActor(ref.actorUuid || ref.uuid || "");
  return String(act?.getFlag?.(SYSTEM_ID, "hiddenName") || "").trim();
}

function maskTemplateData(actor, data, { gmOnly = false } = {}) {
  if (!data || typeof data !== "object") return data;
  let out = null;
  const ensureOut = () => {
    if (!out) out = { ...data };
    return out;
  };
  const replaceSub = (real, alias) => {
    const sub = (out ?? data).subtitle;
    if (real && alias && typeof sub === "string" && sub.includes(real)) {
      ensureOut().subtitle = sub.split(real).join(alias);
    }
  };

  const alias = String(actor?.getFlag?.(SYSTEM_ID, "hiddenName") || "").trim();
  const real = actor?.name || "";
  if (alias && real) {
    const o = ensureOut();
    if (o.name === real) o.name = alias;
    if (o.actorName === real) o.actorName = alias;
    if (
      o.attacker &&
      typeof o.attacker === "object" &&
      o.attacker.name === real
    ) {
      o.attacker = { ...o.attacker, name: alias };
    }
    if (
      o.defender &&
      typeof o.defender === "object" &&
      o.defender.name === real
    ) {
      o.defender = { ...o.defender, name: alias };
    }
    replaceSub(real, alias);
  }

  if (!gmOnly) {
    for (const key of ["attacker", "defender", "target"]) {
      const ref = (out ?? data)[key];
      if (!ref || typeof ref !== "object") continue;
      const refAlias = hiddenAliasOf(ref);
      if (!refAlias) continue;
      const refReal = String(ref.name || "");
      const o = ensureOut();
      if (ref.name !== refAlias) {
        o[key] = ref.documentName
          ? { ...ref, id: ref.id, uuid: ref.uuid, img: ref.img, name: refAlias }
          : { ...ref, name: refAlias };
      }
      if (key === "attacker" && refReal && o.attackerName === refReal) {
        o.attackerName = refAlias;
      }
      if (key === "defender" && refReal && o.defenderName === refReal) {
        o.defenderName = refAlias;
      }
      replaceSub(refReal, refAlias);
    }
  }
  return out ?? data;
}

/**
 * Post a simple Cyberpunk-styled HTML card to chat.
 *
 * @param {Actor|null} actor
 * @param {string} title
 * @param {string} body - Pre-escaped / sanitized HTML body
 * @param {object} [opts]
 */
export function postSimpleCard(
  actor,
  title,
  body,
  {
    subtitle = "",
    icon = "",
    img = "",
    cls = "",
    rolls,
    flags,
    messageMode,
    speaker,
  } = {},
) {
  const mode = defaultMessageMode(messageMode);
  const gmOnly = mode === "gm" || (mode === "self" && Boolean(game.user?.isGM));
  const alias = gmOnly
    ? ""
    : String(actor?.getFlag?.(SYSTEM_ID, "hiddenName") || "").trim();
  const real = actor?.name || "";
  const safeTitle =
    alias && real && String(title).includes(real)
      ? String(title).split(real).join(alias)
      : title;
  const safeSub =
    alias && real && String(subtitle).includes(real)
      ? String(subtitle).split(real).join(alias)
      : subtitle;

  const glyph = img
    ? `<img class="gmc-card-img" src="${esc(img)}" alt="">`
    : icon
      ? `<span class="gmc-card-glyph"><i class="${esc(icon)}" aria-hidden="true"></i></span>`
      : "";

  const content =
    `<div class="gmc-card ${esc(cls)}"><header class="gmc-card-head">` +
    glyph +
    `<div class="gmc-card-ident"><span class="gmc-card-name">${esc(safeTitle)}</span>` +
    `${safeSub ? `<span class="gmc-card-sub">${esc(safeSub)}</span>` : ""}</div></header>` +
    `<div class="gmc-card-body">${body}</div></div>`;

  return ChatMessage.create(
    {
      speaker: gmOnly
        ? (speaker ?? ChatMessage.getSpeaker({ actor }))
        : maskedSpeaker(actor, speaker),
      content,
      rolls,
      flags,
    },
    { messageMode: mode },
  );
}

/** Post a Handlebars-template chat card with anti-spoiler masking and v14 messageMode. */
export async function postTemplateCard({
  template,
  data,
  actor,
  flags,
  rolls,
  messageMode,
  speaker,
}) {
  const mode = defaultMessageMode(messageMode);
  const gmOnly = mode === "gm" || (mode === "self" && Boolean(game.user?.isGM));
  const renderData = maskTemplateData(actor, data, { gmOnly });
  const content = await renderTemplate(template, renderData);
  return ChatMessage.create(
    {
      speaker: gmOnly
        ? (speaker ?? ChatMessage.getSpeaker({ actor }))
        : maskedSpeaker(actor, speaker),
      content,
      rolls,
      flags: { [SYSTEM_ID]: flags ?? {} },
    },
    { messageMode: mode },
  );
}

/**
 * Unified `postCard` supporting object calls (`{ template, ... }`, `{ card, ... }`,
 * `{ content, ... }`) as well as positional `(actor, title, body, opts)`.
 */
export function postCard(first, title, body, opts) {
  if (
    first &&
    typeof first === "object" &&
    !first.documentName &&
    typeof title === "undefined"
  ) {
    if (first.template) return postTemplateCard(first);
    if (first.card) {
      const c = first.card;
      const html = Array.isArray(c.lines)
        ? c.lines.map((l) => `<p>${esc(l)}</p>`).join("")
        : String(c.body ?? "");
      return postSimpleCard(first.actor ?? null, c.title ?? "", html, {
        subtitle: c.subtitle ?? "",
        icon: c.icon ?? "",
        img: c.img ?? "",
        cls: c.cls ?? first.cls ?? "",
        rolls: first.rolls,
        flags: first.flags,
        messageMode: first.messageMode,
        speaker: first.speaker,
      });
    }
    if (typeof first.content === "string") {
      const msgData = {
        speaker: maskedSpeaker(first.actor ?? null, first.speaker),
        content: first.content,
        rolls: first.rolls,
        flags: first.flags,
      };
      if (first.whisper) msgData.whisper = first.whisper;
      return ChatMessage.create(msgData, {
        messageMode: defaultMessageMode(first.messageMode),
      });
    }
  }
  return postSimpleCard(first, title, body, opts);
}
