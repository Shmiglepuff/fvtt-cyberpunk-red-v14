import { APP_ROUTES } from "../data/constants.js";
import { accents, commentKey, isCitiNpc } from "../state/citinet.js";
import { listNightCityPins } from "../state/integrations.js";
import { publishCiti, writeCitiDm, markChatRead } from "../state/socket-sync.js";
import { buildDmChatId } from "../state/chat-store.js";
import { npcSide } from "../state/citi-dm.js";
import { safeMediaUrl } from "../state/utils.js";
import { socialContext, word, canCitiDm } from "./views/citi-page.js";

function reasonText(ctx, reason) {
  const t = (ru, en) => word(ctx, ru, en);
  return (
    {
      taken: t("Этот ник занят. Выберите другой.", "Handle taken. Choose another."),
      name: t("Укажите имя и ник.", "Enter a name and a handle."),
      image: t("Выберите фотографию.", "Choose a photo."),
      media: t("Проверьте ссылку или выберите файл в Foundry.", "Check the URL or choose a file in Foundry."),
      empty: t("Добавьте текст или фото.", "Add text or an image."),
      permission: t(
        "Нет прав на публикацию. Проверьте настройки с ГМ.",
        "Publishing is restricted. Check with your GM.",
      ),
      owner: t("Персонаж изменился. Откройте редактор заново.", "Persona changed. Reopen the editor."),
      unavailable: t("Участник переписки недоступен.", "A participant is unavailable."),
      jammed: t("Сигнал заблокирован.", "Signal blocked."),
      "no-gm": t(
        "Нужен подключённый ГМ. Черновик остался здесь.",
        "A GM needs to be online. Your draft is still here.",
      ),
      timeout: t(
        "Нет подтверждения от ГМ. Проверьте ленту перед повтором.",
        "No confirmation. Check the feed before retrying.",
      ),
      full: t("Нет места. Удалите старое фото или историю.", "Full. Remove a photo or story first."),
    }[reason] || t("Не удалось сохранить. Повторите попытку.", "Could not save. Try again.")
  );
}

export function citiInput(phone, el) {
  const comment = el.closest("[data-comment-form]");
  if (comment) {
    const key = commentKey(comment.dataset.writer, comment.dataset.commentForm);
    if (el.value) phone.citiComments.set(key, el.value);
    else phone.citiComments.delete(key);
    return;
  }
  if (el.hasAttribute("data-cn-search")) {
    phone.modal.query = el.value;
    for (const row of el.closest(".cn-directory").querySelectorAll("[data-cn-match]"))
      row.hidden = !row.dataset.cnMatch.includes(el.value.trim().toLowerCase());
    return;
  }
  const form = el.closest("[data-cn-form]");
  const draft = phone.modal.draft;
  draft[el.name] = el.value;
  if (el.name === "socialAvatar") {
    const face = form.querySelector("img.cn-face");
    if (face) face.src = safeMediaUrl(el.value) || draft.contactAvatar;
  }
  if (el.name === "accent") form.style.setProperty("--ink", accents[el.value]);
  if (el.name === "image" || el.name === "cover") {
    const preview = form.querySelector(".cn-preview");
    preview.querySelector("img:not(.cn-face)")?.remove();
    const src = safeMediaUrl(el.value);
    if (src) {
      const img = new Image();
      img.src = src;
      img.alt = "";
      preview.prepend(img);
    }
  }
}

function showPost(phone, id) {
  phone.citiTab = "posts";
  phone.modal = null;
  phone.render();
  const el = phone.rootEl.querySelector(`[data-post-id="${CSS.escape(id)}"]`);
  el?.scrollIntoView({ block: "start" });
}

export async function citiReact(phone, raw, el, action, payload) {
  const ctx = socialContext(raw);
  const writer = el.closest("[data-writer],[data-cn-author]")?.dataset;
  const author = writer?.writer || writer?.cnAuthor || ctx.activePersona.id;
  if (author !== ctx.activePersona.id) return;
  const key = commentKey(author, payload.postId);
  const submit = el.matches("form") ? el.querySelector("[type=submit]") : el;
  if (submit.disabled) return;
  submit.disabled = true;
  const result = await publishCiti(action, payload, author).catch(() => ({ ok: false, reason: "save" }));
  if (!result.ok) globalThis.ui?.notifications?.warn(reasonText(ctx, result.reason));
  else if (action === "addComment" && phone.citiComments.get(key) === payload.text)
    phone.citiComments.delete(key);
  phone.render();
  if (result.ok && action === "addComment")
    phone.rootEl.querySelector(".cpr-comment-form")?.scrollIntoView({ block: "nearest" });
}

export async function citiClick(phone, btn, raw) {
  const { cn: op, id, owner } = btn.dataset;
  const ctx = socialContext(raw);
  const { activePersona: me, worldState, contactsById } = ctx;
  if (op === "private") {
    if (!canCitiDm(ctx, contactsById.get(id)) || btn.dataset.from !== me.id) return;
    const chatId = buildDmChatId(me.id, id);
    const chat = worldState.chats.find((c) => c.id === chatId);
    phone.modal = { type: "citi", op, id, chatId, actor: me.id, draft: phone.draftFor(me.id, chatId) };
    phone.render();
    phone.rootEl.querySelector("[data-cn-private] textarea")?.focus();
    if (npcSide(chat) === (ctx.isGM ? me.id : id)) void markChatRead(chatId);
    return;
  } else if (op === "open-pulse") {
    return sendDirect(phone, ctx, null);
  } else if (op === "voices") {
    if (!ctx.isGM || phone.modal?.busy) return;
    if (phone.modal?.type === "citi" && ["story", "post"].includes(phone.modal.op)) {
      phone.modal.choosing = true;
      phone.modal.query = "";
    } else phone.modal = { type: "citi", op, id, actor: me.id };
  } else if (op === "resume") {
    phone.modal.choosing = false;
  } else if (op === "new-contact") {
    if (!ctx.isGM) return;
    phone.modal = { type: "npc-editor", fromCiti: true };
  } else if (op === "select-writer") {
    const c = contactsById.get(id);
    if (!ctx.isGM || !c || (!isCitiNpc(c) && c.id !== ctx.agentPersona.id)) return;
    phone.citiWriterId = id === ctx.agentPersona.id ? "" : id;
    if (phone.modal?.choosing) {
      Object.assign(phone.modal, { choosing: false, actor: id, error: "", query: "" });
    } else {
      if (phone.route === APP_ROUTES.PROFILE && (ctx.profileId === me.id || !phone.modal))
        phone.activeProfileId = id;
      phone.modal = null;
      if (ctx.feedTab === "me" || phone.activeProfileId === id) phone.citiTab = "posts";
    }
  } else if (op === "tab") {
    phone.citiTab = id;
    phone.render();
    const tabs = phone.rootEl.querySelector(".cn-tabs");
    const panel = tabs?.closest(".cn-page");
    if (panel && (btn.closest(".cn-stats") || panel.clientHeight < tabs.offsetTop - panel.offsetTop + 100))
      tabs.scrollIntoView({ block: "start" });
    return;
  } else if (op === "pin") {
    btn.disabled = true;
    const result = await publishCiti("citinet", { op, id }, me.id).catch(() => ({ ok: false }));
    if (!result.ok) globalThis.ui?.notifications?.warn(reasonText(ctx, result.reason));
    else if (!worldState.posts.find((p) => p.id === id)?.pinnedAt)
      phone.rootEl.querySelector(".cn-page")?.scrollTo(0, 0);
  } else if (op === "locate") {
    return showPost(phone, id);
  } else if (op === "remove") {
    const m = phone.modal;
    if (m.busy) return;
    if (!m.confirm) m.confirm = true;
    else return save(phone, ctx, { op: m.op === "watch" ? "remove-story" : "remove-photo", id });
  } else {
    let draft = {};
    const target = contactsById.get(owner);
    if (op === "profile") {
      for (const field of [
        "name",
        "handle",
        "cover",
        "accent",
        "statusText",
        "bio",
        "district",
        "faction",
        "socialAvatar",
        "contactAvatar",
      ])
        draft[field] = me[field] || "";
    }
    if (op === "edit") {
      const post = worldState.posts.find((p) => p.id === id && p.authorId === me.id);
      if (!post) return;
      draft = { text: post.text, image: post.image };
    }
    phone.modal = {
      type: "citi",
      op,
      actor: me.id,
      owner,
      id: id || (op === "watch" ? target?.stories[0]?.id : ""),
      draft,
    };
  }
  phone.render();
}

async function save(phone, ctx, data) {
  const m = phone.modal;
  if (!m || m.busy) return;
  m.busy = true;
  const submit = phone.rootEl.querySelector(".cn-dialog [type=submit]");
  if (submit) submit.disabled = true;
  const post = data.op === "post";
  const result =
    m.actor !== ctx.activePersona.id
      ? { ok: false, reason: "owner" }
      : data.image && !safeMediaUrl(data.image)
        ? { ok: false, reason: "media" }
        : await publishCiti(post ? "createPost" : "citinet", data, m.actor).catch(() => ({
            ok: false,
            reason: "save",
          }));
  m.busy = false;
  if (phone.modal !== m) return;
  if (!result.ok) {
    m.error = reasonText(ctx, result.reason);
    phone.render();
    phone.rootEl.querySelector(".cn-error")?.scrollIntoView({ block: "nearest" });
    return;
  }
  phone.modal = null;
  if (post) {
    phone.hashtagFilter = "";
    phone.citiTab = "posts";
    if (phone.feedTab === "players") phone.feedTab = "all";
    if (phone.route === APP_ROUTES.BROWSER) phone.browser.visit("citinet.nc");
    else if (phone.route === APP_ROUTES.PROFILE && phone.activeProfileId !== m.actor) {
      phone.route = APP_ROUTES.CITINET;
      phone.feedTab = "all";
    }
  }
  if (m.op === "photo") phone.citiTab = "photos";
  phone.render();
  if (post || m.op === "profile" || m.op === "story" || m.op === "photo")
    phone.rootEl.querySelector("[data-cn-scroll]")?.scrollTo(0, 0);
}

async function sendDirect(phone, ctx, text) {
  const m = phone.modal;
  if (m?.op !== "private" || m.busy) return;
  if (!canCitiDm(ctx, ctx.contactsById.get(m.id)) || m.actor !== ctx.activePersona.id) return;
  const linked = npcSide(ctx.worldState.chats.find((c) => c.id === m.chatId));
  if (text === null && linked === (ctx.isGM ? m.actor : m.id)) return openPulse(phone, m.chatId);
  if (text !== null && !text.trim()) {
    m.error = word(ctx, "Введите сообщение.", "Enter a message.");
    phone.render();
    return;
  }
  m.busy = true;
  m.error = "";
  phone.render();
  const result = await writeCitiDm(m.actor, m.id, text).catch(() => ({ ok: false, reason: "save" }));
  m.busy = false;
  if (result.ok && text !== null && m.draft.text === text) m.draft.text = "";
  if (m !== phone.modal) return;
  if (!result.ok)
    m.error = result.reason === "timeout"
      ? word(ctx, "Нет подтверждения от ГМ. Проверьте чат в Pulse.", "No confirmation. Check Pulse.")
      : reasonText(ctx, result.reason);
  else if (text === null) return openPulse(phone, m.chatId);
  else void markChatRead(m.chatId);
  phone.render();
  phone.rootEl.querySelector("[data-cn-private] textarea")?.focus();
  if (m.error) phone.rootEl.querySelector(".cn-error")?.scrollIntoView({ block: "nearest" });
}

function openPulse(phone, chatId) {
  phone.chatFilter = "all";
  phone.pulseQuery = "";
  phone.navigate(APP_ROUTES.CHAT_THREAD, { chatId });
  phone.rootEl.querySelector("[data-ime-chat-input]")?.focus();
}

export function citiSubmit(phone, form, ctx) {
  const { op, id } = phone.modal;
  const data = { ...Object.fromEntries(new FormData(form)), op, id };
  if (op === "private") return sendDirect(phone, socialContext(ctx), String(data.text ?? ""));
  if (op === "post") data.mapPin = listNightCityPins(ctx.lang).find((p) => p.id === data.pinId) || null;
  return save(phone, socialContext(ctx), data);
}

// Preserve the underlying feed and the draft's scroll position when a socket update lands.
export function rememberCiti(root) {
  const nodes = [...root.querySelectorAll("[data-cn-scroll], .cn-dialog .cpr-sheet-content")];
  const positions = new Map(
    nodes.map((el) => [
      el.dataset.cnScroll || el.closest(".cn-dialog").dataset.cnModal,
      [el.scrollLeft, el.scrollTop],
    ]),
  );
  return () => {
    for (const el of root.querySelectorAll("[data-cn-scroll], .cn-dialog .cpr-sheet-content")) {
      const pos = positions.get(el.dataset.cnScroll || el.closest(".cn-dialog").dataset.cnModal);
      if (pos) el.scrollTo(...pos);
    }
  };
}
