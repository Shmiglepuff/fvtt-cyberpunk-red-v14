import { getPlan, sceneData } from "./scene.mjs";
import { makeView } from "./vision.mjs";
import { CELL } from "./plan.mjs";

function choices(scene) {
  const players = game.users.filter((u) => !u.isGM);
  const placed = new Set(),
    entries = new Map();
  function add(actor, token) {
    const assigned = players.filter((u) => u.character?.id === actor.id);
    const owners = [
      ...new Set([
        ...assigned,
        ...players.filter((u) => actor.testUserPermission(u, "OWNER")),
      ]),
    ];
    if (!owners.length && actor.type !== "character") return;
    if (token) placed.add(actor.id);
    for (const user of owners.length ? owners : [null]) {
      const key =
        (token ? "t" + token.id : "a" + actor.id) + ":" + (user?.id ?? "");
      const name = token?.name || actor.name;
      const label = [
        name,
        user && user.name !== name ? user.name : "",
        token ? scene.levels.get(token.level)?.name : "",
        token &&
        scene.tokens.some(
          (t) =>
            t !== token &&
            !t.hidden &&
            t.name === token.name &&
            t.level === token.level,
        )
          ? "клетка " +
            (Math.floor(token.x / CELL) + 1) +
            ", " +
            (Math.floor(token.y / CELL) + 1)
          : "",
      ]
        .filter(Boolean)
        .join(" · ");
      entries.set(key, { user, actor, token, label });
    }
  }
  if (scene)
    for (const token of scene.tokens)
      if (token.actor && !token.hidden) add(token.actor, token);
  for (const a of game.actors) if (!placed.has(a.id)) add(a);
  return entries;
}

export class Observer {
  constructor(editor) {
    this.ui = editor;
    this.list = editor.q("[data-pov]");
    this.note = editor.q("[data-pov-note]");
    this.hint = editor.q("[data-pov-hint]");
    this.home = editor.q('[data-b="povhome"]');
    this.reload = editor.q('[data-b="povrefresh"]');
    this.scene =
      editor.source &&
      game.scenes.has(editor.source.id) &&
      JSON.stringify(getPlan(editor.source)) === editor.snapshot()
        ? editor.source
        : null;
    this.generation = 0;
    this.key = "";
    this.populate();
    this.controls();
    this.hooks = [];
    const watch = (name, cb) => this.hooks.push([name, Hooks.on(name, cb)]);
    const update = (doc) => {
      if (doc?.parent?.documentName === "Scene" && doc.parent !== this.scene)
        return;
      if (doc?.documentName === "Scene" && doc !== this.scene) return;
      if (doc?.documentName === "FogExploration" && (!this.key || !this.scene))
        return;
      if (doc?.documentName === "FogExploration") this.cache = {};
      clearTimeout(this.timer);
      this.timer = setTimeout(() => {
        this.populate();
        if (this.key) this.refresh();
      }, 140);
    };
    for (const target of [
      "Token",
      "Wall",
      "AmbientLight",
      "Tile",
      "FogExploration",
      "ActiveEffect",
      "Actor",
      "User",
      "Level",
    ]) {
      if (!this.scene && !["Actor", "User"].includes(target)) continue;
      for (const op of ["create", "update", "delete"])
        watch(op + target, update);
    }
    if (this.scene) {
      for (const ev of [
        "canvasReady",
        "canvasTearDown",
        "updateScene",
        "deleteScene",
        "stopToken",
      ])
        watch(ev, update);
    }
  }
  populate() {
    this.items = choices(this.scene);
    this.list.replaceChildren(new Option("Вся карта", ""));
    for (const placed of [true, false]) {
      const group = document.createElement("optgroup");
      group.label = placed ? "На сцене" : "Пробный обзор";
      for (const [key, { label, token }] of this.items)
        if (!!token === placed) group.append(new Option(label, key));
      if (group.children.length) this.list.append(group);
    }
    if (this.key && !this.items.has(this.key))
      this.list.add(new Option("Персонаж недоступен", this.key));
    this.list.value = this.key;
  }
  controls() {
    const placed = !!this.items.get(this.key)?.token;
    this.reload.disabled = !this.key;
    this.ui.q("[data-pov-legend]").hidden = !this.key;
    this.list.title = this.key
      ? this.list.selectedOptions[0]?.textContent
      : "Выберите персонажа";
    this.home.hidden = !this.point;
    this.home.querySelector("span").textContent = placed
      ? "К токену"
      : "К началу";
    this.ui.root.classList.toggle("vb-walking", !!this.point);
    this.hint.textContent = !this.key
      ? "Перетащите карту мышью · Esc для выхода"
      : placed
        ? "Тяните персонажа · Shift + щелчок для переноса"
        : "Тяните персонажа или щёлкните по карте";
    for (const el of this.ui.root.querySelectorAll("[data-levels] button"))
      el.disabled = placed && el.dataset.b !== "level-" + this.ui.index;
    if (!this.key) {
      this.note.textContent = "Вся карта без тумана войны";
      this.note.title = "";
    }
  }
  select(key) {
    this.clearWalk();
    this.key = key;
    this.cache = {};
    this.list.value = key;
    this.ui.board.drag = null;
    return this.refresh(true);
  }
  grab(p) {
    if (!this.frame || !this.key) return null;
    const { hero } = this.frame;
    const x = p.x - hero.x,
      y = p.y - hero.y;
    const r = Math.max(
      (CELL * Math.max(hero.width, hero.height)) / 2,
      10 / this.ui.board.scale,
    );
    if (
      Math.hypot(x - (hero.width * CELL) / 2, y - (hero.height * CELL) / 2) > r
    )
      return null;
    return { x, y };
  }
  drag(p, offset) {
    if (!this.frame || !game.user.isGM) return;
    const start = this.point ?? this.frame.hero;
    this.walk(
      this.frame.clamp(start, { x: p.x - offset.x, y: p.y - offset.y }),
    );
  }
  move({ x, y }, force = false) {
    if (
      !this.frame ||
      !game.user.isGM ||
      (!force && this.items.get(this.key)?.token)
    )
      return;
    const { w, h, hero } = this.frame;
    if (x <= 0 || x >= w || y <= 0 || y >= h) return;
    this.walk(
      this.frame.clamp(null, {
        x: (Math.floor(x / CELL) + 0.5 - hero.width / 2) * CELL,
        y: (Math.floor(y / CELL) + 0.5 - hero.height / 2) * CELL,
      }),
    );
  }
  walk(to) {
    const from = this.point ?? this.frame.hero;
    if (to.x === from.x && to.y === from.y) return;
    if (!this.point) {
      this.trail = {};
      this.frame.recast(null, this.trail);
      this.point = to;
      this.controls();
      this.describe();
    } else this.point = to;
    if (this.raf != null) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = null;
      if (!this.point || !this.frame || !game.user.isGM) return;
      try {
        this.frame.recast(this.point, this.trail);
        this.ui.board.paint();
      } catch (error) {
        console.error("VOLT | Пробное перемещение", error);
        this.clearWalk();
        this.refresh();
      }
    });
  }
  describe() {
    this.note.textContent = this.point
      ? "Пробное перемещение · Только у мастера"
      : this.frame.note;
    this.note.title = this.point
      ? "Токен на сцене и туман игроков не изменяются. Кнопка возврата сбросит пробный путь. " +
        this.frame.note
      : this.frame.native
        ? "Обзор одного токена. Кнопка обновления перечитывает сохранённый туман игрока."
        : "Приближённый расчёт. Для точного поля зрения откройте в Foundry этаж со стоящим на нём персонажем.";
  }
  clearWalk() {
    if (this.raf != null) cancelAnimationFrame(this.raf);
    this.raf = null;
    this.point = null;
    this.trail = null;
    this.ui.board.el.classList.remove("vb-grab-token");
    if (this.ui.board.drag?.observer) this.ui.board.drag = null;
  }
  homePosition() {
    this.clearWalk();
    this.controls();
    if (!this.frame) return this.refresh();
    this.frame.recast(null);
    this.describe();
    this.ui.board.paint();
  }
  setFloor(index) {
    if (this.items.get(this.key)?.token) return;
    this.clearWalk();
    this.ui.index = index;
    return this.refresh(true);
  }
  trial(actor) {
    const prototype = actor.prototypeToken,
      entry = this.ui.floor.items.find((o) => o.key === "entry");
    const { w, h } = this.ui.board;
    const origin = entry
      ? { x: entry.x, y: entry.y }
      : {
          x: Math.floor(w / (2 * CELL)) * CELL,
          y: Math.floor(h / (2 * CELL)) * CELL,
        };
    // Same size and default range as the party placement tool.
    return {
      ...origin,
      width: 1,
      height: 1,
      rotation: prototype.rotation,
      lockRotation: prototype.lockRotation,
      actor,
      texture: prototype.texture,
      light: prototype.light,
      sight: {
        ...(prototype.sight.toObject?.() ?? prototype.sight),
        enabled: true,
        range: 60,
      },
      detectionModes: prototype.detectionModes,
    };
  }
  reloadFog() {
    this.cache = {};
    this.populate();
    return this.refresh();
  }
  async refresh(reset = false) {
    const { ui, key } = this,
      b = ui.board,
      serial = ++this.generation;
    const entry = this.items.get(key);
    const scene = this.scene;
    const levelIndex = entry?.token
      ? scene.levels.sorted.findIndex((l) => l.id === entry.token.level)
      : ui.index;
    if (ui.plan.levels[levelIndex] && ui.index !== levelIndex) {
      ui.index = levelIndex;
      reset = true;
    }
    if (reset || !entry || !game.user.isGM) this.clearWalk();
    this.controls();
    ui.syncView();
    if (reset || !entry || !game.user.isGM) {
      this.frame = null;
      if (reset) b.reset();
      else b.paint();
    }
    if (!key) return;
    if (
      !game.user.isGM ||
      !entry ||
      !ui.plan.levels[levelIndex] ||
      (scene &&
        (!game.scenes.has(scene.id) ||
          scene.width !== b.w ||
          scene.height !== b.h ||
          scene.dimensions.sceneX ||
          scene.dimensions.sceneY))
    ) {
      this.frame = null;
      b.paint();
      this.note.textContent =
        "Обзор недоступен · проверьте персонажа и размеры сцены";
      return;
    }
    if (!this.frame) this.note.textContent = "Проверяю видимость…";
    try {
      const data = scene ?? (this.draft ??= sceneData(ui.plan));
      const level = scene
        ? scene.levels.sorted[levelIndex]
        : data.levels[levelIndex];
      const frame = await makeView(
        data,
        level,
        entry.token ?? this.trial(entry.actor),
        entry.user,
        !!entry.token,
        (this.cache ??= {}),
      );
      if (serial !== this.generation || !game.user.isGM) return;
      if (this.point && this.frame?.level !== frame.level) {
        this.clearWalk();
        this.controls();
      }
      this.frame = this.point ? frame.recast(this.point, this.trail) : frame;
      this.describe();
      b.paint();
    } catch (error) {
      if (serial !== this.generation) return;
      this.frame = null;
      this.note.textContent = "Не удалось построить обзор · нажмите «Обновить»";
      console.error("VOLT | Вид игрока", error);
      b.paint();
    }
  }
  close() {
    ++this.generation;
    this.clearWalk();
    clearTimeout(this.timer);
    for (const [name, id] of this.hooks) Hooks.off(name, id);
    this.hooks = [];
    this.key = "";
    this.controls();
    this.frame = null;
    this.cache = null;
    this.list.replaceChildren();
  }
}
