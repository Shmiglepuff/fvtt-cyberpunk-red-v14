import {
  canDrive,
  pickPilot,
  portrait,
  quickSkills,
  fraction,
} from "./pilot.js";
import { mapWeaponSlot } from "../../actor/sheet/blocks/character/character-gear-data.js";
import { weaponState } from "../../actor/sheet/blocks/character/character-play.js";
import { handleSheetRoll } from "../../actor/sheet/blocks/sheet-rolls.js";
import { rollCharacterInitiative } from "../../actor/sheet/blocks/character/character-hud.js";

const tr = (s) => game.i18n.localize("CPR.hotbar." + s);
const weaponIds = new WeakMap();
let chosen;
let scheduled = false;

function activePilot() {
  return pickPilot(
    canvas.tokens?.controlled ?? [],
    game.actors.contents,
    game.user.character,
    chosen,
  );
}

function element(parent, tag, cls, label) {
  const el = parent.ownerDocument.createElement(tag);
  if (cls) el.className = cls;
  if (label != null) el.textContent = label;
  parent.append(el);
  return el;
}
function hint(el, label) {
  el.setAttribute("aria-label", label);
  el.dataset.tooltipText = label;
}
function key(parent, cls, icon, title, callback, label) {
  const b = element(parent, "button", cls);
  b.type = "button";
  hint(b, title);
  if (icon) element(b, "i", "nc-" + icon).setAttribute("aria-hidden", "true");
  if (label) element(b, "span", "", label);
  if (!callback) b.disabled = true;
  else b.addEventListener("click", callback);
  return b;
}

async function view(actor, tab) {
  const sheet = actor.sheet;
  await sheet.render({ force: true });
  if (sheet.minimized) await sheet.maximize();
  if (tab) sheet.element.querySelector(`.cp-nav [data-view="${tab}"]`)?.click();
}

function loadout(actor) {
  const weapons = (actor.itemTypes.weapon ?? [])
    .filter((w) => w.system.equipped === "equipped")
    .map(mapWeaponSlot);
  return weaponState(weapons, weaponIds.get(actor));
}

export async function editPortrait(actor, token = null) {
  if (!actor.isOwner) return;
  const existing = actor.getFlag(game.system.id, "hotbarPortrait");
  const root = document.createElement("div");
  root.className = "nc-art-edit";
  const preview = element(root, "div", "nc-preview");
  const fallback = portrait(actor, token, true);
  const art = element(preview, "span", "nc-tile");
  const tile = fallback.tile ?? 0;
  art.style.backgroundPosition = `${(tile % 5) * 25}% ${tile >= 5 ? 100 : 0}%`;
  const img = element(preview, "img");
  img.alt = "";
  key(
    root,
    "",
    "gallery",
    tr("choose"),
    () => {
      const Picker = foundry.applications.apps.FilePicker.implementation;
      const browser = new Picker({
        type: "image",
        current: path,
        callback: (src) => {
          path = src;
          sync();
        },
      });
      browser.render({ force: true });
    },
    tr("choose"),
  );
  element(root, "p", "", tr("note"));
  const input = element(root, "input");
  input.type = "text";
  input.value = existing?.src ?? "";
  input.placeholder = tr("path");
  input.setAttribute("aria-label", tr("path"));
  let path = input.value;
  const controls = element(root, "div", "nc-adjust");
  const range = (name, min, max, base) => {
    const label = element(controls, "label", "", tr(name));
    const control = element(label, "input");
    control.type = "range";
    control.min = String(min);
    control.max = String(max);
    control.value = String(existing?.[name] ?? base);
    return control;
  };
  const zoom = range("zoom", 100, 225, 100);
  const x = range("horizontal", 0, 100, 50);
  const y = range("vertical", 0, 100, 35);
  const position = () => ({
    zoom: +zoom.value,
    horizontal: +x.value,
    vertical: +y.value,
  });
  function sync() {
    input.value = path;
    const image = path || fallback.src;
    art.hidden = !!image;
    img.hidden = !image;
    if (image) img.src = image;
    else img.removeAttribute("src");
    for (const c of [zoom, x, y]) c.disabled = !path;
    applyCrop(img, position());
  }
  input.addEventListener("change", () => {
    path = input.value.trim();
    sync();
  });
  controls.addEventListener("input", () => applyCrop(img, position()));
  sync();
  const answer = await foundry.applications.api.DialogV2.wait({
    window: { title: tr("portrait") },
    classes: ["cpr", "nc-edit-dialog"],
    position: { width: 404 },
    content: "<div></div>",
    render: (_event, dialog) => {
      dialog.element.querySelector(".dialog-content").replaceChildren(root);
      dialog.setPosition({ height: "auto" });
    },
    buttons: [
      {
        action: "save",
        label: tr("save"),
        default: true,
        callback: () => ({ src: input.value.trim(), ...position() }),
      },
      { action: "reset", label: tr("reset"), callback: () => "reset" },
      { action: "cancel", label: tr("cancel"), callback: () => false },
    ],
    rejectClose: false,
  });
  if (!answer || !actor.isOwner) return;
  if (answer === "reset" || !answer.src) {
    if (existing) await actor.unsetFlag(game.system.id, "hotbarPortrait");
    return;
  }
  if (!img.complete || !img.naturalWidth || answer.src !== path) {
    ui.notifications.warn(tr("invalid"));
    return;
  }
  await actor.setFlag(game.system.id, "hotbarPortrait", answer);
}

function applyCrop(image, config) {
  if (!config) return;
  const at = (value, base) => Math.min(100, Math.max(0, Number(value ?? base)));
  const point =
    at(config.horizontal, 50) + "% " + at(config.vertical, 35) + "%";
  image.style.objectPosition = point;
  image.style.transformOrigin = point;
  image.style.transform =
    "scale(" +
    Math.min(2.25, Math.max(1, Number(config.zoom ?? 100) / 100)) +
    ")";
}

function showVitals(dock, { actor, token }, info) {
  const center = element(dock, "div", "nc-pilot");
  const face = key(
    center,
    "nc-face",
    null,
    actor.name + " · " + tr("sheet"),
    () => view(actor),
  );
  key(center, "nc-edit", "edit", tr("portrait"), () =>
    editPortrait(actor, token),
  );
  const picture = portrait(actor, token);
  const { src, tile } = picture;
  const hp = actor.system.derivedStats.hp;
  const hum = actor.system.derivedStats.humanity;
  face.style.setProperty("--hp", fraction(hp) * 151 + "deg");
  face.style.setProperty("--hum", fraction(hum) * 151 + "deg");
  const inner = element(face, "span", "nc-portrait");
  if (src) {
    const image = element(inner, "img");
    image.alt = "";
    image.src = src;
    applyCrop(image, picture);
  } else {
    const art = element(inner, "span", "nc-tile");
    art.style.backgroundPosition = `${(tile % 5) * 25}% ${tile >= 5 ? 100 : 0}%`;
  }
  const name = element(center, "div", "nc-name");
  element(name, "b", "", token?.name || actor.name);
  if (!token) {
    const select = element(name, "select");
    select.setAttribute("aria-label", tr("pilot"));
    for (const a of game.actors.contents.filter(canDrive)) {
      const opt = element(select, "option", "", a.name);
      opt.value = a.id;
      opt.selected = a.id === actor.id;
    }
    select.addEventListener("change", () => {
      chosen = select.value;
      refresh();
    });
    element(name, "i", "nc-down");
  }
  const ext = actor.system.externalData ?? {};
  for (const [which, stat, armor] of [
    ["life", hp, ext.currentArmorHead],
    ["mind", hum, ext.currentArmorBody],
  ]) {
    const side = element(center, "div", "nc-" + which);
    const v = element(side, "div", "nc-vital");
    element(v, "i", which === "life" ? "nc-heart" : "nc-brain");
    element(v, "b", "", String(stat?.value ?? 0));
    element(v, "small", "", "/" + (stat?.max ?? 0));
    hint(v, tr(which));
    const shield = key(
      side,
      "nc-armor",
      which === "life" ? "helmet" : "vest",
      tr(which === "life" ? "head" : "body"),
      () => view(actor, "outfit"),
      String(armor?.value ?? 0),
    );
    shield.setAttribute(
      "aria-label",
      shield.getAttribute("aria-label") + " " + (armor?.value ?? 0),
    );
  }
  if (info.empty) dock.classList.add("nc-unloaded");
}

function drawPanel(dock, ctx) {
  const { actor, token } = ctx;
  const info = loadout(actor);
  const { gun, next, empty, reload } = info;
  const current = gun && actor.items.get(gun.id);
  const swap = () => {
    weaponIds.set(actor, next.id);
    refresh();
  };
  const left = element(dock, "div", "nc-wing nc-left");
  const sheet = { actor, token };
  function check(b, kind, item) {
    b.dataset.rollType = kind;
    b.dataset.itemId = item.id;
    if (kind === "damage") b.dataset.damage = gun.damage;
  }
  const roll = (e) => {
    const active = activePilot();
    if (active?.actor !== actor || active?.token !== token || !actor.isOwner)
      return;
    return handleSheetRoll(sheet, e);
  };
  const attack = key(
    left,
    "nc-attack",
    "attack",
    empty ? tr("empty") : tr("attack"),
    gun && !empty ? roll : null,
    tr("attack"),
  );
  const damage = key(
    left,
    "nc-damage",
    "damage",
    tr("damage"),
    gun ? roll : null,
    gun ? gun.damage : tr("damage"),
  );
  if (gun) {
    check(attack, "attack", gun);
    check(damage, "damage", gun);
  }
  const refill = reload
    ? async (event) => {
        if (!actor.isOwner || !current || activePilot()?.actor !== actor)
          return;
        const b = event.currentTarget;
        b.disabled = true;
        try {
          await current.reload();
        } finally {
          refresh();
        }
      }
    : null;
  if (gun?.isRanged) {
    key(left, "nc-reload", "reload", tr("reload"), refill, tr("reload"));
  } else
    key(
      left,
      "",
      "fight",
      tr("fight"),
      () => view(actor, "fight"),
      tr("fight"),
    );
  key(
    left,
    "",
    "swap",
    next ? tr("swap") + " · " + next.name : tr("weapons"),
    next ? swap : () => view(actor, "outfit"),
    next ? tr("swap") : tr("weapons"),
  );
  const weapon = (item, cls) => {
    const title = item?.name ?? tr(cls === "active" ? "weapons" : "chrome");
    const button = key(
      dock,
      "nc-holster " + cls,
      null,
      title,
      item
        ? () => {
            if (cls === "reserve") swap();
            else actor.items.get(item.id)?.sheet.render({ force: true });
          }
        : () => view(actor, cls === "active" ? "outfit" : "chrome"),
    );
    if (item && item.img && !item.img.endsWith("/item-bag.svg")) {
      const img = element(button, "img");
      img.alt = "";
      img.src = item.img;
    } else
      element(
        button,
        "i",
        item ? "nc-blade" : cls === "active" ? "nc-gear" : "nc-chrome",
      );
    if (item) {
      const rating = element(
        button,
        "b",
        "",
        item.isRanged ? item.ammoDisplay : item.damage,
      );
      if (item.isRanged && item.ammoMax > 0)
        rating.style.setProperty(
          "--rounds",
          100 * fraction({ value: item.ammoValue, max: item.ammoMax }) + "%",
        );
      hint(
        button,
        (cls === "reserve" ? tr("swap") + " · " : "") +
          title +
          " · " +
          item.damage,
      );
    } else element(button, "b", "", title);
  };
  weapon(gun, "active");
  showVitals(dock, ctx, info);
  weapon(next, "reserve");
  const right = element(dock, "div", "nc-wing nc-right");
  const skills = quickSkills(actor);
  for (const kind of ["evade", "perception"]) {
    const skill = skills[kind];
    const b = key(
      right,
      "",
      kind,
      skill ? tr(kind) : tr("noSkill"),
      skill ? roll : () => view(actor, "skills"),
      tr(kind),
    );
    if (skill) check(b, "skill", skill);
    else b.classList.add("nc-missing");
  }
  key(
    right,
    "nc-init",
    "init",
    tr("initiative"),
    (e) => {
      if (activePilot()?.actor === actor && actor.isOwner)
        return rollCharacterInitiative(sheet, e);
    },
    tr("initiative"),
  );
  key(right, "", "gear", tr("gear"), () => view(actor, "outfit"), tr("gear"));
}

function paint() {
  const root = ui.hotbar?.element;
  if (!root?.isConnected || !game.ready) return;
  const ctx = activePilot();
  const old = root.querySelector(":scope > .cpr-deck");
  if (!ctx) {
    old?.remove();
    root.classList.remove("nc-folded");
    return;
  }
  const deck = root.ownerDocument.createElement("section");
  deck.className = "cpr-deck";
  deck.setAttribute("aria-label", ctx.actor.name);
  deck.dataset.tooltipDirection = "UP";
  const tools = element(deck, "div", "nc-edge");
  key(tools, "", "skills", tr("skills"), () => view(ctx.actor, "skills"));
  key(tools, "", "chrome", tr("chrome"), () => view(ctx.actor, "chrome"));
  drawPanel(deck, ctx);
  const end = element(deck, "div", "nc-edge");
  key(end, "", "effects", tr("effects"), () => view(ctx.actor, "effects"));
  key(end, "nc-expand", "macro", tr("directory"), () => {
    if (!root.ownerDocument.querySelector('#sidebar-tabs [data-tab="macros"]'))
      return;
    ui.sidebar.changeTab("macros", "primary");
    if (!ui.sidebar.expanded) ui.sidebar.expand();
  });
  if (old) old.replaceWith(deck);
  else root.prepend(deck);
  root.classList.add("nc-folded");
}
function refresh() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    paint();
  });
}

export default function registerDeck() {
  for (const hook of [
    "ready",
    "renderHotbar",
    "canvasReady",
    "controlToken",
    "createActor",
    "deleteActor",
  ])
    Hooks.on(hook, refresh);
  Hooks.on("updateUser", (user) => {
    if (user.isSelf) refresh();
  });
  Hooks.on("updateToken", (token) => {
    if (token.object?.controlled) refresh();
  });
  Hooks.on("updateActor", (actor, change) => {
    if (
      actor === activePilot()?.actor ||
      "ownership" in change ||
      "name" in change
    )
      refresh();
  });
  for (const kind of ["Item", "ActiveEffect"]) {
    for (const op of ["create", "update", "delete"]) {
      Hooks.on(op + kind, (doc) => {
        const owner = doc.parent?.actor ?? doc.parent;
        if (owner === activePilot()?.actor) refresh();
      });
    }
  }
}
