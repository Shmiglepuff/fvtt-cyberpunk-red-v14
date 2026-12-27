import { MODULE_ID } from "../data/constants.js";
import { escapeHtml as e, makeId } from "../state/utils.js";
import { listNightCityPins, getNightCityMapApi } from "../state/integrations.js";
import { icon } from "./story.js";

const art = (file) => `systems/cyberpunk-red-core/night-city/${MODULE_ID}/assets/posts/post-${file}.webp`;
export function example() {
  return {
    title: "Последний рейс",
    fixerId: "npc-regina",
    caller: "npc-viktor",
    author: "npc-viktor",
    pin: "nc-afterlife",
    reward: 2000,
    bonus: 500,
    cover: art("afterlife"),
    brief:
      "Чёрное купе у «Посмертия». Достаньте кейс из багажника и привезите мне. Пломбу не срывать. Деньги при встрече.",
    note: "В кейсе — память пропавшего курьера. Фиксер хочет избавиться от свидетеля. Если команда шумит, запускай облаву.",
    loud: "Вскрыть багажник силой",
    quiet: "Найти код и открыть тихо",
    line: "Код от багажника — 0417. Если услышишь голос из кейса, не выключай его. Это мой брат.",
    post: "Узнал серийник пропавшего курьера. Слева на верстаке точно такой же модуль памяти, как у него в голове.",
    postTitle: "Фото из мастерской",
    postImage: art("dogtown-market"),
    newsTitle: "Облава у клуба",
    newsImage: art("ncpd-raid"),
    news: "У «Посмертия» оцепление. Патруль проверяет машины у главного входа. Служебный выезд пока свободен.",
    reveal:
      "Из кейса доносится голос. «Я курьер. Меня записали на этот чип. Если отдашь его фиксеру, меня сотрут».",
    first: "Передать кейс фиксеру",
    second: "Спасти курьера",
    paid: "Фиксер проверяет пломбу. Голос обрывается. «Вы своё дело сделали. Деньги сейчас придут».",
    favor:
      "Виктор подключает чип к деке. «Спасибо. С меня одна бесплатная операция». Фиксер аннулирует заказ.",
  };
}
export const pins = () => {
  const hidden = new Set((getNightCityMapApi()?.getPins?.() || []).filter((p) => p.gmOnly).map((p) => p.id));
  return listNightCityPins("ru").filter((p) => !hidden.has(p.id));
};
export function contract(d) {
  const mapPin = pins().find((p) => p.id === d.pin);
  return {
    title: d.title,
    brief: d.brief,
    fixerId: d.fixerId,
    mapPin,
    district: mapPin?.district || "watson",
    rewardEb: +d.reward,
    splitReward: true,
    scene: { cover: d.cover, bonus: +d.bonus, loud: d.loud, quiet: d.quiet },
  };
}
const storageKey = () => [MODULE_ID, "director-v1", game.world.id, game.user.id].join(".");
export function load() {
  const raw = localStorage.getItem(storageKey());
  if (raw) return JSON.parse(raw);
  const id = makeId("draft");
  return { id, library: { [id]: example() }, active: null, history: [] };
}
export function save(db) {
  if (!game.user.isGM) return;
  localStorage.setItem(storageKey(), JSON.stringify(db));
}
export function options(items, id) {
  return items
    .map((x) => `<option value="${e(x.id)}" ${id === x.id ? "selected" : ""}>${e(x.name)}</option>`)
    .join("");
}
export function editor(d, contacts, active) {
  const npcs = contacts.filter((p) => p.kind === "npc");
  const field = (k, label, type = "text", max = 96) => {
    const attrs = `name="${k}" required maxlength="${max}"`;
    const img = type === "img";
    return `<label>${label}<span>${
      type === "area"
        ? `<textarea ${attrs} rows="3">${e(d[k])}</textarea>`
        : type === "select"
          ? `<select ${attrs}>${options(k === "pin" ? pins() : npcs, d[k])}</select>`
          : `<input ${attrs} type="${img ? "text" : type}" value="${e(d[k])}" min="${k === "reward" ? 1 : 0}" max="5000000">`
    }
 ${img ? `<button type="button" data-file="${k}" title="Выбрать файл">${icon("folder-open")}</button>` : ""}</span></label>`;
  };
  const area = (k, label) => field(k, label, "area", 800);
  const img = (k, label) => field(k, label, "img", 512);
  const select = (k, label) => field(k, label, "select");
  return `<form class="nw-editor">
 <small>${icon("lock")} На этом устройстве · ${active ? "Уже опубликованные материалы не изменятся" : "Видно только тебе"}</small>
 ${
   active
     ? ""
     : `<h3>Карточка заказа</h3>${field("title", "Название")}<div>${select("fixerId", "Фиксер")}${select("pin", "Локация на карте")}</div>
 ${img("cover", "Обложка")}${area("brief", "Задача для игроков")}
 <div>${field("reward", "Гонорар на всех", "number")}${field("bonus", "Бонус за тишину", "number")}</div>
 <div>${field("loud", "План А")}${field("quiet", "Тихий план")}</div>`
 }
 ${area("note", "Только ГМ")}
 <h3>01　Личный звонок</h3>${select("caller", "Кто звонит")}${area("line", "Реплика после ответа")}
 <h3>02　CitiNet</h3>${select("author", "Автор")}${field("postTitle", "Заголовок на пульте")}${img("postImage", "Снимок")}${area("post", "Текст поста")}
 <h3>03　N54</h3>${field("newsTitle", "Заголовок")}${img("newsImage", "Кадр из эфира")}${area("news", "Экстренный выпуск")}
 <h3>04　Развязка</h3>${area("reveal", "Событие для всех")}${field("first", "Вариант с выплатой")}${area("paid", "Итог с выплатой")}${field("second", "Вариант без выплаты")}${area("favor", "Итог без выплаты")}
 <footer class="nw-links"><button type="button" data-do="cancel">Отмена</button><button type="submit" class="nw-main">Сохранить</button></footer>
 </form>`;
}
