import { esc as e } from "../core/util.js";
import { getView, appId, saveBoard, writePersonal } from "./store.js";
import {
  canSpeakAs,
  eligible,
  addNode,
  removeNode,
  emptyBoard,
  arrange,
} from "./model.js";
import { t } from "./labels.js";
import {
  players,
  options,
  editLink,
  confirmAction,
  pickActors,
  backup,
  restore,
} from "./forms.js";
import {
  mapDialog,
  deleteMap,
  pictureDialog,
  dropPictures,
  mapSelector,
} from "./boards.js";
import { RelationMap, openPicture } from "./map.js";
import { neighborhood } from "./map-layout.js";
import { details, btn, icon } from "./graph.js";

const fail = (err) => {
  console.error("CPR | Relations", err);
  ui.notifications.error(e(err.message));
};
class Board extends foundry.applications.api.ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: appId,
    classes: ["rb-window"],
    window: {
      title: "CPR.relations.title",
      icon: "fa-solid fa-diagram-project",
      resizable: true,
    },
    position: { width: 1100, height: 690 },
  };
  data = emptyBoard();
  selected = [];
  preview = "";
  mapId = "";
  layout = {};
  active = "";
  focus = "";
  revision = 0;
  get editing() {
    return game.user.isGM && !this.preview;
  }
  async _renderHTML() {
    return this.options.window.title;
  }
  _replaceHTML(_title, content) {
    content.innerHTML = `<div class="rb-root">
  <header class="rb-tools rb-bars"><div class="rb-maps-bar"></div><div class="rb-view"></div></header>
  <div class="rb-work"><div class="rb-surface">
    <div class="rb-tools rb-actions"></div>
    <div class="rb-field"><div class="rb-stage"></div><div class="rb-blank"></div></div>
  </div><aside class="rb-side"></aside></div>
  <footer class="rb-foot"></footer></div>`;
    this.root = content.querySelector(".rb-root");
    this.stage = content.querySelector(".rb-stage");
  }
  _onRender() {
    this.map?.destroy();
    this.map = new RelationMap(this.stage, this.layout, {
      canLink: (id) =>
        this.editing || canSpeakAs(game.actors.get(id), game.user),
      connect: (a, b) => this.connect(a, b).catch(fail),
      select: (ids, active) => {
        this.selected = ids;
        this.active = active;
        this.side();
      },
      move: (positions) => {
        if (!this.editing) {
          for (const [id, p] of positions) this.layout.positions.set(id, p);
          return;
        }
        saveBoard(this.data.mapId, (board) => {
          for (const n of board.nodes)
            if (positions.has(n.id)) Object.assign(n, positions.get(n.id));
        }).catch((err) => {
          this.refresh(true);
          fail(err);
        });
      },
    });
    this.root.onclick = (ev) => this.click(ev).catch(fail);
    this.root.onchange = (ev) => {
      if (ev.target.matches(".rb-maps")) return this.switchMap(ev.target.value);
      if (ev.target.name !== "preview") return;
      this.preview = ev.target.value;
      this.focus = "";
      this.active = "";
      this.layout = this.map.state = {};
      this.selected = [];
      this.signature = null;
      this.refresh(true);
    };
    this.stage.ondragover = (ev) => {
      if (this.editing) ev.preventDefault();
    };
    this.stage.ondrop = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      this.drop(ev).catch(fail);
    };
    this.refresh(true);
    clearInterval(this.interval);
    if (!game.user.isGM)
      this.interval = setInterval(() => {
        if (!this.pending) this.refresh();
      }, 5000);
  }
  _onClose() {
    this.map?.destroy();
    clearInterval(this.interval);
    this.revision++;
  }
  switchMap(mapId) {
    this.mapId = mapId;
    this.selected = [];
    this.active = this.focus = "";
    this.layout = this.map.state = {};
    return this.refresh(true);
  }
  async refresh(fit = false) {
    const revision = ++this.revision;
    this.pending = true;
    let data;
    try {
      data = await getView(this.preview, this.mapId);
    } catch (err) {
      if (game.user.isGM) fail(err);
    }
    if (revision !== this.revision) return;
    this.pending = false;
    const signature = JSON.stringify([
      data ?? null,
      game.user.isGM ? players().map((u) => [u.id, u.name]) : null,
      game.users.activeGM?.id,
    ]);
    if (!fit && this.signature === signature) return;
    this.signature = signature;
    this.offline = !data;

    if (data) {
      if (this.data.mapId && this.data.mapId !== data.mapId) {
        this.layout = this.map.state = {};
        if (!fit) {
          this.active = this.focus = "";
          this.selected = [];
        }
      }
      this.mapId = data.mapId;
    }
    this.data = data || emptyBoard();
    this.draw();
    if (fit) this.map.fit();
  }
  draw() {
    if (!this.data.nodes.some((n) => n.id === this.focus)) this.focus = "";
    const subset = this.focus && neighborhood(this.data.links, [this.focus]);
    this.shown = subset
      ? {
          nodes: this.data.nodes.filter((n) => subset.nodes.has(n.id)),
          links: this.data.links.filter((l) => subset.edges.has(l.id)),
        }
      : this.data;
    const { nodes, links } = this.shown;
    if (!this.selected.every((id) => nodes.some((n) => n.id === id)))
      this.selected = [];
    const choices = [
      ["", t("master")],
      ...players().map((p) => [p.id, p.name]),
    ];
    const maps = this.data.maps ?? [];
    const bar = this.root.querySelector(".rb-maps-bar");
    bar.hidden = !maps.length;
    bar.innerHTML = `<i class="fa-solid fa-layer-group" title="${t("map")}"></i>${mapSelector(maps, this.data.mapId)}
      ${this.editing ? icon("mapSettings", "pen", "mapSettings") + icon("deleteMap", "trash", "deleteMap", maps.length < 2 ? "disabled" : "") + btn("createMap", "plus", "createMap") : ""}`;
    const actions = this.root.querySelector(".rb-actions");
    actions.innerHTML =
      (this.editing && this.data.mapId
        ? btn("add", "user-plus", "add", "", "rb-primary") +
          btn("addImage", "image", "addImage") +
          btn(
            "new",
            "link",
            "new",
            this.data.nodes.length < 2 ? "disabled" : "",
          ) +
          (this.focus ? "" : icon("arrange", "table-cells", "layout"))
        : "") +
      (this.focus ? btn("unfocus", "expand", "board") : "") +
      (!game.user.isGM
        ? btn(
            "personal",
            "lock",
            "personal",
            !this.data.mapId ? "disabled" : "",
            "rb-primary",
          )
        : "") +
      icon("refresh", "rotate", "retry");
    this.root.querySelector(".rb-view").innerHTML = game.user.isGM
      ? `<label><i class="fa-solid fa-eye"></i>${t("who")}<select name="preview">${options(choices, this.preview)}</select></label>`
      : `<strong><i class="fa-solid fa-user"></i> ${e(game.user.name)}</strong>`;
    const blank = this.root.querySelector(".rb-blank");
    blank.hidden = !!nodes.length;
    blank.innerHTML = `<svg class="rb-empty-graph" viewBox="0 0 168 86" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
      <path d="M25 25L83 55L145 18M84 55L132 75M84 55L27 68"/>
      <path stroke-dasharray="4 5" d="M24 25L145 18L132 75M25 25L27 68"/>
      <circle cx="25" cy="25" r="11"/><circle cx="145" cy="18" r="8"/><circle cx="27" cy="68" r="6"/>
      <rect x="125" y="68" width="14" height="14"/><circle cx="84" cy="55" r="21"/>
      <path d="M75 55H93M84 46V64" stroke-width="3"/>
      </svg><strong>${t(this.offline ? "offline" : this.editing ? "empty" : !this.data.mapId ? "noMaps" : "nothing")}</strong>${this.editing ? `<span>${t("drop")}</span><div class="rb-row">${btn("add", "user-plus", "add", "", "rb-primary")}${btn("addImage", "image", "addImage")}</div>` : ""}`;
    if (!links.some((l) => l.id === this.active)) this.active = "";
    this.map.update(this.shown, this.selected, this.active, this.focus);
    this.side();
    this.root.querySelector(".rb-foot").innerHTML =
      `<span class="rb-stats"><i class="fa-solid fa-cubes"></i> ${t("nodes")} <b>${nodes.length}</b><i class="fa-solid fa-share-nodes"></i> ${t("connections")} <b>${links.length}</b></span>${this.editing ? `<span>${t(game.users.activeGM?.isSelf ? "local" : "other")}</span>${icon("backup", "download", "backup")}${icon("restore", "upload", "restore")}` : `<span>${t("drag")}</span>`}`;
  }
  side() {
    const side = this.root.querySelector(".rb-side");
    side.innerHTML = details(
      this.shown,
      this.selected,
      this.editing,
      this.active,
      this.focus,
    );
    side.scrollTop = 0;
  }
  async connect(a, b, old) {
    if (!this.editing && (game.user.isGM || this.offline)) return;
    const mapId = this.data.mapId;
    if (!mapId) return;
    const item = await editLink(this.data, a, b, old);
    if (mapId !== this.data.mapId) return;
    if (item?.id) {
      if (![item.from, item.to].includes(this.focus)) this.focus = "";
      this.active = item.id;
      this.selected = [item.from, item.to];
      await this.refresh();
      this.draw();
    }
  }
  async pictures(mapId, ids) {
    if (!ids.length || this.data.mapId !== mapId) return;
    this.focus = this.active = "";
    this.selected = ids;
    await this.refresh(true);
  }
  async drop(ev) {
    const { mapId } = this.data;
    if (!this.editing || !mapId) return;
    const point = this.map.toWorld(ev);
    const pos = { x: Math.round(point.x), y: Math.round(point.y) };
    const files = [...ev.dataTransfer.files].filter((file) =>
      file.type.startsWith("image/"),
    );
    if (files.length)
      return this.pictures(mapId, await dropPictures(mapId, files, pos));
    const d =
      foundry.applications.ux.TextEditor.implementation.getDragEventData(ev);
    const actor =
      d?.type === "Actor" && game.actors.find((a) => a.uuid === d.uuid);
    if (!eligible(actor)) {
      const doc = d?.uuid ? await fromUuid(d.uuid).catch(() => null) : null;
      const src =
        d?.texture?.src ??
        doc?.img ??
        doc?.thumb ??
        doc?.background?.src ??
        doc?.src ??
        ev.dataTransfer
          .getData("text/uri-list")
          .split(/\r?\n/)
          .find((url) => /^https?:\/\//i.test(url));
      if (!src) return ui.notifications.warn(t("badActor"));
      const pic = await pictureDialog(
        mapId,
        null,
        { src, name: doc?.name },
        pos,
      );
      if (pic) await this.pictures(mapId, [pic]);
      return;
    }
    if (this.data.nodes.some((n) => n.id === actor.id))
      return ui.notifications.info(t("missing"));
    this.focus = "";
    this.active = "";
    this.selected = [actor.id];
    await saveBoard(mapId, (board) => addNode(board, actor.id, pos));
  }
  async click(ev) {
    const b = ev.target.closest("button");
    if (!b) return;
    const { rb: act, node, pair, id } = b.dataset;
    const { mapId, maps } = this.data;
    if (act === "showImage")
      return openPicture(this.data.nodes.find((n) => n.id === id));
    if (act === "focus" || act === "unfocus") {
      this.focus = act === "focus" ? this.selected[0] : "";
      this.active = "";
      this.selected = this.focus ? [this.focus] : [];
      this.draw();
      this.map.fit();
      return;
    }
    if (node || pair || act === "back") {
      this.selected = node ? [node] : pair ? pair.split(":") : [];
      this.active = pair ? id : "";
      this.map.select(this.selected, this.active);
      return;
    }
    if (act === "sheet")
      return game.actors.get(id)?.sheet.render({ force: true });
    if (act === "refresh") return this.refresh(true);
    const [a, c] = this.selected;
    const old = this.data.links.find((l) => l.id === id);
    if (!mapId || (!this.editing && (game.user.isGM || this.offline))) return;
    if (act === "personal" || act === "new" || act === "edit") {
      if (act === "edit" && !old) return;
      return this.connect(a, c, old);
    }
    if (act === "del" && old) {
      if (!this.editing && old.scope !== "personal") return;
      if (!(await confirmAction("del", t("confirm")))) return;
      if (this.editing)
        await saveBoard(mapId, (board) => {
          board.links = board.links.filter((l) => l.id !== id);
        });
      else {
        await writePersonal({ action: "delete", id, mapId });
        await this.refresh(true);
      }
      return;
    }
    if (!this.editing) return;
    const map = maps.find((m) => m.id === mapId);
    if (act === "createMap" || act === "mapSettings") {
      const next = await mapDialog(act === "createMap" ? null : map);
      if (next && next !== mapId) await this.switchMap(next);
      return;
    }
    if (act === "deleteMap") return deleteMap(map);
    const first = this.data.nodes.find((n) => n.id === a);
    if (act === "addImage" || act === "editImage") {
      if (act === "editImage" && !first?.picture) return;
      const pic = await pictureDialog(
        mapId,
        act === "editImage" ? first : null,
      );
      if (pic) await this.pictures(mapId, [pic]);
      return;
    }
    if (act === "listing" && a && !c && !first?.picture) {
      const listed = this.data.nodes.find((n) => n.id === a)?.listed === true;
      if (
        await confirmAction(
          listed ? "unlistContact" : "listContact",
          t(listed ? "unlistWarning" : "listWarning"),
        )
      )
        await saveBoard(mapId, (board) => {
          const node = board.nodes.find((n) => n.id === a);
          if (node) node.listed = !listed;
        });
      return;
    }
    if (act === "backup") return backup();
    if (act === "restore") return restore();
    if (act === "arrange") {
      this.layout.bends.clear();
      await saveBoard(mapId, (data) => {
        const grid = arrange(data.nodes.map((n) => n.id));
        data.nodes.forEach((n, i) => Object.assign(n, grid[i]));
      });
      return this.refresh(true);
    }
    if (act === "add") {
      const ids = await pickActors(this.data.nodes);
      if (ids.length) {
        this.focus = "";
        await saveBoard(mapId, (board) => {
          const valid = ids.filter((k) => eligible(game.actors.get(k)));
          if (!board.nodes.length) board.nodes = arrange(valid);
          else valid.forEach((k) => addNode(board, k));
        });
      }
    }
    if (
      act === "remove" &&
      (await confirmAction(
        "remove",
        t(first?.picture ? "confirmImage" : "confirmNode"),
      ))
    )
      await saveBoard(mapId, (board) => removeNode(board, a));
  }
}
export async function openBoard(actorId = "", mapId = "") {
  const app =
    foundry.applications.instances.get(appId) ??
    new Board({
      window: { title: t("title") },
      position: {
        width: Math.min(1100, window.innerWidth - 32),
        height: Math.min(710, window.innerHeight - 64),
      },
    });
  if (actorId) {
    app.mapId = mapId;
    app.selected = [actorId];
    app.focus = actorId;
    app.active = "";
  }
  await app.render({ force: true });
  app.bringToFront();
  return app;
}
