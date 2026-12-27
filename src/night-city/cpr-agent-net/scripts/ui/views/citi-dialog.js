import { NIGHT_CITY_DISTRICTS } from "../../data/constants.js";
import { accents, isCitiNpc, profileGallery } from "../../state/citinet.js";
import { getSubscribedIds, getSubscribersToNotify } from "../../state/social-store.js";
import { escapeHtml as e, formatRelativeTime, formatShortTime } from "../../state/utils.js";
import { listNightCityPins } from "../../state/integrations.js";
import { renderPhotoControls } from "../agent-profile.js";
import {
  agentLine,
  button,
  face,
  icon,
  image,
  socialContext,
  word,
  privateButton,
  canCitiDm,
} from "./citi-page.js";
import { isMessageBurned } from "../../state/chat-store.js";

function directory(ctx, t) {
  const { worldState, contacts, modal } = ctx;
  const voices = ctx.isGM && (modal.op === "voices" || modal.choosing);
  const post = worldState.posts?.find((p) => p.id === modal.id);
  const followers = modal.op === "followers";
  const ids =
    modal.op === "likes"
      ? post?.likes || []
      : followers
        ? getSubscribersToNotify(worldState, modal.owner, contacts)
        : modal.op === "following"
          ? getSubscribedIds(worldState, modal.owner, contacts)
          : null;
  const people = contacts.filter((c) =>
    voices ? isCitiNpc(c) || c.id === ctx.agentPersona.id : !ids || ids.includes(c.id),
  );
  if (voices)
    people.sort((a, b) => Number(b.id === ctx.activePersona.id) - Number(a.id === ctx.activePersona.id));
  const q = modal.query || "";
  return `<div class="cn-directory">
    ${
      voices
        ? `<div class="cn-voice-intro">
      <span>${t("Профили CitiNet", "CitiNet profiles")} · ${people.length}</span>
      ${modal.choosing ? button("resume", "arrow-left", t("К черновику", "Back to draft")) : button("new-contact", "user-plus", t("Новый NPC", "New NPC"))}
    </div>`
        : ""
    }
    ${followers ? `<div class="cn-note">${t("Здесь видны подписчики из ваших контактов", "Showing followers in your contacts")}</div>` : ""}
    <label class="cn-find">${icon("magnifying-glass")}<input type="search" name="cnQuery" data-cn-search placeholder="${t("Имя, @ник, группировка", "Name, @handle, faction")}" value="${e(q)}"></label>
    ${people
      .map((c) => {
        const key = [c.name, c.handle, c.faction, voices ? c.role : "", voices ? c.contactName : ""]
          .join(" ")
          .toLowerCase();
        const current = c.id === ctx.activePersona.id;
        const action = voices
          ? `data-cn="select-writer" data-id="${e(c.id)}" aria-pressed="${current}"`
          : `data-open-profile="${e(c.id)}"`;
        const meta = voices && c.contactName && c.name !== c.contactName ? c.contactName : c.faction;
        return `<button type="button" ${action} data-cn-match="${e(key)}" ${key.includes(q.trim().toLowerCase()) ? "" : "hidden"}>
        ${face(c)}<span><b>${e(c.name)} ${c.verified ? icon("circle-check") : ""}</b><small>${e(c.handle)}${meta ? " · " + e(meta) : ""}</small></span>
        ${voices && post?.likes?.includes(c.id) ? icon("heart") : ""}${voices && post?.comments?.some((x) => x.authorId === c.id) ? icon("comment") : ""}
        ${icon(voices && current ? "check" : "chevron-right")}</button>`;
      })
      .join("")}
    <p class="cn-empty">${t("Никого не найдено", "Nobody found")}</p></div>`;
}

function viewMedia(ctx, t) {
  const { modal, contactsById, activePersona, worldState } = ctx;
  const c = contactsById.get(modal.owner);
  const story = modal.op === "watch";
  const list = c ? (story ? c.stories : profileGallery(c, worldState.posts || [])) : [];
  const index = list.findIndex((item) => item.id === modal.id);
  const item = list[index];
  if (!item)
    return `<div class="cn-empty">${story ? t("История завершена", "Story expired") : t("Фото удалено", "Photo removed")}</div>`;
  const own = activePersona.id === c.id;
  const nav = (dir, fa, label) =>
    `<button type="button" data-cn="${modal.op}" data-owner="${e(c.id)}" data-id="${e(list[index + dir]?.id || "")}" ${list[index + dir] ? "" : "disabled"} aria-label="${label}">${icon(fa)}</button>`;
  const left = Math.max(1, Math.ceil((item.expiresAt - Date.now()) / 60000));
  const remaining = left >= 60 ? Math.ceil(left / 60) + t(" ч", " h") : left + t(" мин", " min");
  return `<div class="cn-watch ${story ? "cn-story" : ""}" style="--ink:${accents[c.accent]}" ${story ? `data-cn-until="${item.expiresAt}"` : ""}>
    ${story ? `<div class="cn-steps">${list.map((_, i) => `<i class="${i <= index ? "active" : ""}"></i>`).join("")}</div>` : ""}
    <button type="button" class="cn-by" data-open-profile="${e(c.id)}">${face(c)}<b>${e(c.name)}</b><small>${e(formatRelativeTime(item.timestamp, Date.now(), ctx.lang))}</small></button>
    <div class="cn-frame ${item.image ? "" : "cn-type"}">
      ${item.image ? `<button type="button" data-lightbox-img="${e(item.image)}" aria-label="${t("Увеличить", "Zoom")}">${image(item.image)}</button>` : ""}
      ${item.text ? `<p>${e(item.text)}</p>` : ""}
    </div>
    <div class="cn-navigation">${nav(-1, "chevron-left", t("Назад", "Previous"))}
      <span>${index + 1} / ${list.length}</span>${nav(1, "chevron-right", t("Далее", "Next"))}
      ${story ? `<small>${icon("clock")} ${t("Ещё ", "Left ")}${remaining}</small>` : ""}
      ${
        item.post
          ? button("locate", "align-left", t("К посту", "Post"), item.id)
          : own
            ? button(
                "remove",
                "trash",
                modal.confirm ? t("Удалить?", "Delete?") : "",
                item.id,
                `aria-label="${t("Удалить", "Delete")}"`,
              )
            : canCitiDm(ctx, c)
              ? privateButton(ctx, c)
              : c.id === ctx.agentPersona.id
                ? ""
                : `<button type="button" data-start-dm="${e(c.id)}" aria-label="${t("Написать", "Message")}">${icon("comment")}</button>`
      }
    </div>
    ${own || item.post || canCitiDm(ctx, c) ? "" : agentLine(ctx, c.id)}
  </div>`;
}

function direct(ctx, t) {
  const { activePersona: writer, modal, worldState, contactsById } = ctx;
  const peer = contactsById.get(modal.id);
  if (!canCitiDm(ctx, peer) || writer.id !== modal.actor)
    return `<div class="cn-empty">${t("Персонаж недоступен", "Character unavailable")}</div>`;
  const chat = worldState.chats.find((c) => c.id === modal.chatId);
  const messages = (chat?.messages ?? []).filter((m) => !isMessageBurned(m)).slice(-4);
  const locked = modal.busy ? "disabled" : "";
  return `<div class="cn-direct">
    <div class="cn-recipient">${face(peer)}<span><strong>${e(peer.name)}</strong><small>${e(peer.handle)}</small></span>${icon("lock")}</div>
    ${
      messages.length
        ? `<div class="cn-log" data-cn-log>${messages
            .map((m) => {
              const mine = m.senderId === writer.id;
              const preview =
                m.text ||
                m.poll?.question ||
                m.sharedPost?.excerpt ||
                m.mapPin?.name ||
                m.foundryDoc?.name ||
                t("Вложение в Pulse", "Attachment in Pulse");
              return `<div class="${mine ? "mine" : "peer"}" ${m.burnAt ? `data-cn-until="${Number(m.burnAt)}"` : ""}><p>${e(preview)}</p><time>${e(formatShortTime(m.timestamp, ctx.lang))}</time></div>`;
            })
            .join("")}</div>`
        : ""
    }
    <form class="cpr-sheet-form" data-cn-form data-cn-private>
      <label class="cpr-field"><span class="cn-sender">${face(writer)}${ctx.isGM ? t("От лица", "As") : t("Вы", "You")} <b>${e(writer.name)}</b></span>
      <textarea name="text" rows="3" maxlength="2000" placeholder="${t("Личное сообщение…", "Private message…")}" required ${locked}>${e(modal.draft.text)}</textarea></label>
      <div class="cn-footer">
        <button type="button" data-cn="open-pulse" ${locked}>${icon("comments")} ${t("Открыть Pulse", "Open Pulse")}</button>
        <button type="submit" ${locked}>${icon("paper-plane")} ${t("Отправить", "Send")}</button>
      </div>
    </form>
  </div>`;
}

function editor(ctx, t) {
  const { activePersona: me, modal, lang } = ctx;
  const { op, draft: d } = modal;
  const profile = op === "profile",
    story = op === "story",
    post = op === "post",
    edit = op === "edit";
  const field = (name, title, limit, rows = 0) =>
    `<label class="cpr-field"><span>${title}</span>${
      rows
        ? `<textarea name="${name}" rows="${rows}" maxlength="${limit}">${e(d[name] || "")}</textarea>`
        : `<input type="text" name="${name}" maxlength="${limit}" value="${e(d[name] || "")}" ${["name", "handle"].includes(name) ? "required" : ""}>`
    }</label>`;
  const fileKey = profile ? "cover" : "image";
  const media = `<div class="cn-media">
     <div class="cn-preview ${profile ? "cn-banner" : ""}">${image(d[fileKey])}${profile ? face({ ...me, avatar: d.socialAvatar || d.contactAvatar || me.avatar }) : ""}</div>
     <label class="cpr-field"><span>${profile ? t("Обложка", "Cover") : t("Фото", "Photo")}</span>
     <div class="cpr-input-with-btn">
       <input type="text" name="${fileKey}" maxlength="2048" placeholder="${t("Путь к файлу или ссылка", "Path or URL")}" value="${e(d[fileKey] || "")}">
       <button type="button" class="cn-btn" data-filepicker-for="${fileKey}" aria-label="${t("Выбрать файл", "Choose file")}">${icon("folder-open")}</button>
     </div></label></div>`;
  let fields = "";
  if (profile) {
    const tones = [
      t("Красный", "Red"),
      t("Голубой", "Ice"),
      t("Золотой", "Gold"),
      t("Сиреневый", "Violet"),
      t("Розовый", "Rose"),
      t("Мятный", "Mint"),
    ];
    const portrait =
      ctx.isGM && isCitiNpc(me)
        ? `<label class="cpr-field"><span>${t("Аватар в CitiNet", "CitiNet avatar")}</span>
      <div class="cpr-input-with-btn">
        <input type="text" name="socialAvatar" maxlength="2048" placeholder="${t("Из карточки NPC", "From NPC contact")}" value="${e(d.socialAvatar)}">
        <button type="button" class="cn-btn" data-filepicker-for="socialAvatar" aria-label="${t("Выбрать аватар", "Choose avatar")}">${icon("folder-open")}</button>
      </div></label>`
        : "";
    fields = `${media}${portrait}<div class="cn-tones"><span>${t("Цвет профиля", "Profile color")}</span>${Object.entries(
      accents,
    )
      .map(
        ([key, color], i) =>
          `<label style="--tone:${color}" title="${tones[i]}"><input type="radio" name="accent" value="${key}" ${d.accent === key ? "checked" : ""} aria-label="${tones[i]}"><i></i></label>`,
      )
      .join("")}</div>
      <div class="cn-pair">${field("name", t("Имя", "Name"), 48)}${field("handle", t("Ник", "Handle") + " @", 25)}</div>
      ${field("statusText", t("Статус", "Status"), 90)}
      ${field("bio", t("О себе", "Bio"), 300, 3)}
      <div class="cn-pair"><label class="cpr-field"><span>${t("Район", "District")}</span>
        <select name="district"><option value="">Night City</option>
         ${NIGHT_CITY_DISTRICTS.map((p) => `<option value="${e(p.id)}" ${p.id === d.district ? "selected" : ""}>${e(lang === "ru" ? p.ru : p.en)}</option>`).join("")}
        </select></label>${field("faction", t("Группировка", "Faction"), 48)}</div>`;
  } else {
    const by = `${face(me)}<b>${e(me.name)}</b><small>${e(me.handle)}</small>`;
    fields = `${ctx.isGM && (post || story) ? `<button type="button" class="cn-by" data-cn="voices" title="${t("Сменить автора", "Change author")}">${by}${icon("chevron-down")}</button>` : `<div class="cn-by">${by}</div>`}
      ${story ? `<div class="cn-note">${icon("clock")} ${t("Видно всем в CitiNet в течение 24 часов", "Visible to everyone in CitiNet for 24 hours")}</div>` : ""}
      ${field("text", op === "photo" ? t("Подпись", "Caption") : t("Текст", "Text"), post || edit ? 1500 : 240, post || edit ? 4 : 3)}
      ${media}
      ${
        post
          ? `<label class="cpr-field"><span>${t("Место на карте", "Map pin")}</span>
         <select name="pinId"><option value="">${t("Без геометки", "No location")}</option>
         ${listNightCityPins(lang)
           .map(
             (p) => `<option value="${e(p.id)}" ${p.id === d.pinId ? "selected" : ""}>${e(p.name)}</option>`,
           )
           .join("")}</select></label>`
          : ""
      }`;
  }
  const photos =
    profile && me.source === "foundry-actor" && !isCitiNpc(me)
      ? renderPhotoControls(globalThis.game?.actors?.get?.(me.actorId))
      : "";
  return `<form class="cpr-sheet-form" data-cn-form ${post ? "data-form-create-post" : ""} style="--ink:${accents[d.accent] || accents[me.accent]}">
    ${fields}
    <div class="cn-footer"><button type="button" data-action="close-modal">${t("Отмена", "Cancel")}</button>
    <button type="submit" ${modal.busy ? "disabled" : ""}>${modal.busy ? t("Сохранение…", "Saving…") : profile || edit ? t("Сохранить", "Save") : op === "photo" ? t("В галерею", "Add photo") : t("Опубликовать", "Publish")}</button></div>
  </form>${photos ? `<details class="cn-agent"><summary>${icon("camera")} ${t("Аватар и фото для звонков", "Avatar and call photo")}</summary>${photos}</details>` : ""}`;
}

export function citiDialog(raw) {
  const ctx = socialContext(raw);
  const op = ctx.modal.choosing ? "voices" : ctx.modal.op;
  const t = (ru, en) => word(ctx, ru, en);
  const title = {
    profile: t("Изменить профиль", "Edit profile"),
    photo: t("Новое фото", "New photo"),
    post: t("Новый пост", "New post"),
    story: t("Новая история", "New story"),
    edit: t("Изменить пост", "Edit post"),
    watch: t("Истории", "Stories"),
    inspect: t("Фотографии", "Photos"),
    people: t("Люди в CitiNet", "People in CitiNet"),
    following: t("Подписки", "Following"),
    followers: t("Подписчики", "Followers"),
    voices: t("От чьего лица?", "Choose author"),
    likes: t("Кому понравилось", "Liked by"),
    private: t("Личные сообщения", "Direct messages"),
  }[op];
  const body =
    op === "private"
      ? direct(ctx, t)
      : ["watch", "inspect"].includes(op)
        ? viewMedia(ctx, t)
        : ["people", "following", "followers", "voices", "likes"].includes(op)
          ? directory(ctx, t)
          : editor(ctx, t);
  return { title, body: body + `<div class="cn-error" role="alert">${e(ctx.modal.error || "")}</div>` };
}
