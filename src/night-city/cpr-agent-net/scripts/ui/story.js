import { MODULE_ID, NIGHT_CITY_DISTRICTS } from "../data/constants.js";
import { liveGig, livePhase } from "../state/scene.js";
import { escapeHtml as e, safeMediaUrl } from "../state/utils.js";

export const money = (n) => Number(n).toLocaleString("ru-RU") + " €$";
export const icon = (name) => `<i aria-hidden="true" class="fa-solid fa-${name}"></i>`;
export const photo = (path) => (safeMediaUrl(path) ? `<img alt="" src="${e(safeMediaUrl(path))}">` : "");
export const place = (g) =>
  [NIGHT_CITY_DISTRICTS.find((d) => d.id === g.district)?.ru, g.mapPin?.name].filter(Boolean).join("   /   ");
export function hero(g, small = false) {
  return `<div class="nw-hero">${photo(g.scene.cover)}
 <div class="nw-stamp"><b>${livePhase(g) === "closed" ? "АРХИВ" : g.status === "active" ? "В ДЕЛЕ" : "ЗАКАЗ"}</b><strong>${money(g.rewardEb)}</strong></div>
 <div class="nw-heading"><small>${e(place(g))}</small><strong>${e(g.title)}</strong></div>
 ${small ? icon("chevron-right") : ""}</div>`;
}
export function homeStory(ctx) {
  const g = liveGig(ctx.worldState);
  return g
    ? `<button type="button" class="cpr-nw nw-mini" data-nav-route="story">${hero(g, true)}</button>`
    : "";
}
export function received(m) {
  const info = m.flags?.[MODULE_ID]?.sceneLine;
  if (!info || !m.author?.isGM || !m.whisper?.includes(game.user.id) || !m.isContentVisible) return;
  return info;
}
function myClue(id) {
  for (const m of [...(game.messages?.contents || [])].reverse()) {
    const info = received(m);
    if (info?.gigId === id && info.target === game.user.id) return info;
  }
}
export function sharedClue(m) {
  const info = m.flags?.[MODULE_ID]?.crewClue;
  if (!info || !m.whisper?.includes(game.user.id) || !m.isContentVisible) return;
  return info;
}
export async function forwardClue(ctx) {
  const g = liveGig(ctx.worldState);
  if (!g || ctx.jammed || !g.assignedIds.includes(ctx.activePersona.id)) return;
  const info = myClue(g.id);
  if (!info) return;
  const ids = g.assignedIds.map((id) => ctx.contactsById.get(id)?.ownerUserId).filter(Boolean);
  if (!ids.some((id) => id !== game.user.id)) return;
  const Chat = globalThis.foundry?.documents?.ChatMessage ?? globalThis.ChatMessage;
  await Chat.create({
    whisper: [
      ...new Set([...ids, game.user.id, ...game.users.contents.filter((u) => u.isGM).map((u) => u.id)]),
    ],
    speaker: { alias: ctx.activePersona.name },
    content: `<strong>AGENT　/　${e(g.title)}</strong><br>${e(info.line)}`,
    flags: { [MODULE_ID]: { crewClue: { gigId: g.id, callId: info.callId, line: info.line } } },
  });
}
export function renderStory(ctx) {
  const { worldState: state, contactsById: byId, activePersona: me, isGM } = ctx;
  const g = liveGig(state);
  if (!g)
    return `<div class="cpr-nw nw-story"><button data-nav-route="gigs">${icon("briefcase")} Все заказы</button></div>`;
  const s = g.scene,
    phase = livePhase(g),
    fixer = byId.get(g.fixerId);
  const joined = g.assignedIds.includes(me.id),
    taking = ["approach", "choice"].includes(phase);
  const clue = myClue(g.id);
  const team = [...(game.messages?.contents || [])].reverse().find((m) => sharedClue(m)?.gigId === g.id);
  const shared = team && sharedClue(team);
  const canShare = clue && joined && taking && g.assignedIds.length > 1 && shared?.callId !== clue.callId;
  const post = state.posts?.find((p) => p.id === s.postId);
  const news = state.news?.find((n) => n.id === s.newsId);
  const vote = s.votes.find((v) => v.persona === me.id && v.phase === phase);
  const result = g.status === "failed" ? "Заказ сорвался." : s.result;
  const actions = () => {
    if (isGM)
      return `<button type="button" data-nw-open class="nw-main">${icon("tower-broadcast")} Пульт ГМ</button>`;
    if (!taking)
      return `<button type="button" data-nav-route="wallet">${icon("wallet")} Баланс и переводы</button>`;
    if (me.ownerUserId !== game.user.id) return "<small>Назначьте персонажа игроку в Foundry.</small>";
    if (!joined)
      return `<button type="button" data-toggle-join-gig="${e(g.id)}" class="nw-main">Взять заказ</button>`;
    return `<small>Твой план увидят мастер и команда</small>${s[phase].map((label, i) => `<button type="button" data-nw-vote="${i}" data-gig="${e(g.id)}" data-phase="${phase}" class="${i === (vote?.index ?? 0) ? "nw-main" : ""}" aria-pressed="${vote?.index === i}">${vote?.index === i ? icon("check") : ""} ${e(label)}</button>`).join("")}`;
  };
  return `<div class="cpr-nw nw-story">${hero(g)}
 <section>
 <div class="nw-row">${photo(fixer?.avatar)}<div><b>${e(fixer?.name || "Фиксер")}</b>
 <small>${g.assignedIds.length ? "В группе · " + g.assignedIds.length : "Гонорар на команду"}${s.bonus && !result ? "   /   тихо +" + money(s.bonus) : ""}</small></div>
 <span class="nw-wave" aria-hidden="true">${[7, 13, 9, 19, 25, 11, 16, 6, 12, 17, 9].map((n) => `<i style="height:${n}px"></i>`).join("")}</span></div>
 <p>${e(g.brief)}</p>
 ${news || post ? `<button type="button" class="nw-jump" data-nw-evidence>${icon(news ? "tower-broadcast" : "camera")} ${e(news?.headline || "Снимок в CitiNet")} ${icon("arrow-down")}</button>` : ""}
 ${
   clue
     ? `<div class="nw-note">${icon("lock")} Личный канал · ${e(clue.name)}<p>${e(clue.line)}</p>
 ${canShare ? `<button type="button" data-nw-share>${icon("share")} Переслать группе и ГМ</button>` : shared?.callId === clue.callId ? "Передано группе" : ""}</div>`
     : ""
 }
 ${shared && shared.callId !== clue?.callId ? `<div class="nw-note">${icon("users")} От команды · ${e(team.speaker?.alias)}<p>${e(shared.line)}</p></div>` : ""}
 ${s.reveal ? `<div class="nw-note">${icon("wave-square")} Сигнал<p>${e(s.reveal)}</p></div>` : ""}
 ${result ? `<div class="nw-note nw-end">${icon("flag-checkered")} Итог<p>${e(result)}</p>${g.paidAt ? "Выплачено · " + money(Math.floor(g.rewardEb / g.assignedIds.length)) + " каждому" : phase === "result" ? "Ожидается выплата" : "Без выплаты"}</div>` : ""}
 <div class="nw-actions">${actions()}</div>
 <div class="nw-links">
 ${g.mapPin ? `<button type="button" data-focus-pin="${e(g.mapPin.id)}">${icon("location-dot")} Карта</button>` : ""}
 <button type="button" data-nav-route="citinet" data-nav-params="${e(JSON.stringify(post ? { postId: post.id } : {}))}">${icon("globe")} CitiNet</button>
 <button type="button" data-nav-route="news">${icon("newspaper")} N54</button></div>
 ${[news, post]
   .filter(Boolean)
   .map(
     (n) =>
       `<div class="nw-evidence">${n.image ? `<button type="button" data-lightbox-img="${e(safeMediaUrl(n.image))}">${photo(n.image)}${icon("expand")}</button>` : ""}<b>${e(n.headline || byId.get(n.authorId)?.name || "CitiNet")}</b><p>${e(n.body || n.text)}</p></div>`,
   )
   .join("")}
 ${g.assignedIds
   .map((id) => {
     const pick = s.votes.filter((v) => v.persona === id).at(-1);
     return `<div class="nw-member">${photo(byId.get(id)?.avatar)} <div>${e(byId.get(id)?.name)}<small>${pick ? e(s[pick.phase][pick.index]) : "В деле"}</small></div></div>`;
   })
   .join("")}
 ${joined && taking ? `<button type="button" class="nw-leave" data-toggle-join-gig="${e(g.id)}">Покинуть команду</button>` : ""}
 </section></div>`;
}
