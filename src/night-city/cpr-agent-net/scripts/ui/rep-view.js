import { standing, STEP, LIMIT, salePrice } from "../state/reputation.js";
import { buysGear } from "../state/resale.js";
import { locked } from "../state/fixer-funds.js";
import { escapeHtml as e } from "../state/utils.js";
import { action } from "./darknet.js";
import { icon, photo } from "./story.js";
const rank = (n) =>
  n <= -4 ? "Вражда" : n < 0 ? "Недоверие" : n === 0 ? "Нейтралитет" : n < 4 ? "Доверие" : "Свой человек";
export const signed = (n) => (n > 0 ? "+" + n : n < 0 ? "−" + Math.abs(n) : "0");
export const color = (n) => (n < 0 ? "rep-low" : n > 0 ? "rep-high" : "rep-zero");
export function repNote(score) {
  return `<span class="rep-text ${color(score)}">Репутация ${signed(score)} · ${rank(score)}</span>`;
}
const contact = (name, img, detail) =>
  `<span class="rep-contact"><span>${photo(img) || icon("user")}</span><span><b>${e(name)}</b><small>${e(detail)}</small></span></span>`;
function player(user) {
  const actor = typeof user.character === "string" ? game.actors.get(user.character) : user.character;
  return contact(
    actor?.name || user.name || user.id,
    actor?.img || user.avatar,
    actor ? user.name || user.id : "Без персонажа",
  );
}

export function reputationList(m, list, selected) {
  const fixers = [...list.values()].filter((c) => buysGear(c, m) || m.wallets?.some((w) => w.id === c.id));
  const npc = fixers.find((x) => x.id === selected) || fixers[0];
  if (!npc) return "<p>Сначала создай контакт с ролью «Фиксер».</p>";
  const users = game.users.contents.filter((u) => !u.isGM);
  return `<div class="dn-tools"><h3>Репутация</h3></div>
 <div class="rep-fixer">${photo(npc.avatar)}<label>Фиксер<select name="repFixer">${fixers.map((c) => `<option value="${e(c.id)}" ${npc.id === c.id ? "selected" : ""}>${e(c.name)}</option>`).join("")}</select></label></div>
 <small>Нажми на игрока, чтобы изменить отношение фиксера. Чем выше доверие, тем больше он платит за вещи и тем дешевле продаёт свои.</small>
 <div class="rep-roster"><div><span>Игрок</span><span>Репутация</span><span>Выкуп</span><span>Продажа</span></div>
 ${
   users
     .map((u) => {
       const { score } = standing(m, npc.id, u.id);
       return action(
         "repEdit",
         player(u) +
           `<span class="rep-text ${color(score)}">${signed(score)}<small>${rank(score)}</small></span><b>${signed(score * STEP)}%</b><b>${signed(-score * STEP)}%</b>${icon("pen")}`,
         u.id,
         "rep-member",
         locked(m, npc.id),
       );
     })
     .join("") || "<p>В этом мире пока нет игроков.</p>"
 }</div>${locked(m, npc.id) ? "<small>Сначала проверь незавершённый расчёт фиксера.</small>" : ""}`;
}
export function repEditor(r, npc) {
  const user = game.users.get(r.userId);
  return `<div class="dn-tools"><h3>Репутация у фиксера</h3></div>
 <div class="rep-editor"><div class="rep-who">${player(user)}${icon("arrows-left-right")}${contact(npc.name, npc.avatar, npc.handle)}</div>
 <div data-rep-live></div>
 <div class="rep-steps">${Array.from({ length: LIMIT * 2 + 1 }, (_, i) => action("repStep", signed(i - LIMIT), i - LIMIT, color(i - LIMIT))).join("")}</div>
 <input type="hidden" name="score" value="${r.score}">
 <small>Пример для цены 100 €$. Каждый шаг меняет обе цены на ${STEP}%. Ноль возвращает обычные условия.</small></div>
 <small>Репутация привязана к игроку и сохраняется при смене персонажа. Завершённые сделки останутся без изменений.</small>`;
}
export function renderScore(panel, score) {
  panel.querySelector("[name=score]").value = score;
  for (const el of panel.querySelectorAll("[data-dn=repStep]"))
    el.setAttribute("aria-pressed", String(Number(el.dataset.key) === score));
  panel.querySelector("[data-rep-live]").innerHTML =
    `<div class="rep-rating ${color(score)}"><b>${signed(score)}</b>${rank(score)}</div><div class="dn-pair"><div><small>Фиксер платит · ${signed(score * STEP)}%</small><b>${salePrice(100, -score)} €$</b></div><div><small>Игрок платит · ${signed(-score * STEP)}%</small><b>${salePrice(100, score)} €$</b></div></div>`;
}
