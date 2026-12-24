/**
 * Handouts (4 Night City styles + server-verified anti-spoiler secret decoding)
 * and Art Spotlight (fullscreen portrait/image viewer with safeImg & TokenHUD trigger).
 */

import {
  CSS_ROOT,
  SYSTEM_ID,
  TEMPLATE_BASE,
  cleanHtml,
  esc,
  refuse,
  safeImg,
  setting,
} from "../core/util.js";
import {
  asGM,
  broadcast,
  registerGMHandler,
  resolveActor,
  setWorldSetting,
  userOwnsAny,
} from "../core/sockets.js";
import SystemAdapter from "../system-adapter.js";

const { ApplicationV2, HandlebarsApplicationMixin } = foundry.applications.api;

export const HANDOUTS_ARCHIVE_SETTING = "handoutsArchive";
const HANDOUTS_ARCHIVE_MAX = 50;
const GM_HANDOUT_SECRETS = new Map();
const GM_HANDOUT_TARGETS = new Map();

export const HANDOUT_STYLES = Object.freeze({
  shard: {
    label: "Щепка данных (Data Shard)",
    icon: "fa-sd-card",
    seal: "DATA SHARD // READ-ONLY",
  },
  screamsheet: {
    label: "Скримшит / N54 News",
    icon: "fa-newspaper",
    seal: "NIGHT CITY SCREAMSHEET · N54",
  },
  dossier: {
    label: "Корпоративное досье",
    icon: "fa-file-shield",
    seal: "CLASSIFIED // CORP SEC",
  },
  cipher: {
    label: "Зашифрованный NET-файл",
    icon: "fa-terminal",
    seal: "ENCRYPTED NODE // ICE PROTECTED",
  },
});

export function readHandoutsArchive() {
  const raw = setting(HANDOUTS_ARCHIVE_SETTING, null);
  if (raw && Array.isArray(raw.items)) return foundry.utils.deepClone(raw);
  return { v: 1, items: [] };
}

function lookupGmHandoutSecret(handoutId) {
  if (!handoutId) return null;
  if (GM_HANDOUT_SECRETS.has(handoutId)) {
    return GM_HANDOUT_SECRETS.get(handoutId);
  }
  const archived = readHandoutsArchive().items.find((x) => x.id === handoutId);
  if (!archived) return null;
  return {
    id: archived.id,
    title: archived.title,
    secretBody: archived.secretBody,
    secretSkill: archived.secretSkill,
    secretDc: archived.secretDc,
    targetUsers: GM_HANDOUT_TARGETS.get(handoutId) ?? [],
  };
}

function handoutSignature(h) {
  return [
    String(h?.title ?? "").trim(),
    String(h?.style ?? "shard"),
    String(h?.seal ?? "").trim(),
    String(h?.body ?? "").trim(),
    String(h?.secretBody ?? "").trim(),
    String(h?.secretSkill ?? "skill:cryptography"),
    Number(h?.secretDc) || 15,
  ].join("\u001f");
}

export async function saveHandoutToArchive(payload) {
  if (!game.user?.isGM || !payload?.body) return null;
  const store = readHandoutsArchive();
  const sig = handoutSignature(payload);
  const prev = store.items.find(
    (x) => (payload.id && x.id === payload.id) || handoutSignature(x) === sig,
  );
  const entry = {
    id: prev?.id || payload.id || foundry.utils.randomID(),
    title: payload.title,
    style: payload.style,
    seal: payload.seal,
    body: payload.body,
    secretBody: payload.secretBody,
    secretSkill: payload.secretSkill,
    secretDc: payload.secretDc,
    createdAt: Date.now(),
  };
  const rest = store.items.filter(
    (x) => x.id !== entry.id && handoutSignature(x) !== sig,
  );
  const items = [entry, ...rest].slice(0, HANDOUTS_ARCHIVE_MAX);
  await setWorldSetting(HANDOUTS_ARCHIVE_SETTING, { v: 1, items });
  return entry;
}

export async function deleteHandoutFromArchive(id) {
  if (!game.user?.isGM || !id) return false;
  const store = readHandoutsArchive();
  const items = store.items.filter((x) => x.id !== id);
  if (items.length === store.items.length) return false;
  await setWorldSetting(HANDOUTS_ARCHIVE_SETTING, { v: 1, items });
  return true;
}

/* -------------------------------------------------------------------------- */
/*  Art Spotlight Fullscreen Overlay (#gmc-art-spotlight, z-index: 9000)      */
/* -------------------------------------------------------------------------- */

export function renderArtSpotlightOverlay(data) {
  const img = safeImg(data?.img);
  if (!img) return;
  if (
    Array.isArray(data.targetUsers) &&
    data.targetUsers.length &&
    !game.user?.isGM &&
    !data.targetUsers.includes(game.user?.id)
  ) {
    return;
  }

  document.getElementById("gmc-art-spotlight")?.remove();
  const wrap = document.createElement("div");
  wrap.id = "gmc-art-spotlight";
  wrap.innerHTML = `
    <div class="gmc-spotlight-box">
      <button type="button" class="gmc-overlay-close" title="Закрыть (Esc)"><i class="fa-solid fa-xmark"></i></button>
      <img class="gmc-spotlight-img" src="${esc(img)}" alt="${esc(data.title || "")}">
      ${
        data.title || data.subtitle
          ? `<div class="gmc-spotlight-caption">
              ${data.title ? `<div class="gmc-spotlight-title">${esc(data.title)}</div>` : ""}
              ${data.subtitle ? `<div class="gmc-spotlight-sub">${esc(data.subtitle)}</div>` : ""}
            </div>`
          : ""
      }
    </div>`;

  const onKey = (ev) => {
    if (ev.key === "Escape") close();
  };
  const close = () => {
    wrap.remove();
    window.removeEventListener("keydown", onKey);
  };

  wrap.addEventListener("click", (ev) => {
    if (ev.target === wrap || ev.target.closest(".gmc-overlay-close")) close();
  });
  window.addEventListener("keydown", onKey);
  document.body.append(wrap);
  SystemAdapter.playSfx("agent-ping");
}

/** Broadcast an image/portrait spotlight to all (or selected) players. */
export async function showArtSpotlight({
  img,
  title = "",
  subtitle = "",
  actorUuid = "",
  targetUsers = [],
} = {}) {
  if (!game.user?.isGM) {
    return refuse("Показывать арты игрокам может только ведущий.");
  }
  const safe = safeImg(img);
  if (!safe) return refuse("Укажите корректный путь к изображению.");
  const payload = {
    img: safe,
    title: String(title ?? ""),
    subtitle: String(subtitle ?? ""),
    actorUuid,
    targetUsers,
  };
  renderArtSpotlightOverlay(payload);
  broadcast("artSpotlight", payload);
  return payload;
}

/* -------------------------------------------------------------------------- */
/*  Anti-Spoiler Handout Overlay (#gmc-handout-overlay, z-index: 9000)        */
/* -------------------------------------------------------------------------- */

export function renderHandoutOverlay(data) {
  if (!data) return;
  if (game.user?.isGM && data.id && Array.isArray(data.targetUsers)) {
    GM_HANDOUT_TARGETS.set(data.id, [...data.targetUsers]);
    if (GM_HANDOUT_TARGETS.size > 100) {
      GM_HANDOUT_TARGETS.delete(GM_HANDOUT_TARGETS.keys().next().value);
    }
  }
  if (
    Array.isArray(data.targetUsers) &&
    data.targetUsers.length &&
    !game.user?.isGM &&
    !data.targetUsers.includes(game.user?.id)
  ) {
    return;
  }

  document.getElementById("gmc-handout-overlay")?.remove();
  const styleKey = HANDOUT_STYLES[data.style] ? data.style : "shard";
  const styleMeta = HANDOUT_STYLES[styleKey];
  const secretKey = data.secretSkill || "skill:cryptography";
  const skillLabel = SystemAdapter.getCheckLabel(secretKey) || "Криптография";
  const secretDc = Number(data.secretDc) || 15;

  // Non-GM clients NEVER receive secretBody over the network.
  const gmSecretBody = game.user?.isGM
    ? String(
        data.secretBody ?? lookupGmHandoutSecret(data.id)?.secretBody ?? "",
      ).trim()
    : "";
  const hasSecret = Boolean(data.hasSecret || gmSecretBody);
  const bodyHtml = cleanHtml(String(data.body ?? "").replace(/\n/g, "<br>"));
  const gmSecretHtml = gmSecretBody
    ? cleanHtml(gmSecretBody.replace(/\n/g, "<br>"))
    : "";

  const wrap = document.createElement("div");
  wrap.id = "gmc-handout-overlay";
  wrap.innerHTML = `
    <article class="gmc-handout-sheet style-${esc(styleKey)}">
      <button type="button" class="gmc-overlay-close" title="Закрыть (Esc)"><i class="fa-solid fa-xmark"></i></button>
      <header>
        <div class="gmc-handout-seal"><i class="fa-solid ${styleMeta.icon}" aria-hidden="true"></i> ${esc(data.seal || styleMeta.seal)}</div>
        <h2 class="gmc-handout-title">${esc(data.title || "Щепка данных")}</h2>
      </header>
      <div class="gmc-handout-body">${bodyHtml}</div>
      ${
        hasSecret
          ? `<div class="gmc-handout-secret-box">
              ${
                game.user?.isGM
                  ? `<div><strong>Скрытые данные (видно ГМ / при успехе ${esc(skillLabel)} &gt; СЛ ${secretDc}):</strong><div>${gmSecretHtml}</div></div>`
                  : `<div class="gmc-ho-lock">
                      <p><i class="fa-solid fa-lock"></i> В файле обнаружен зашифрованный / скрытый блок данных.</p>
                      <button type="button" class="gmc-btn primary" data-act="decode">
                        <i class="fa-solid fa-magnifying-glass"></i> Расшифровать (${esc(skillLabel)}, СЛ ${secretDc})
                      </button>
                    </div>
                    <div class="gmc-ho-open" hidden></div>`
              }
            </div>`
          : ""
      }
    </article>`;

  const onKey = (ev) => {
    if (ev.key === "Escape") close();
  };
  const close = () => {
    wrap.remove();
    window.removeEventListener("keydown", onKey);
  };

  wrap.addEventListener("click", async (ev) => {
    if (ev.target === wrap || ev.target.closest(".gmc-overlay-close")) {
      close();
      return;
    }
    const dec = ev.target.closest('[data-act="decode"]');
    if (!dec) return;
    const actor =
      canvas?.tokens?.controlled?.find(
        (tk) => tk.actor?.isOwner && tk.actor.type === "character",
      )?.actor ??
      game.user?.character ??
      game.actors?.find((a) => a.type === "character" && a.isOwner);
    if (!actor) {
      ui.notifications?.warn("Выберите своего персонажа для проверки.");
      return;
    }
    dec.disabled = true;
    const nonce = foundry.utils.randomID();
    const res = await SystemAdapter.rollCheck(actor, secretKey, {
      dc: secretDc,
      skipDialog: false,
      toChat: true,
      subtitle: `Раздатка: ${data.title || "Щепка"}`,
      flags: { handoutDecode: { handoutId: data.id || "", nonce } },
    });
    if (!res) {
      dec.disabled = false;
      return;
    }
    if (!res.success) {
      dec.disabled = false;
      ui.notifications?.info("Скрытые данные расшифровать не удалось.");
      return;
    }
    const ack = await asGM("decodeHandoutSecret", {
      handoutId: data.id || "",
      actorUuid: actor.uuid,
      nonce,
    });
    if (ack?.ok && ack.secretHtml) {
      wrap.querySelector(".gmc-ho-lock")?.setAttribute("hidden", "");
      const openEl = wrap.querySelector(".gmc-ho-open");
      if (openEl) {
        openEl.innerHTML = `<strong>Расшифрованные данные:</strong><div>${cleanHtml(ack.secretHtml)}</div>`;
        openEl.removeAttribute("hidden");
      }
      SystemAdapter.playSfx("net-breach");
    } else {
      dec.disabled = false;
      ui.notifications?.warn(
        ack?.error || "Скрытые данные расшифровать не удалось.",
      );
    }
  });

  window.addEventListener("keydown", onKey);
  document.body.append(wrap);
  SystemAdapter.playSfx("terminal-ok");
}

/**
 * Server-side secret decode on `activeGM` (secretBody never leaves GM until
 * real `ChatMessage.rolls` verification passes).
 */
async function handleDecodeHandoutSecret(
  { handoutId, actorUuid, nonce = "" } = {},
  userId,
) {
  const user = game.users?.get(userId);
  if (!user || !handoutId) return { ok: false, error: "Раздатка не найдена." };
  const entry = lookupGmHandoutSecret(String(handoutId));
  const rawSecret = String(entry?.secretBody ?? "").trim();
  if (!entry || !rawSecret) {
    return { ok: false, error: "Скрытые данные не найдены." };
  }

  const targets =
    Array.isArray(entry.targetUsers) && entry.targetUsers.length
      ? entry.targetUsers
      : (GM_HANDOUT_TARGETS.get(String(handoutId)) ?? []);
  if (!user.isGM && targets.length && !targets.includes(user.id)) {
    return { ok: false, error: "У вас нет доступа к этой раздатке." };
  }

  const secretHtml = cleanHtml(rawSecret.replace(/\n/g, "<br>"));
  if (user.isGM) return { ok: true, secretHtml };

  const actor = resolveActor(actorUuid);
  if (!actor || !userOwnsAny(userId, actor)) {
    return { ok: false, error: "Нет прав на выбранного персонажа." };
  }

  const secretKey = entry.secretSkill || "skill:cryptography";
  const secretDc = Math.max(5, Math.min(35, Number(entry.secretDc) || 15));

  if (!nonce) {
    return { ok: false, error: "Отсутствует подтверждённая проверка." };
  }

  const verified = await SystemAdapter.verifyCheckMessage(userId, {
    actor,
    checkKey: secretKey,
    dc: secretDc,
    nonce: String(nonce),
    handoutId: String(handoutId),
    minTimestamp: Date.now() - 120000,
  });

  if (!verified || !verified.success) {
    return { ok: false, error: "Проверка не пройдена или не подтверждена." };
  }
  await verified.message
    ?.setFlag(SYSTEM_ID, "handoutDecodeUsed", true)
    .catch(() => null);
  return { ok: true, secretHtml };
}

/** Broadcast a Night City handout (stripping `secretBody` from public payload). */
export async function showGmHandout(opts = {}) {
  if (!game.user?.isGM) {
    return refuse("Отправлять раздатки игрокам может только ведущий.");
  }
  const payload = {
    title: String(opts.title ?? "Щепка данных").trim() || "Щепка данных",
    style: HANDOUT_STYLES[opts.style] ? opts.style : "shard",
    seal: String(opts.seal ?? "").trim(),
    body: String(opts.body ?? "").trim(),
    secretBody: String(opts.secretBody ?? "").trim(),
    secretSkill: String(opts.secretSkill || "skill:cryptography"),
    secretDc: Math.max(5, Math.min(35, Number(opts.secretDc) || 15)),
    targetUsers: Array.isArray(opts.targetUsers) ? opts.targetUsers : [],
  };
  if (!payload.body) return refuse("Введите текст раздатки.");

  let handoutId = String(opts.id ?? "").trim() || foundry.utils.randomID();
  if (!opts.skipArchive) {
    const archived = await saveHandoutToArchive({ ...payload, id: handoutId });
    if (archived?.id) handoutId = archived.id;
  }

  if (payload.secretBody) {
    GM_HANDOUT_SECRETS.set(handoutId, {
      id: handoutId,
      title: payload.title,
      secretBody: payload.secretBody,
      secretSkill: payload.secretSkill,
      secretDc: payload.secretDc,
      targetUsers: [...payload.targetUsers],
    });
    if (GM_HANDOUT_SECRETS.size > 100) {
      GM_HANDOUT_SECRETS.delete(GM_HANDOUT_SECRETS.keys().next().value);
    }
  }

  const styleMeta = HANDOUT_STYLES[payload.style];
  const skillLabel = SystemAdapter.getCheckLabel(payload.secretSkill);
  if (opts.saveJournal) {
    const folder =
      game.folders?.find(
        (f) => f.type === "JournalEntry" && f.name === "Раздатки",
      ) ??
      (await Folder.create({
        name: "Раздатки",
        type: "JournalEntry",
        color: "#008b9e",
      }));
    const ownership = {
      default: payload.targetUsers.length
        ? CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE
        : CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER,
    };
    for (const uid of payload.targetUsers) {
      ownership[uid] = CONST.DOCUMENT_OWNERSHIP_LEVELS.OBSERVER;
    }
    const secretSection = payload.secretBody
      ? `<section class="secret"><p><strong>Скрытые данные (${esc(skillLabel)}, СЛ ${payload.secretDc}):</strong></p><p>${esc(payload.secretBody).replace(/\n/g, "<br>")}</p></section>`
      : "";
    const content = `<p><em>${esc(payload.seal || styleMeta.seal)}</em></p><p>${esc(payload.body).replace(/\n/g, "<br>")}</p>${secretSection}`;
    await game.journal.documentClass.create({
      name: payload.title,
      folder: folder.id,
      ownership,
      flags: {
        [SYSTEM_ID]: {
          handout: {
            id: handoutId,
            style: payload.style,
            seal: payload.seal,
            hasSecret: Boolean(payload.secretBody),
            secretSkill: payload.secretSkill,
            secretDc: payload.secretDc,
            title: payload.title,
            body: payload.body,
          },
        },
      },
      pages: [
        {
          name: payload.title,
          type: "text",
          text: { content, format: 1 },
        },
      ],
    });
  }

  // Strictly exclude `secretBody` from the network broadcast payload!
  const publicPayload = {
    id: handoutId,
    title: payload.title,
    style: payload.style,
    seal: payload.seal,
    body: payload.body,
    hasSecret: Boolean(payload.secretBody),
    secretSkill: payload.secretSkill,
    secretDc: payload.secretDc,
    targetUsers: payload.targetUsers,
  };

  renderHandoutOverlay({ ...publicPayload, secretBody: payload.secretBody });
  broadcast("gmHandout", publicPayload);
  ui.notifications?.info(`Раздатка «${payload.title}» показана игрокам.`);
  return { ...payload, id: handoutId, hasSecret: Boolean(payload.secretBody) };
}

/* -------------------------------------------------------------------------- */
/*  Handouts & Art Spotlight ApplicationV2                                    */
/* -------------------------------------------------------------------------- */

export class HandoutsSpotlightApp extends HandlebarsApplicationMixin(
  ApplicationV2,
) {
  static DEFAULT_OPTIONS = {
    id: `${SYSTEM_ID}-handouts`,
    classes: ["cpr", CSS_ROOT, "gmc-handouts-app"],
    window: {
      title: "Раздатки и Показ артов (Spotlight)",
      icon: "fa-solid fa-envelope-open-text",
      resizable: true,
    },
    position: { width: 760, height: 680 },
    actions: {
      sendHandout: HandoutsSpotlightApp.#onSendHandout,
      spotlightToken: HandoutsSpotlightApp.#onSpotlightToken,
      spotlightCustom: HandoutsSpotlightApp.#onSpotlightCustom,
      replayHandout: HandoutsSpotlightApp.#onReplayHandout,
      loadHandout: HandoutsSpotlightApp.#onLoadHandout,
      deleteHandout: HandoutsSpotlightApp.#onDeleteHandout,
    },
  };

  static PARTS = {
    body: {
      template: `${TEMPLATE_BASE}/apps/gm-console/handouts-spotlight.hbs`,
      scrollable: [".gmc-tool-body"],
    },
  };

  #draft = {
    title: "",
    style: "shard",
    seal: "",
    body: "",
    secretBody: "",
    secretSkill: "skill:cryptography",
    secretDc: 15,
    saveJournal: true,
  };

  static open() {
    if (!game.user?.isGM) return refuse("Раздатки доступны только ведущему.");
    const existing = foundry.applications.instances?.get(
      this.DEFAULT_OPTIONS.id,
    );
    if (existing) {
      existing.render({ force: true });
      existing.bringToFront?.();
      return existing;
    }
    const app = new this();
    app.render({ force: true });
    return app;
  }

  #captureDraft() {
    const root = this.element;
    if (!root) return;
    this.#draft = {
      title: String(root.querySelector('input[name="hoTitle"]')?.value ?? ""),
      style: String(
        root.querySelector('select[name="hoStyle"]')?.value ?? "shard",
      ),
      seal: String(root.querySelector('input[name="hoSeal"]')?.value ?? ""),
      body: String(root.querySelector('textarea[name="hoBody"]')?.value ?? ""),
      secretBody: String(
        root.querySelector('textarea[name="hoSecret"]')?.value ?? "",
      ),
      secretSkill: String(
        root.querySelector('select[name="hoSkill"]')?.value ??
          "skill:cryptography",
      ),
      secretDc: Math.max(
        5,
        Math.min(
          35,
          Number(root.querySelector('input[name="hoDc"]')?.value) || 15,
        ),
      ),
      saveJournal: Boolean(root.querySelector('input[name="hoSave"]')?.checked),
    };
  }

  async _prepareContext() {
    const players = (game.users?.contents ?? [])
      .filter((u) => !u.isGM)
      .map((u) => ({ id: u.id, name: u.name }));
    const catalog = SystemAdapter.getCheckCatalog();
    const skills = [...catalog.skills, ...catalog.specials].map((s) => ({
      key: s.key,
      label: s.label,
      selected: s.key === this.#draft.secretSkill,
    }));
    const archive = readHandoutsArchive().items.map((it) => {
      const st = HANDOUT_STYLES[it.style] ?? HANDOUT_STYLES.shard;
      const flat = String(it.body ?? "")
        .replace(/\s+/g, " ")
        .trim();
      return {
        id: it.id,
        title: it.title || "Щепка",
        styleLabel: st.label,
        icon: st.icon,
        hasSecret: Boolean(String(it.secretBody ?? "").trim()),
        secretSkillLabel: SystemAdapter.getCheckLabel(it.secretSkill),
        secretDc: Number(it.secretDc) || 15,
        preview: flat.length > 96 ? `${flat.slice(0, 93)}…` : flat,
      };
    });
    return {
      styles: Object.entries(HANDOUT_STYLES).map(([key, v]) => ({
        key,
        label: v.label,
        selected: key === this.#draft.style,
      })),
      players,
      skills,
      draft: this.#draft,
      archive,
    };
  }

  static async #onSendHandout() {
    this.#captureDraft();
    const selectedUsers = [
      ...(this.element?.querySelectorAll('input[name="hoUser"]:checked') ?? []),
    ].map((el) => el.value);
    await showGmHandout({ ...this.#draft, targetUsers: selectedUsers });
  }

  static async #onReplayHandout(_event, target) {
    this.#captureDraft();
    const id = target?.dataset?.id || target?.closest("[data-id]")?.dataset?.id;
    const entry = readHandoutsArchive().items.find((x) => x.id === id);
    if (!entry) return refuse("Сохранённая раздатка не найдена.");
    const selectedUsers = [
      ...(this.element?.querySelectorAll('input[name="hoUser"]:checked') ?? []),
    ].map((el) => el.value);
    await showGmHandout({
      ...entry,
      saveJournal: false,
      targetUsers: selectedUsers,
    });
    return true;
  }

  static async #onLoadHandout(_event, target) {
    const id = target?.dataset?.id || target?.closest("[data-id]")?.dataset?.id;
    const entry = readHandoutsArchive().items.find((x) => x.id === id);
    if (!entry) return refuse("Сохранённая раздатка не найдена.");
    this.#captureDraft();
    this.#draft = {
      title: String(entry.title ?? ""),
      style: HANDOUT_STYLES[entry.style] ? entry.style : "shard",
      seal: String(entry.seal ?? ""),
      body: String(entry.body ?? ""),
      secretBody: String(entry.secretBody ?? ""),
      secretSkill: String(entry.secretSkill || "skill:cryptography"),
      secretDc: Math.max(5, Math.min(35, Number(entry.secretDc) || 15)),
      saveJournal: this.#draft.saveJournal,
    };
    await this.render();
    ui.notifications?.info(
      `Раздатка «${this.#draft.title}» загружена в форму.`,
    );
    return true;
  }

  static async #onDeleteHandout(_event, target) {
    this.#captureDraft();
    const id = target?.dataset?.id || target?.closest("[data-id]")?.dataset?.id;
    if (!id) return;
    const ok = await deleteHandoutFromArchive(id);
    if (ok) ui.notifications?.info("Раздатка удалена из архива.");
  }

  static async #onSpotlightToken() {
    const tok = canvas?.tokens?.controlled?.[0];
    if (!tok?.actor) {
      return refuse("Выделите токен на сцене, чтобы показать портрет игрокам.");
    }
    const alias = String(
      tok.actor.getFlag(SYSTEM_ID, "hiddenName") || "",
    ).trim();
    return showArtSpotlight({
      img: tok.actor.img || tok.document?.texture?.src,
      title: alias || tok.name,
      subtitle: "",
      actorUuid: tok.actor.uuid,
    });
  }

  static async #onSpotlightCustom() {
    const root = this.element;
    const img = String(
      root?.querySelector('input[name="artImg"]')?.value ?? "",
    ).trim();
    const title = String(
      root?.querySelector('input[name="artTitle"]')?.value ?? "",
    ).trim();
    const subtitle = String(
      root?.querySelector('input[name="artSub"]')?.value ?? "",
    ).trim();
    return showArtSpotlight({ img, title, subtitle });
  }
}

let handoutHandlersRegistered = false;
export function registerHandoutsHandlers() {
  if (handoutHandlersRegistered) return;
  handoutHandlersRegistered = true;
  registerGMHandler(
    "decodeHandoutSecret",
    (payload, userId) =>
      handleDecodeHandoutSecret(payload, userId ?? game.user?.id),
    {
      auth: "active",
      serialKey: ({ handoutId } = {}, userId) =>
        handoutId ? `${handoutId}:${userId ?? ""}` : null,
    },
  );
}
registerHandoutsHandlers();
