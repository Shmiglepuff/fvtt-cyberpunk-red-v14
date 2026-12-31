import { contest, smash } from "./c93/fight.js";
import { shared } from "./c93/gear.js";
import { registerTime, tick93 } from "./c93/time.js";
import css from "../kr45/style.js";
import { esc } from "../ops/core.js";
import { sys, requireThat as ok, state, gear, card } from "./rules.js";
import {
  ask,
  fight,
  paired,
  walk,
  lock,
  treat,
  role,
  trauma,
  put,
} from "./actions.js";
import { resolveCare, administer, therapy, recover } from "./health.js";
import { gearAction, targeted } from "./equipment.js";
import { cards } from "./data.js";
import { pages, renderPage } from "./view.js";
const id = "cpr-six",
  query = sys + ".six";
const valid = (a) => a && ["character", "mook"].includes(a.type);
const handles = (a) =>
  valid(a) &&
  (game.users.activeGM ? game.users.activeGM === game.user : a.isOwner);
const names = {
  grab: "Захват",
  rescue: "Освобождение",
  wire: "Моноструна",
  escape: "Вырваться",
  release: "Отпустить",
  stand: "Встать",
  throw: "Бросок",
  choke: "Удушение",
  shield: "Живой щит",
  intercept: "Удар по щиту",
  wake: "В сознание",
  skip: "Пропустить действие",
  clear: "Пропустить движение",
};
const local = (a, b, m, d) => {
  switch (m) {
    case "duel":
      return contest(a, b, d);
    case "cover":
      return smash(a, b, d);
    case "sync":
      return shared(a, b, d);
    case "fight":
      return fight(a, b, d.mode, d.arg);
    case "treat":
      return treat(a, b, d.id, d.method, d.full, d.cyber);
    case "gear":
      return gearAction(a, b, d.id, d);
    case "dose":
      return administer(a, b, a.items.get(d.id));
    case "therapy":
      return therapy(a, b, d.id, d.clinic);
    case "rest":
      return recover(a, b, d.mode);
    case "tick":
      return resolveCare(b);
    default:
      throw Error("Нет такого действия");
  }
};
const resolve = (uuid) =>
  typeof uuid === "string" &&
  /^(?:Scene\.\w{16}\.Token\.\w{16}\.)?Actor\.\w{16}$/.test(uuid)
    ? fromUuid(uuid)
    : null;
export async function receive(q, { user } = {}) {
  try {
    ok(game.user === game.users.activeGM && user, "Нет ведущего");
    const a = await resolve(q.a),
      b = await resolve(q.b),
      d = q.d;
    ok(
      valid(a) &&
        valid(b) &&
        a.testUserPermission(user, "OWNER") &&
        d &&
        typeof d === "object",
      "Проверьте доступ",
    );
    ok(
      b.testUserPermission(user, "LIMITED") ||
        (b.token && !b.token.hidden) ||
        state(a).hold?.peer === b.uuid,
      "Цель недоступна",
    );
    const item = a.items.get(d.id),
      entry = cards[card(item)];
    const name =
      q.m === "duel" && item
        ? "Боевая проверка • " + item.name
        : q.m === "cover" && item
          ? "Атака по укрытию • " + item.name
          : q.m === "sync" && [68, 76].includes(card(item))
            ? item.name
            : q.m === "fight" &&
                Object.hasOwn(names, d.mode) &&
                !["wake", "clear", "skip", "stand"].includes(d.mode)
              ? names[d.mode]
              : q.m === "gear" && targeted.includes(entry?.mode)
                ? item.name
                : q.m === "treat" &&
                    ["FirstAid", "Paramedic", "Surgery"].includes(d.method)
                  ? b.items.get(d.id)?.name
                  : q.m === "therapy" && !d.clinic
                    ? "Терапия за счёт пациента"
                    : q.m === "rest" &&
                        ["para", "aid", "rest", "cancel"].includes(d.mode)
                      ? {
                          para: "Парамедик",
                          aid: "Первая помощь",
                          rest: "Отдых",
                          cancel: "Прервать отдых",
                        }[d.mode]
                      : q.m === "dose"
                        ? item?.name
                        : null;
    ok(name, "Неподдерживаемый запрос");
    if (state(a).hold && q.m === "fight")
      ok(state(a).hold.peer === b.uuid, "Захват изменился");
    const details = [
      d.arg ? "Урон " + d.arg : "",
      d.value ? "Значение " + d.value : "",
      d.sp ? "СЛ / броня " + d.sp : "",
      d.full ? "Лечение" : "",
      d.cyber ? "Кибертехника" : "",
      q.m === "therapy" ? (d.id === "short" ? 100 : 500) + " €$" : "",
    ]
      .filter(Boolean)
      .join(" • ");
    ok(
      await ask(
        user.name + " • " + name,
        a.name + " → " + b.name + " • " + details + " Применить?",
      ),
      "Ведущий отклонил действие",
    );
    const message = await lock(() => {
      ok(a.testUserPermission(user, "OWNER"), "Доступ изменился");
      return local(a, b, q.m, d);
    });
    ui.notifications.info(String(message));
    return { message };
  } catch (e) {
    return { error: e.message };
  }
}
export async function send(a, target, m, d = {}) {
  ok(a?.isOwner, "Нет прав на персонажа");
  let b = target ?? a;
  if (
    m === "fight" &&
    state(a).hold &&
    !["wake", "clear", "skip", "stand"].includes(d.mode)
  )
    b = (await paired(a)) ?? a;
  if (m === "gear" && !targeted.includes(cards[card(a.items.get(d.id))]?.mode))
    b = a;
  if (m === "fight" && ["wake", "clear", "skip", "stand"].includes(d.mode))
    b = a;
  if (
    b.isOwner &&
    (game.user.isGM ||
      (m !== "cover" && !(m === "duel" && card(a.items.get(d.id)) === 31))) &&
    !(m === "fight" && d.mode === "rescue" && !game.user.isGM)
  )
    return local(a, b, m, d);
  const gm = game.users.activeGM;
  ok(gm, "Для чужого персонажа нужен ГМ в сети");
  const response = await gm.query(
    query,
    { a: a.uuid, b: b.uuid, m, d },
    { timeout: 55000 },
  );
  ok(!response?.error, response?.error);
  return response?.message;
}
const style =
  css.replaceAll("#cpr-kr45", "#cpr-six") +
  `
#cpr-six .kr{grid-template-columns:220px minmax(0,1fr)}
#cpr-six .sixcheck{display:flex;align-items:center;gap:8px}
#cpr-six .sixcheck input{min-height:18px;width:18px;height:18px}
#cpr-six .kr input:not([type=checkbox]),#cpr-six .kr .page select{width:100%}
#cpr-six .kr .line button{align-self:flex-end}
#cpr-six .result:empty{display:none}
#cpr-six .sixlist .row .note{flex:1}
#cpr-six .kr nav button{min-height:48px}
#cpr-six .kr aside footer{margin-top:auto;color:var(--muted);padding:10px;font-size:12px}
#cpr-six .kr .top select{width:30%}
#cpr-six .kr[aria-busy=true]{pointer-events:none;opacity:.72}
@container(max-width:750px){#cpr-six .kr nav button span{display:none}#cpr-six .kr nav button{padding:5px}}
`;
const options = (list, idValue) =>
  list
    .map(
      (t) =>
        `<option value="${esc(t.uuid)}" ${t.uuid === idValue ? "selected" : ""}>${esc(t.name)}</option>`,
    )
    .join("");
export class Actions extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id,
    classes: ["cpr"],
    position: { width: 975, height: 680 },
    window: {
      title: "Действия персонажа",
      icon: "fa-solid fa-bolt",
      resizable: true,
    },
  };
  tab = 0;
  sel = {};
  send = send;
  role(k) {
    return role(this.actorDoc, k);
  }
  async _renderHTML() {
    return this.options.window.title;
  }
  _replaceHTML(_, content) {
    content.innerHTML = `<style>${style}</style><div class="kr"><aside><div class="sign">ДЕЙСТВИЯ<b>НАЙТ-СИТИ &nbsp; / &nbsp; RED</b></div><nav>${pages.map((t, j) => `<button type="button" data-tab-index="${j}"><span>0${j + 1}</span>${t}</button>`).join("")}</nav><footer>Shift + J &nbsp; • &nbsp; открыть панель<br>Сроки идут по часам мира.</footer></aside><main><div class="top"></div><div class="result" role="status"></div><div class="page"></div></main></div>`;
    this.root = content.querySelector(".kr");
  }
  _onRender() {
    this.root.addEventListener("input", (e) => {
      if (e.target.name === "find")
        this.root.querySelectorAll(".sixlist .row").forEach((el) => {
          el.hidden = !el.textContent
            .toLowerCase()
            .includes(e.target.value.trim().toLowerCase());
        });
    });
    this.root.addEventListener("change", (e) => {
      const t = e.target;
      if (t.name === "source" || t.name === "target") {
        this[t.name] = t.value;
        if (t.name === "source") this.target = null;
        this.sel = {};
        this.draw("");
      } else if (t.hasAttribute("data-refresh")) {
        this.sel[t.name] = t.value;
        this.draw("");
      }
    });
    this.root.addEventListener("click", async (e) => {
      const button = e.target.closest("button");
      if (!button || this.busy) return;
      if (button.hasAttribute("data-tab-index")) {
        this.tab = Number(button.dataset.tabIndex);
        this.sel = {};
        this.draw("");
        return;
      }
      if (!button.hasAttribute("data-do")) return;
      const data = Object.fromEntries(
        Array.from(this.root.querySelectorAll(".page [name]")).map((t) => [
          t.name,
          t.type === "checkbox" ? t.checked : t.value,
        ]),
      );
      this.busy = true;
      this.root.setAttribute("aria-busy", "true");
      try {
        const result = await lock(() =>
          this.actions[Number(button.dataset.do)](data),
        );
        if (this.rendered)
          this.draw(
            typeof result === "string" ? result : result ? "Сохранено" : "",
            true,
          );
      } catch (error) {
        this.root.querySelector(".result").textContent = error.message;
      } finally {
        this.busy = false;
        this.root.removeAttribute("aria-busy");
      }
    });
    this.draw("");
  }
  draw(message = "", keep = false) {
    const list = [
      ...new Map(
        [
          ...game.actors,
          ...(globalThis.canvas?.tokens?.placeables ?? []).map((t) => t.actor),
          this.seed,
        ]
          .filter(valid)
          .map((t) => [t.uuid, t]),
      ).values(),
    ].filter((t) => t.isOwner || t.visible || (t.token && !t.token.hidden));
    const owners = list.filter((t) => t.isOwner),
      find = (arr, k) => arr.find((t) => t.uuid === k);
    const a =
      find(owners, this.source) ??
      find(owners, game.user.character?.uuid) ??
      owners.find((t) => t.type === "character") ??
      owners[0];
    this.actorDoc = a;
    const page = this.root.querySelector(".page"),
      scroll = page.scrollTop;
    if (!a) {
      page.textContent = "Выберите доступного персонажа.";
      return;
    }
    const b =
      find(list, this.target) ??
      find(list, game.user.targets.first()?.actor?.uuid) ??
      a;
    this.source = a.uuid;
    this.target = b.uuid;
    this.root.querySelector(".top").innerHTML =
      `<b>Персонаж</b><select aria-label="Персонаж" name="source">${options(owners, a.uuid)}</select><b>Цель</b><select name="target" aria-label="Цель">${options(list, b.uuid)}</select><button type="button" data-do="0" aria-label="Обновить"><i class="fa-solid fa-rotate"></i></button>`;
    this.root
      .querySelectorAll("[data-tab-index]")
      .forEach((el, j) =>
        el.setAttribute("aria-current", String(this.tab === j)),
      );
    this.root.querySelector(".result").textContent = message;
    this.actions = [() => ""];
    page.innerHTML = renderPage(this, a, b);
    page.scrollTop = keep ? scroll : 0;
  }
}
export function openSix(actor, tab, item) {
  const app = foundry.applications.instances.get(id) ?? new Actions();
  if (app.busy) {
    app.bringToFront();
    return app;
  }
  if (actor) {
    app.source = actor.uuid;
    app.target = null;
    app.seed = actor;
    app.sel = item && item.actor === actor ? { gear: item.id } : {};
  }
  if (tab !== undefined) app.tab = tab;
  if (app.rendered) {
    app.draw();
    app.bringToFront();
  } else void app.render({ force: true });
  return app;
}
const run = (work) =>
  void lock(work).catch((e) => ui.notifications.warn(e.message));
const all = () =>
  [
    ...new Set([
      ...game.actors,
      ...(globalThis.canvas?.tokens?.placeables ?? []).map((t) => t.actor),
    ]),
  ].filter(handles);
function tick() {
  if (!game.ready) return;
  for (const a of all())
    if (
      a.flags?.[sys]?.six ||
      a.items.some(
        (i) =>
          i.type === "armor" &&
          [53, 98, 135].includes(card(i)) &&
          (i.system.headLocation?.ablation || i.system.bodyLocation?.ablation),
      ) ||
      a.items.some((i) => i.flags?.[sys]?.sixGear?.pending) ||
      a.itemTypes.criticalInjury?.some(
        (i) => i.flags?.[sys]?.firstAidUntil || i.flags?.[sys]?.recoilEnd,
      )
    )
      run(async () => {
        await resolveCare(a);
        await tick93(a);
      });
}
export default function registerSix() {
  registerTime(handles);
  Hooks.once("init", () => {
    game.settings.registerMenu(sys, "sixMenu", {
      name: "Действия персонажа",
      label: "Открыть панель",
      hint: "Захват, лечение, развитие, препараты, роли и CORGO • Shift + J",
      icon: "fa-solid fa-bolt",
      type: Actions,
      restricted: false,
    });
    game.keybindings.register(sys, "sixOpen", {
      name: "Действия персонажа",
      editable: [{ key: "KeyJ", modifiers: ["Shift"] }],
      onDown: () => {
        openSix();
        return true;
      },
    });
    CONFIG.queries[query] = receive;
  });
  Hooks.on("renderApplicationV2", (app) => {
    const actor = app.document;
    if (!valid(actor) || actor.documentName !== "Actor" || !actor.isOwner)
      return;
    const header = app.element.querySelector(":scope > .window-header");
    if (!header) return;
    let dock = header.querySelector(".c93-open");
    if (actor.items.some((i) => card(i) !== undefined)) {
      if (!dock) {
        dock = document.createElement("button");
        dock.type = "button";
        dock.className = "header-control c93-open";
        dock.title = "CORGO • снаряжение и бой";
        dock.style.cssText =
          "width:auto;padding:0 6px;color:#ffe64c;font-weight:800;font-size:12px";
        dock.textContent = "CORGO";
        dock.onclick = () => openSix(actor, 5);
        header.querySelector(".window-title")?.after(dock);
      }
    } else dock?.remove();
    if (header.querySelector(".six-open")) return;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "header-control six-open";
    btn.title = "Действия персонажа • Shift + J";
    btn.setAttribute("aria-label", btn.title);
    btn.innerHTML = '<i class="fa-solid fa-bolt"></i> Действия';
    btn.style.cssText =
      "width:auto;padding:0 7px;color:#60ffee;font-weight:700;font-size:12px";
    btn.onclick = () => openSix(actor);
    header.querySelector(".window-title")?.after(btn);
  });
  // Only refresh the active inventory. Preserve an in-progress search when
  // a GM changes equipment or the player adds a compendium item.
  let pending = false;
  function refreshGear(item) {
    const app = foundry.applications.instances.get(id);
    if (!app?.rendered || app.tab !== 5 || app.busy || pending) return;
    if (
      item &&
      (item.parent?.uuid !== app.source ||
        (card(item) === undefined && !["skill", "role"].includes(item.type)))
    )
      return;
    pending = true;
    queueMicrotask(() => {
      pending = false;
      if (!app.rendered || app.busy || app.tab !== 5) return;
      const search = app.root.querySelector('[name="find"]');
      const focused = search === document.activeElement;
      const value = search?.value;
      app.draw("", true);
      const next = app.root.querySelector('[name="find"]');
      if (!next) return;
      if (value) {
        next.value = value;
        next.dispatchEvent(new Event("input", { bubbles: true }));
      }
      if (focused) next.focus({ preventScroll: true });
    });
  }
  for (const name of ["createItem", "updateItem", "deleteItem"])
    Hooks.on(name, refreshGear);
  Hooks.on("updateSetting", (setting) => {
    if (
      [sys + ".corgoRules", sys + ".browserActiveCompendia"].includes(
        setting.key,
      )
    )
      refreshGear();
  });
  Hooks.once("ready", tick);
  Hooks.on("updateWorldTime", (_, delta) => {
    if (delta > 0) tick();
  });
  Hooks.on("preCreateItem", (i) => {
    if (
      i.parent?.documentName === "Actor" &&
      card(i) === 13 &&
      !i.flags?.[sys]?.sixGear?.sealed
    )
      i.updateSource({
        "system.magazine.value": 36,
        ["flags." + sys + ".sixGear.sealed"]: true,
      });
  });
  Hooks.on("createItem", (i) => {
    if (i.type === "criticalInjury" && handles(i.parent))
      run(() => trauma(i.parent, i));
  });
  Hooks.on("preUpdateActor", (a, c) => {
    const h = c.system?.derivedStats?.humanity;
    if (
      valid(a) &&
      state(a).rest &&
      c.system?.derivedStats?.hp?.value < a.system.derivedStats.hp.value
    ) {
      foundry.utils.setProperty(c, "flags." + sys + ".six.rest", null);
      foundry.utils.setProperty(c, "flags." + sys + ".npcCare.stable", false);
    }
    if (h?.value !== undefined && gear(a, 136) && h?.value < hpSafe(a))
      h.value = hpSafe(a);
  });
  Hooks.on("updateCombat", (combat, data) => {
    if (!("turn" in data || "round" in data)) return;
    if (
      combat.previous?.round === combat.round &&
      combat.previous?.combatantId === combat.combatant?.id
    )
      return;
    const prev = combat.combatants.get(combat.previous?.combatantId)?.actor;
    if (handles(prev)) {
      if (state(prev).meters) run(() => walk(prev, 0, true));
      const ids = prev.itemTypes.criticalInjury
        .filter((i) => {
          const r = i.flags?.[sys]?.recoilEnd;
          return r?.battle === combat.id && r.round <= combat.previous.round;
        })
        .map((i) => i.id);
      if (ids.length) run(() => prev.deleteEmbeddedDocuments("Item", ids));
    }
    const next = combat.combatant?.actor;
    if (handles(next) && state(next).offBalance)
      run(() => put(next, { offBalance: null }));
    tick();
  });
  Hooks.on("preUpdateToken", (t, c, o) => {
    if (o.sixDrag || !("x" in c || "y" in c)) return;
    const x = state(t.actor);
    if ((x.hold && !x.hold.lead) || x.ko || x.skipMove || x.prone) {
      ui.notifications.warn("Перемещение ограничено • откройте «Действия»");
      return false;
    }
    o.sixFrom ??= {};
    o.sixFrom[t.id] = [t.x, t.y];
  });
  Hooks.on("updateToken", (t, c, o) => {
    const a = t.actor;
    if (!handles(a) || !o.sixFrom?.[t.id] || o.sixDrag) return;
    const dx = t.x - o.sixFrom[t.id][0],
      dy = t.y - o.sixFrom[t.id][1],
      g = t.parent.grid;
    const distance =
      o._movement?.[t.id]?.passed?.distance ??
      (Math.max(Math.abs(dx), Math.abs(dy)) * g.distance) / g.size;
    if (!distance) return;
    run(async () => {
      if (state(a).hold?.lead) {
        const peer = await paired(a),
          uuid = state(peer).hold?.token,
          u = uuid ? await fromUuid(uuid) : null;
        if (u?.parent === t.parent)
          await u.update({ x: u.x + dx, y: u.y + dy }, { sixDrag: true });
      }
      if (
        game.combat?.started &&
        (a.itemTypes.criticalInjury?.length ||
          state(a).hold ||
          [2, 3, 4].some((n) => gear(a, n)))
      )
        await walk(a, distance, false);
    });
  });
  const release = (a) => {
    if (!a || !state(a).hold || game.user !== game.users.activeGM) return;
    run(async () => {
      const peer = await paired(a);
      if (peer) await put(peer, { hold: null });
      if (game.actors.has(a.id) && !a.isToken) await put(a, { hold: null });
    });
  };
  Hooks.on("deleteToken", (t) => {
    if (state(t.actor).hold?.token === t.uuid) release(t.actor);
  });
  Hooks.on("deleteActor", release);
  Hooks.on("updateScene", (scene, changes) => {
    if (changes.active === false && game.users.activeGM === game.user)
      for (const t of scene.tokens)
        if (state(t.actor).hold?.token === t.uuid && state(t.actor).hold?.lead)
          release(t.actor);
  });
  Hooks.on("deleteCombat", (combat) => {
    for (const t of combat.combatants) {
      const a = t.actor;
      if (handles(a) && state(a).hold?.lead) release(a);
    }
  });
}
function hpSafe(a) {
  return a.system.derivedStats.humanity.value;
}
