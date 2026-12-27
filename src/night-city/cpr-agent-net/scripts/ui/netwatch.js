import { withFeature } from "../../../../modules/night-city/registry.js";
import { MODULE_ID } from "../data/constants.js";
import {
  getLiveDirectory,
  getWorldState,
  onStateChange,
  onHoloCallEvent,
  dispatchAction,
  startHoloCall,
} from "../state/socket-sync.js";
import { isPersonaJammed } from "../state/gm-tools-store.js";
import { beginScene, liveGig, livePhase } from "../state/scene.js";
import { escapeHtml as e, safeMediaUrl, makeId } from "../state/utils.js";
import { load, save, example, editor, options, contract } from "./director-drafts.js";
import { hero, icon, photo, money } from "./story.js";
import hud from "./holo-call-hud.js";

let panel,
  phone,
  db,
  edit,
  confirm,
  busy = false,
  tab = 0,
  target = "",
  ringing;
const live = () => liveGig(getWorldState());
const current = () => (live() && db.active?.id === live().id ? db.active.data : db.library[db.id]);
const records = () => db.history.filter((x) => x.gigId === live()?.id);
const warn = (msg) => globalThis.ui?.notifications?.warn(msg);
function log(gigId, text, ok = false) {
  db.history = [...db.history.slice(-99), { at: Date.now(), gigId, text, ok }];
  save(db);
  draw();
}
onStateChange(() => draw());
Hooks.on("userConnected",withFeature("cpr-agent-net", () => draw()));
Hooks.on("updateUser",withFeature("cpr-agent-net", () => draw()));
onHoloCallEvent(async (ev) => {
  if (["decline", "hangup"].includes(ev.phase)) queueMicrotask(draw);
  const call = ringing;
  if (!call || !game.user.isGM || call.callId !== ev.callId) return;
  if (ev.phase === "hangup" || ev.phase === "decline") {
    ringing = null;
    log(call.gigId, call.receiver.name + " · " + (ev.phase === "decline" ? "вызов отклонён" : "нет ответа"));
    return;
  }
  if (
    ev.phase !== "accept" ||
    ev.responderUserId !== call.receiver.ownerUserId ||
    ev.responder?.id !== call.receiver.id
  )
    return;
  ringing = null;
  const { receiver, line, name, callId, gigId } = call;
  if (live()?.id !== gigId || livePhase(live()) === "closed" || isPersonaJammed(getWorldState(), receiver.id))
    return;
  try {
    const Chat = globalThis.foundry?.documents?.ChatMessage ?? globalThis.ChatMessage;
    const destination = receiver.ownerUserId;
    const message = await Chat.create({
      whisper: [game.user.id, destination],
      speaker: { alias: name },
      content: `<div style="background:#08111e;color:#eef6ff;padding:10px;border-left:3px solid #45eeee"><strong style="color:#45eeee">AGENT　/　${e(name)}</strong><br>${e(line)}</div>`,
      flags: { [MODULE_ID]: { sceneLine: { gigId, callId, name, line, target: destination } } },
    });
    if (!message) throw new Error("ChatMessage was not created");
    log(gigId, receiver.name + " · ответил, подсказка отправлена", true);
  } catch (error) {
    console.error(error);
    log(gigId, receiver.name + " · не удалось отправить подсказку");
  }
});

const button = (id, label, style = "", disabled = false) =>
  `<button type="button" data-do="${id}" class="${style}" ${disabled ? "disabled" : ""}>${label}</button>`;
const mini = (id, title, fa) =>
  `<button type="button" data-do="${id}" title="${title}" aria-label="${title}">${icon(fa)}</button>`;
const names = (g, people) => g.assignedIds.map((id) => people.get(id)?.name || "—").join(", ");
const receivers = () =>
  getLiveDirectory().filter(
    (c) => c.kind === "player" && c.ownerUserId && c.online && !isPersonaJammed(getWorldState(), c.id),
  );

function events(g, d, people) {
  const s = g?.scene,
    phase = livePhase(g);
  const valid = g && phase !== "closed";
  const list = receivers(),
    selected = list.find((c) => c.id === target) || list[0];
  target = selected?.id || "";
  const caller = people.get(d.caller),
    author = people.get(d.author);
  const sent = records().some((x) => x.ok);
  const done = [sent, !!s?.postId, !!s?.newsId];
  const cues = [
    ["Личный звонок", "Голосовая улика", caller?.callAvatar || caller?.avatar, caller?.name, d.line],
    [d.postTitle, "Публикация в CitiNet", d.postImage, author?.name, d.post],
    [d.newsTitle, "Экстренный выпуск N54", d.newsImage, "N54 NEWS", d.news],
  ];
  const c = cues[tab];
  const blocked =
    !valid || (tab === 0 ? !selected || !caller || hud.activeCall : done[tab] || (tab === 1 && !author));
  const action =
    tab === 0
      ? hud.activeCall
        ? "Вызов идёт"
        : selected
          ? "Позвонить · " + e(selected.name)
          : "Нет игроков на связи"
      : done[tab]
        ? "Опубликовано"
        : tab === 1
          ? "Опубликовать в CitiNet"
          : "Выйти в эфир";
  return `<div class="nw-sub">События сцены<small>0${done.filter(Boolean).length} / 03</small></div>
 <div class="nw-cues">${cues
   .map(
     ([title, desc, src], i) => `<button type="button" data-tab="${i}" aria-pressed="${tab === i}">
 ${photo(src)}<span><b>${e(title)}</b><small>${desc}</small></span><small>${done[i] ? icon("check") + (i ? " В эфире" : " Доставлено") : i ? "Весь город" : e(selected?.name || "Лично")}</small>${icon("chevron-right")}</button>`,
   )
   .join("")}</div>
 <div class="nw-preview">
 <div class="nw-sub"><b>${e(c[3] || "Выбери NPC")}</b>
 ${tab === 0 && selected ? `<select aria-label="Кому позвонить" data-target>${options(list, target)}</select>` : `<small>${tab ? "Публично" : "Лично"}</small>`}</div>
 <p>${e(c[4])}</p>
 ${!g ? button("start", "Опубликовать заказ для всех", "nw-main") : valid ? button("cue", action, blocked ? "" : "nw-main", blocked) : ""}
 </div>`;
}
function outcome(g, d, people) {
  const phase = livePhase(g),
    s = g.scene;
  const count = g.assignedIds.length;
  const pay = money(Math.floor(g.rewardEb / Math.max(1, count)));
  const votes = s.votes.map((v) => ({
    text: (people.get(v.persona)?.name || "—") + " · " + s[v.phase][v.index],
    at: v.at,
  }));
  const titles = {
    postId: "CitiNet · пост опубликован",
    newsId: "N54 · выпуск в эфире",
    reveal: "Событие раскрыто",
    result: "Финал выбран",
  };
  const log = [...votes, ...records(), ...s.log.map((r) => ({ text: titles[r.key], at: r.at }))].sort(
    (a, b) => b.at - a.at,
  );
  return `<div class="nw-team">${icon("users")} ${count ? e(names(g, people)) : "Ждём команду"}</div>
 ${log.length ? `<div class="nw-log">${log.map((r) => `<div><time>${new Date(r.at).toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}</time> ${e(r.text)}</div>`).join("")}</div>` : ""}
 <details class="nw-fold" ${phase !== "approach" || votes.length ? "open" : ""}><summary>${phase === "closed" ? "Итог" : "Развязка"}</summary>
 ${phase === "approach" ? `<p>${e(d.reveal)}</p>${button("reveal", "Раскрыть событие всем")}` : ""}
 ${
   phase === "choice"
     ? `<p>${e(s.reveal)}</p>${s.bonus ? `<label><input type="checkbox" data-bonus> Тихий проход　+${money(s.bonus)}</label>` : ""}
 ${button("paid", e(s.choice[0]) + " · гонорар", "", !count)}${button("favor", e(s.choice[1]) + " · без оплаты")}`
     : ""
 }
 ${s.result ? `<p>${e(s.result)}</p>` : ""}
 ${phase === "result" ? (s.settling ? "<p>Идёт выплата. Если связь прервалась, проверь баланс каждого персонажа перед ручным расчётом.</p>" : button("pay", "Выплатить по " + pay + " · " + count + " чел.", "nw-main", !count)) : ""}
 ${phase === "closed" ? `<small>${g.paidAt ? "Выплачено по " + pay : g.status === "failed" ? "Заказ сорвался" : "Без выплаты"}</small>${button("archive", "Убрать с главного экрана")}` : button("fail", "Сорвать заказ", "nw-danger")}
 </details>`;
}
function draw() {
  if (!panel || !game.user.isGM || edit) return;
  const g = live(),
    d = current(),
    people = new Map(getLiveDirectory().map((p) => [p.id, p]));
  const missing = g && db.active?.id !== g.id;
  const order = g || { ...contract(d), scene: beginScene(d) };
  const pos = panel.querySelector(".nw-body")?.scrollTop || 0;
  const opened = panel.querySelector(".nw-fold")?.open;
  const bonus = panel.querySelector("[data-bonus]")?.checked;
  panel.querySelector(".nw-body").innerHTML = `${hero(order)}
 <section>
 ${
   !g
     ? `<div class="nw-tools"><select data-library aria-label="Библиотека сцен">${options(
         Object.entries(db.library).map(([id, obj]) => ({ id, name: obj.title })),
         db.id,
       )}</select>${mini("copy", "Создать на основе этой сцены", "copy")}${mini("new", "Новая сцена", "plus")}${mini("edit", "Изменить", "pen")}${Object.keys(db.library).length > 1 ? mini("delete", "Удалить черновик", "trash") : ""}</div>`
     : ""
 }
 ${
   missing
     ? `<div class="nw-note">Сценарий хранится на устройстве ведущего, который начал игру.</div>${button(livePhase(g) === "closed" ? "archive" : "fail", livePhase(g) === "closed" ? "В архив" : "Сорвать заказ")}`
     : `<div class="nw-note">${icon("lock")}<div><b>Только ГМ</b><p>${e(d.note)}</p></div>${g ? mini("edit", "Изменить события", "pen") : ""}</div>
 ${!g || livePhase(g) !== "closed" ? events(g, d, people) : ""}
 ${
   g
     ? outcome(g, d, people)
     : `<details class="nw-fold"><summary>Что увидят игроки</summary>
 <p>${e(d.brief)}</p><small>${e(d.loud)}　/　${e(d.quiet)}</small><small>Гонорар на команду · ${money(d.reward)}　/　Бонус · ${money(d.bonus)}</small></details>`
 }`
 }
 </section>`;
  const fold = panel.querySelector(".nw-fold");
  if (fold && opened) fold.open = true;
  if (bonus && panel.querySelector("[data-bonus]")) panel.querySelector("[data-bonus]").checked = true;
  panel.querySelector(".nw-body").scrollTop = pos;
}

function editScene(d, copy = false) {
  edit = { id: copy ? makeId("draft") : db.id, active: live()?.id };
  const body = panel.querySelector(".nw-body");
  body.innerHTML = editor(d, getLiveDirectory(), !!live());
  body.scrollTop = 0;
}
async function run(action, params) {
  const result = await dispatchAction(action, params);
  if (!result.ok) throw new Error(result.reason);
  return result;
}
function ask(id, text, label, params = {}) {
  confirm = { id, params, gigId: live()?.id };
  const el = panel.querySelector(".nw-confirm");
  el.innerHTML = `<p>${e(text)}</p><div class="nw-links">${button("back", "Отмена")}${button("yes", label, "nw-main")}</div>`;
  el.hidden = false;
  panel.querySelector(".nw-body").inert = true;
  el.querySelector("button").focus();
}
function cancel() {
  confirm = null;
  panel.querySelector(".nw-confirm").hidden = true;
  panel.querySelector(".nw-body").inert = false;
}
async function act(id) {
  const g = live(),
    d = current(),
    gigId = g?.id;
  if (id === "close") {
    panel.remove();
    panel = null;
    confirm = null;
    edit = null;
    return;
  }
  if (id === "cancel") {
    edit = null;
    draw();
    return;
  }
  if (id === "back") {
    cancel();
    return;
  }
  if (confirm && id !== "yes") return;
  if (id === "market") {
    (await import("./broker.js")).openBroker(phone);
    return;
  }
  if (id === "deck" || id === "phone") {
    phone.open(id === "deck" ? "gm-deck" : g ? "story" : "home");
    phone.rootEl.style.zIndex = String(+panel.style.zIndex + 1);
    return;
  }
  if (id === "edit") return editScene(d);
  if (id === "copy") return editScene({ ...d, title: d.title + " Ⅱ" }, true);
  if (id === "new")
    return editScene(
      {
        ...example(),
        title: "",
        brief: "",
        line: "",
        note: "",
        postTitle: "",
        post: "",
        news: "",
        newsTitle: "",
        loud: "Действовать открыто",
        quiet: "Пройти тихо",
        first: "Выполнить заказ",
        second: "Отступить",
        reveal: "",
        favor: "",
        paid: "",
      },
      true,
    );
  if (id === "delete") return ask(id, "Удалить местный черновик «" + d.title + "»?", "Удалить");
  if (id === "start") {
    const payload = contract(d);
    if (!payload.mapPin || !getLiveDirectory().some((c) => c.id === d.fixerId))
      return warn("Проверь локацию и фиксера в редакторе.");
    save(db);
    const r = await run("createGig", payload);
    db.active = { id: r.gigId, data: structuredClone(d) };
    save(db);
    tab = 0;
  } else if (id === "cue" && g) {
    if (tab === 0) {
      const receiver = receivers().find((c) => c.id === target);
      const caller = getLiveDirectory().find((p) => p.id === d.caller);
      if (!receiver || !caller || hud.activeCall) return warn("Абонент недоступен.");
      const call = startHoloCall({ caller, targetPersonaId: receiver.id });
      if (call) ringing = { gigId, callId: call.callId, name: caller.name, line: d.line, receiver };
    } else if (tab === 1) {
      await run("createPost", {
        sceneId: gigId,
        authorId: d.author,
        text: d.post,
        image: d.postImage,
        mapPin: g.mapPin,
      });
      tab = 2;
    } else
      await run("createNews", {
        sceneId: gigId,
        headline: d.newsTitle,
        body: d.news,
        image: d.newsImage,
        district: g.district,
        priority: "breaking",
        mapPin: g.mapPin,
      });
  } else if (id === "reveal")
    await run("sceneStep", { gigId, step: id, reveal: d.reveal, first: d.first, second: d.second });
  else if (id === "paid" || id === "favor") {
    const bonus = id === "paid" && !!panel.querySelector("[data-bonus]")?.checked;
    return ask(id, d[id] + (bonus ? "   +" + money(g.scene.bonus) : ""), "Показать финал", {
      step: "resolve",
      index: id === "paid" ? 0 : 1,
      result: d[id],
      bonus,
    });
  } else if (id === "pay") {
    return ask(
      id,
      names(g, new Map(getLiveDirectory().map((p) => [p.id, p]))) +
        " · по " +
        money(Math.floor(g.rewardEb / g.assignedIds.length)) +
        " на лист каждого персонажа.",
      "Выплатить",
    );
  } else if (id === "fail") return ask(id, "Закрыть заказ без выплаты?", "Сорвать заказ");
  else if (id === "archive") await run("sceneStep", { gigId, step: id });
  else if (id === "yes" && confirm) {
    const cmd = confirm;
    cancel();
    if (gigId !== cmd.gigId) return;
    if (cmd.id === "delete") {
      delete db.library[db.id];
      db.id = Object.keys(db.library)[0];
      save(db);
    } else if (cmd.id === "pay") await run("payoutGig", { gigId });
    else if (cmd.id === "fail") await run("updateGigStatus", { gigId, status: "failed" });
    else await run("sceneStep", { gigId, ...cmd.params });
  }
  draw();
}
function wire(el) {
  el.addEventListener("pointerdown", () => {
    if (!edit && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
  });
  el.addEventListener("change", (ev) => {
    if (ev.target.matches("[data-target]")) target = ev.target.value;
    else if (ev.target.matches("[data-library]")) {
      db.id = ev.target.value;
      save(db);
      tab = 0;
    } else return;
    draw();
  });
  el.addEventListener("submit", (ev) => {
    ev.preventDefault();
    if (!edit || !game.user.isGM) return;
    if (live()?.id !== edit.active) {
      warn("Сцена изменилась. Открой редактор заново.");
      return;
    }
    const values = Object.fromEntries([...new FormData(ev.target)].map(([k, v]) => [k, v.trim()]));
    if (
      Object.values(values).some((v) => !v) ||
      ["cover", "postImage", "newsImage"].some((k) => k in values && !safeMediaUrl(values[k]))
    )
      return warn("Проверь текст и пути к изображениям.");
    if (edit.active) Object.assign(db.active.data, values);
    else {
      db.id = edit.id;
      db.library[db.id] = values;
    }
    save(db);
    edit = null;
    draw();
  });
  el.addEventListener("click", async (ev) => {
    if (!game.user.isGM || busy) return;
    const btn = ev.target.closest("button");
    if (!btn) return;
    if (btn.dataset.file) {
      const input = btn.previousElementSibling;
      const Picker =
        globalThis.foundry?.applications?.apps?.FilePicker?.implementation || globalThis.FilePicker;
      if (Picker)
        new Picker({
          type: "image",
          callback: (path) => {
            input.value = path;
          },
        }).render(true);
      return;
    }
    if (btn.dataset.tab !== undefined) {
      tab = Number(btn.dataset.tab);
      draw();
      return;
    }
    if (btn.dataset.do) {
      busy = true;
      try {
        await act(btn.dataset.do);
      } catch (error) {
        console.error(error);
        warn("NETWATCH · Действие не завершено. Проверь состояние сцены и журнал Foundry.");
        draw();
      } finally {
        busy = false;
      }
    }
  });
  el.addEventListener("keydown", (ev) => {
    ev.stopPropagation();
    if (ev.key === "Escape") {
      ev.preventDefault();
      if (confirm) cancel();
      else if (edit) {
        edit = null;
        draw();
      } else void act("close");
    }
  });
  const bar = el.querySelector("header");
  bar.onpointerdown = (ev) => {
    if (ev.target.closest("button") || ev.button !== 0) return;
    const x = ev.clientX - el.offsetLeft,
      y = ev.clientY - el.offsetTop;
    bar.setPointerCapture(ev.pointerId);
    bar.onpointermove = (event) => {
      el.style.left = Math.max(0, Math.min(innerWidth - el.offsetWidth, event.clientX - x)) + "px";
      el.style.top = Math.max(0, Math.min(innerHeight - el.offsetHeight, event.clientY - y)) + "px";
    };
    bar.onlostpointercapture = () => {
      bar.onpointermove = null;
    };
  };
}
export function openNetwatch(app) {
  if (!game.user.isGM) return;
  phone = app;
  if (!panel) {
    db = load();
    panel = document.createElement("aside");
    panel.className = "cpr-nw nw-director";
    panel.tabIndex = -1;
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "NETWATCH");
    panel.innerHTML = `<header><span class="nw-logo"></span><strong>NETWATCH</strong><b>Пульт ГМ</b>
   ${mini("market", "Даркнет и чёрный рынок", "mask")}${mini("phone", "Агент", "mobile-screen")}${mini("deck", "Помехи, слухи и заготовки", "sliders")}${mini("close", "Закрыть", "xmark")}</header>
   <div class="nw-body"></div><div class="nw-confirm" hidden></div>`;
    document.body.append(panel);
    wire(panel);
  }
  panel.style.zIndex = String(
    Math.max(
      110,
      ...[...document.querySelectorAll(".application,.cpr-agent-phone")].map(
        (el) => parseInt(getComputedStyle(el).zIndex) || 0,
      ),
    ) + 1,
  );
  draw();
  panel.focus({ preventScroll: true });
  keepVisible();
}
function keepVisible() {
  if (!panel) return;
  if (panel.offsetLeft + panel.offsetWidth > innerWidth)
    panel.style.left = Math.max(0, innerWidth - panel.offsetWidth - 8) + "px";
  if (panel.offsetTop + panel.offsetHeight > innerHeight)
    panel.style.top = Math.max(0, innerHeight - panel.offsetHeight - 8) + "px";
}
window.addEventListener("resize", keepVisible);
