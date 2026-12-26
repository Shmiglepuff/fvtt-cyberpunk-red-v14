import { bindOperations } from "../../../../ops/panel.js";
import { bindCorgo } from "../../../../system/corgo/actions.js";
import { bindManualEditor } from "./character-manual.js";
import { bindSheetRelations } from "../../../../gm-console/relations/sheet.js";
import { bindBackpack } from "./character-backpack.js";
import {
  drawBattleSkills,
  drawWeapon,
  drawProfileEffects,
} from "./character-play.js";
import { injuryRegion } from "./character-extensions.js";
import { bindSkillMap } from "./character-skill-map.js";
import {
  WARDROBE_ALL_SLOTS,
  WARDROBE_SLOT_META,
  applyColorToWardrobeState,
  getActorUnlockedWardrobeIds,
  canActorEquipWardrobeItem,
  readActorWardrobeState,
  readSheetWardrobeState,
  buildHologramWardrobeData,
  buildWardrobeTintFilter,
  queryWardrobeCatalog,
  resolveEntryAssetPath,
} from "./character-wardrobe-data.js";
import { bindInjuries, bindRegistry } from "./character-medical.js";

// Keep presentation choices local to a single open character window.
const profiles = new WeakMap();
const tr = (key) => game.i18n.localize(key);
const label = (key) => tr("CPR.characterSheet." + key);
const locations = {
  head: [50, 6],
  eyes: [47, 11],
  audio: [57, 13],
  style: [36, 22],
  skin: [66, 25],
  torso: [50, 34],
  arms: [26, 40],
  frame: [50, 48],
  legs: [59, 69],
};
export function selectProfileView(state, view = "skills") {
  return {
    ...state,
    ...(view === "backpack" && state.view !== view
      ? { returnView: state.view ?? "skills" }
      : {}),
    view,
    scan: ["chrome", "effects", "injuries"].includes(view),
  };
}

export function changeOutfit(actor, entry, remove, isGM) {
  const { slot, id } = entry;
  if (
    !WARDROBE_ALL_SLOTS.includes(slot) ||
    !canActorEquipWardrobeItem(id, getActorUnlockedWardrobeIds(actor), isGM)
  )
    return null;
  const next = readActorWardrobeState(actor);
  next.slots[slot] = remove ? "__NONE__" : id;
  if (!remove) {
    delete next.tints[slot];
    if (slot !== "special" && next.slots.special)
      next.slots.special = "__NONE__";
  }
  return next;
}

function node(parent, tag, cls, text) {
  const el = parent.ownerDocument.createElement(tag);
  el.className = cls;
  if (tag === "button") el.type = "button";
  if (text !== undefined) el.textContent = text;
  parent.append(el);
  return el;
}
function icon(parent, name) {
  const i = node(parent, "i", "fa-solid " + name);
  i.setAttribute("aria-hidden", "true");
  return i;
}
function image(parent, url) {
  const img = node(parent, "img", "");
  img.alt = "";
  img.src = url;
  return img;
}
function pressed(btn, on) {
  btn.setAttribute("aria-pressed", String(on));
}
function hint(btn, text) {
  btn.setAttribute("aria-label", text);
  btn.dataset.tooltip = foundry.utils.escapeHTML(text);
}

function drawOutfit(sheet, panel, state, outfit, actions) {
  const find = (s) => panel.querySelector(s);
  const actor = sheet.actor;
  const wear = find(".cp-wear");
  wear.replaceChildren();
  image(wear, outfit.baseMannequinImg);
  for (const layer of outfit.layers) {
    const img = image(wear, layer.asset);
    img.style.filter = layer.tintFilter;
    if (layer.transformCss) img.style.transform = layer.transformCss;
  }
  const list = find(".cp-slots"),
    choices = find(".cp-choices"),
    tones = find(".cp-tints");
  list.replaceChildren();
  choices.replaceChildren();
  tones.replaceChildren();
  const unlocked = new Set(outfit.unlockedIds);
  const available = (slot) =>
    queryWardrobeCatalog({
      slot,
      customTemplates: outfit.customTemplates,
      onlyOwned: !game.user.isGM,
      unlockedIds: unlocked,
      limit: 4,
    });
  state.slot ??= outfit.hasSpecialOverride
    ? "special"
    : available("outerTorso").length
      ? "outerTorso"
      : WARDROBE_ALL_SLOTS.find(
          (s) => outfit.activeBySlot[s] || available(s).length,
        ) || "outerTorso";
  const slot = state.slot;
  const active = outfit.activeBySlot[slot];
  const visible =
    !!active && (!outfit.hasSpecialOverride || slot === "special");
  find(".cp-selection").textContent =
    tr(WARDROBE_SLOT_META[slot].labelKey) +
    " / " +
    (visible ? active.title : label("ripperdoc.zoneEmpty"));
  const commit = async (next) => {
    if (!next || state.saving || !sheet.isEditable) return;
    state.saving = true;
    try {
      await actions.save(actor, next);
    } finally {
      state.saving = false;
    }
  };
  for (const key of WARDROBE_ALL_SLOTS) {
    const meta = WARDROBE_SLOT_META[key];
    const btn = node(list, "button", "cp-slot");
    const piece = outfit.layers.find((l) => l.slot === key);
    if (piece) {
      const thumb = node(btn, "span", "cp-thumb");
      thumb.dataset.slot = key;
      const img = image(thumb, piece.asset);
      img.style.filter = piece.tintFilter;
      hint(btn, tr(meta.labelKey) + " · " + piece.title);
    } else icon(btn, meta.icon);
    node(btn, "span", "", tr(meta.labelKey));
    pressed(btn, slot === key);
    btn.classList.toggle(
      "cp-on",
      outfit.layers.some((l) => l.slot === key),
    );
    btn.onclick = () => {
      state.slot = key;
      drawOutfit(sheet, panel, state, outfit, actions);
      list.children[WARDROBE_ALL_SLOTS.indexOf(key)].focus({
        preventScroll: true,
      });
    };
  }
  const entries = available(slot);
  if (active && !entries.some((e) => e.id === active.id))
    entries.unshift(active);
  for (const entry of entries.slice(0, 4)) {
    const current = visible && active.id === entry.id;
    const btn = node(choices, "button", "cp-card");
    const thumb = node(btn, "span", "cp-thumb");
    thumb.dataset.slot = slot;
    const img = image(thumb, resolveEntryAssetPath(entry, outfit.gender));
    if (entry.tintable !== false || entry.hasExplicitTint)
      img.style.filter = buildWardrobeTintFilter(
        current ? active.color : outfit.itemTints?.[entry.id] || entry.color,
        entry.bright,
      );
    hint(
      btn,
      current
        ? label("wardrobe.removeSlot") + " · " + entry.title
        : entry.title,
    );
    pressed(btn, current);
    icon(btn, current ? "fa-check" : "fa-plus");
    if (current && entry.source === "equipped") {
      btn.onclick = () => {
        const next = readActorWardrobeState(actor);
        next.slots[slot] = "__NONE__";
        return commit(next);
      };
    } else if (canActorEquipWardrobeItem(entry, unlocked, game.user.isGM)) {
      btn.onclick = () =>
        commit(changeOutfit(actor, entry, current, game.user.isGM));
    } else btn.onclick = () => actions.wardrobe(sheet, { initialSlot: slot });
  }
  if (!entries.length) {
    const add = node(choices, "button", "cp-card");
    icon(add, game.user.isGM ? "fa-plus" : "fa-shirt");
    node(
      add,
      "span",
      "",
      label(game.user.isGM ? "ext.catalog" : "wardrobe.btnShort") +
        " · " +
        tr(WARDROBE_SLOT_META[slot].labelKey),
    );
    add.onclick = () => actions.wardrobe(sheet, { initialSlot: slot });
  }
  if (visible && active.tintable !== false) {
    node(tones, "small", "", label("wardrobe.tabColor"));
    for (const hex of ["#FF4358", "#37E4ED", "#FCEE0A", "#B5C3D7", "#454F5F"]) {
      const b = node(tones, "button", "");
      b.style.setProperty("--tone", hex);
      hint(b, label("wardrobe.tabColor") + " " + hex);
      pressed(b, active.color?.toUpperCase() === hex);
      b.onclick = () => {
        return commit(
          applyColorToWardrobeState(
            readActorWardrobeState(actor),
            outfit.activeBySlot,
            {
              hex,
              scope: "slot",
              targetSlot: slot,
            },
          ),
        );
      };
    }
  }
}

function drawKit(sheet, panel, state, gear, actions) {
  const rack = panel.querySelector(".cp-holsters");
  const pockets = panel.querySelector(".cp-pockets");
  const choose = (slot, id) => {
    if (sheet.isEditable) return actions.equip(sheet, slot, id);
  };
  const guns = [];
  function update() {
    const selected =
      gear.weapons.find((g) => g.id === state.weapon && g.filled) ??
      gear.weapons.find((g) => g.filled);
    for (const [gun, b] of guns) pressed(b, gun === selected);
  }
  for (const gun of gear.weapons) {
    const row = node(rack, "div", "cp-gun");
    const b = node(row, "button", "cp-rack-slot");
    if (gun.filled) b.dataset.opsItem = gun.id;
    if (!gun.filled) {
      b.classList.add("cp-open");
      icon(b, "fa-plus");
      hint(
        b,
        label("inventory.equipTitle") + " · " + label("inventory.weaponsTitle"),
      );
      b.onclick = () => choose("weapon");
      continue;
    }
    guns.push([gun, b]);
    b.dataset.tier = gun.tier;
    const dmg = node(b, "span", "cp-dmg");
    node(dmg, "small", "", label("inventory.dmgLabel"));
    node(dmg, "b", "", gun.damage);
    image(b, gun.img);
    const title = node(b, "span", "cp-gun-label");
    node(title, "b", "", gun.name);
    node(title, "small", "", gun.ammoDisplay);
    hint(b, gun.name);
    b.onclick = () => {
      state.weapon = gun.id;
      update();
      drawWeapon(sheet, panel, state, gear, update);
    };
    const change = node(row, "button", "cp-replace");
    icon(change, "fa-arrows-rotate");
    hint(change, label("inventory.equipTitle"));
    change.onclick = () => choose("weapon", gun.id);
  }
  update();
  for (const group of [gear.quickAccess, [gear.cyberdeck]]) {
    const wrap = node(pockets, "div", "");
    const text = label(
      group === gear.quickAccess
        ? "inventory.quickAccessTitle"
        : "inventory.cyberdeckTitle",
    );
    node(wrap, "div", "cp-caption", text);
    const slots = node(wrap, "div", "cp-pocket-list");
    for (const entry of group) {
      const b = node(slots, "button", "cp-tile");
      hint(b, entry.filled ? entry.name : text + " +");
      if (entry.filled) {
        image(b, entry.img);
        if (entry.showAmount || entry.maxSlots)
          node(
            b,
            "small",
            "",
            entry.showAmount
              ? "×" + entry.amount
              : entry.usedSlots + "/" + entry.maxSlots,
          );
        b.onclick = () =>
          sheet.actor.items.get(entry.id)?.sheet.render({ force: true });
      } else {
        icon(b, "fa-plus");
        b.onclick = () => choose(entry.slotKey);
      }
    }
  }
  return update;
}

function drawScanner(sheet, panel, state, ripper, installZone) {
  const scan = panel.querySelector(".cp-scan");
  const details = panel.querySelector(".cp-details");
  const injuries = sheet.actor.itemTypes.criticalInjury ?? [];
  const buttons = new Map();
  const zones = [...ripper.leftZones, ...ripper.rightZones].filter(
    (z) => locations[z.hotspot],
  );
  const wounds = (z) => injuries.filter((i) => injuryRegion(i) === z.hotspot);
  const install = (z) => {
    if (sheet.isEditable) return installZone(sheet, z.type);
  };
  const loss = (item) => {
    const roll =
      item.rollHL && item.rollHL !== "0" ? " (" + item.rollHL + ")" : "";
    return label("ripperdoc.zoneLoss") + " " + item.staticHL + roll;
  };
  function meter(cls, name, value, max, symbol) {
    const aside = panel.querySelector(cls);
    const title = label(name);
    icon(aside, symbol);
    node(aside, "strong", "", value);
    node(aside, "small", "", "/ " + max);
    const track = node(aside, "div", "cp-track");
    const level = node(track, "div", "");
    level.style.height =
      (max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0) + "%";
    node(aside, "span", "", title);
    aside.setAttribute("aria-label", title + " " + value + " / " + max);
  }
  meter(
    ".cp-human",
    "ripperdoc.humanityCapacity",
    ripper.humanity.current,
    ripper.humanity.max,
    "fa-brain",
  );
  const shield = panel.querySelector(".cp-protection");
  icon(shield, "fa-shield-halved");
  for (const key of ["head", "body"]) {
    node(shield, "small", "", tr("CPR.play." + key));
    const sp = ripper.armor[key + "Sp"];
    const max = ripper.armor[key + "SpMax"];
    node(shield, "strong", "", sp);
    node(shield, "small", "", "/ " + max);
    const track = node(shield, "div", "cp-track");
    node(track, "div", "").style.height =
      (max > 0 ? Math.min(100, Math.max(0, (100 * sp) / max)) : 0) + "%";
  }
  node(shield, "span", "", label("ripperdoc.armorLabel"));

  function choose(zone, selected) {
    state.zone = zone.hotspot;
    const item = selected ?? zone.tiles[0];
    state.implant = item?.id;
    for (const [z, { dot, title, tiles }] of buttons) {
      pressed(dot, z === zone);
      pressed(title, z === zone);
      for (const [t, b] of tiles) pressed(b, item === t);
    }
    details.replaceChildren();
    const head = node(details, "div", "cp-report-head", tr(zone.labelKey));
    if (zone.hasSlotSummary)
      node(head, "b", "", zone.usedSlotsTotal + "/" + zone.maxSlotsTotal);
    for (const injury of wounds(zone)) {
      const b = node(details, "button", "cp-wound", "⚠ " + injury.name);
      b.onclick = () => injury.sheet.render({ force: true });
    }
    if (item) {
      const b = node(details, "button", "cp-piece");
      image(b, item.img);
      node(b, "span", "", item.name);
      icon(b, "fa-arrow-up-right-from-square");
      b.onclick = () =>
        sheet.actor.items.get(item.id)?.sheet.render({ force: true });
      const info = node(details, "div", "cp-readings");
      node(
        info,
        "span",
        "",
        label(
          item.isFoundational
            ? "ripperdoc.foundationalTag"
            : "ripperdoc.optionTag",
        ),
      );
      node(info, "b", "", loss(item));
    } else if (!wounds(zone).length)
      node(details, "small", "", label("ripperdoc.zoneEmpty"));
    const add = node(
      details,
      "button",
      "cp-install",
      "+ " + label("ripperdoc.installNow"),
    );
    add.onclick = () => install(zone);
    // Keep details reachable when a heavily augmented character fills several rows.
    const bank = details.parentElement;
    if (
      bank.clientHeight &&
      details.getBoundingClientRect().bottom >
        bank.getBoundingClientRect().bottom
    )
      bank.scrollTop +=
        details.getBoundingClientRect().top - bank.getBoundingClientRect().top;
  }
  for (const z of zones) {
    const left = ripper.leftZones.includes(z);
    const bank = panel.querySelector(
      left ? ".cp-bank-left .cp-zones" : ".cp-bank-right .cp-zones",
    );
    const row = node(bank, "div", "cp-zone-row");
    const hurt = wounds(z).length > 0;
    row.classList.toggle("cp-hurt", hurt);
    const title = node(row, "button", "cp-zone");
    node(title, "span", "", tr(z.labelKey));
    if (hurt) icon(title, "fa-triangle-exclamation");
    if (z.hasSlotSummary)
      node(title, "small", "", z.usedSlotsTotal + "/" + z.maxSlotsTotal);
    const tray = node(row, "div", "cp-tray");
    const tiles = new Map();
    for (const t of z.tiles) {
      const b = node(tray, "button", "cp-tile");
      b.dataset.tier = t.tier;
      image(b, t.img);
      hint(b, t.name + " · " + loss(t));
      b.onclick = () => choose(z, t);
      tiles.set(t, b);
    }
    const add = node(tray, "button", "cp-tile cp-empty");
    icon(add, "fa-plus");
    hint(add, label("ripperdoc.installNow") + " · " + tr(z.labelKey));
    add.onclick = () => {
      choose(z);
      return install(z);
    };
    const dot = node(
      scan,
      "button",
      "cp-dot",
      hurt ? "!" : z.hasInstalled ? "" : "＋",
    );
    hint(
      dot,
      hurt
        ? wounds(z)
            .map((i) => i.name)
            .join(" · ")
        : tr(z.labelKey),
    );
    const [x, y] = locations[z.hotspot];
    dot.style.left = x + "%";
    dot.style.top = y + "%";
    dot.classList.toggle("cp-hurt", hurt);
    dot.classList.toggle("cp-wired", z.hasInstalled);
    dot.onclick = title.onclick = () => choose(z);
    buttons.set(z, { dot, title, tiles });
  }
  const first =
    zones.find((z) => z.hotspot === state.zone) ??
    zones.find((z) => wounds(z).length) ??
    zones.find((z) => z.hasInstalled) ??
    zones[0];
  if (first)
    choose(
      first,
      first.tiles.find((t) => t.id === state.implant),
    );
  return { zones, choose };
}

export function bindCharacterProfile(
  sheet,
  root,
  { gearLoadoutData: gear, ripperdocData: ripper },
  actions,
) {
  const panel = root.querySelector(".cpr-profile");
  let state = profiles.get(sheet);
  state?.stopRelations?.();
  if (!sheet.isEditable || !panel || !gear || !ripper) return;
  bindManualEditor(sheet, panel);
  bindCorgo(sheet.actor, panel);
  bindOperations(sheet, panel, root);
  if (!state) {
    state = selectProfileView({});
    profiles.set(sheet, state);
    sheet.addEventListener(
      "close",
      () => {
        state.stopRelations?.();
        profiles.delete(sheet);
      },
      {
        once: true,
      },
    );
  }
  const find = (s) => root.querySelector(s);
  const tab = (key) => find('.navtabs-right a[data-tab="' + key + '"]');
  const shortcuts = find(".cpr-shortcuts");
  const registry = bindRegistry(
    sheet.actor,
    root,
    ripper,
    (state.registry ??= {}),
  );
  const injuries = bindInjuries(sheet.actor, panel, (state.injuries ??= {}));
  const map = bindSkillMap(panel, (state.skills ??= {}));
  const relations = bindSheetRelations(
    sheet.actor,
    panel,
    (state.relations ??= {}),
  );
  state.stopRelations = () => relations(false);
  const pack = bindBackpack(sheet, root, (state.pack ??= {}), actions.catalog);
  function draw() {
    const backpack = state.view === "backpack";
    const play = !["chrome", "outfit"].includes(state.view);
    if (play) root.dataset.playTab = state.view;
    else delete root.dataset.playTab;
    root.dataset.profile = play ? "play" : "style";
    root.toggleAttribute("data-skill-map", play && !!map);
    map?.setActive(state.view === "skills");
    pressed(find("[data-backpack]"), backpack);
    pack.setActive(backpack);
    relations(state.view === "relations");
    if (state.view === "registry") registry();
    if (state.view === "injuries") injuries.restore();
    root.classList.toggle("cp-scanning", state.scan);
    if (
      ["skills", "effects"].includes(state.view) &&
      !tab(state.view)?.classList.contains("active")
    )
      tab(state.view)?.click();
    const parentView =
      { registry: "chrome", injuries: "fight" }[state.view] ?? state.view;
    for (const b of panel.querySelectorAll(".cp-nav [data-view]"))
      pressed(b, parentView === b.dataset.view);
    if (shortcuts) panel.append(shortcuts);
  }
  function change(view) {
    Object.assign(state, selectProfileView(state, view));
    if (view === "backpack" && sheet.cprContentFilter) {
      sheet._clearContentFilter();
      return;
    }
    if (view === "skills" || view === "outfit" || view === "fight")
      refreshOutfit();
    draw();
  }
  function refreshOutfit() {
    const gender = sheet.bodyVariantOverride || ripper.body.variant;
    drawOutfit(
      sheet,
      panel,
      state,
      buildHologramWardrobeData(
        sheet.actor,
        gender,
        readSheetWardrobeState(sheet.actor, game.user.isGM),
      ),
      actions,
    );
  }
  for (const b of panel.querySelectorAll("[data-view]"))
    b.onclick = () => change(b.dataset.view);
  const closePack = () => change(state.returnView ?? "skills");
  find("[data-backpack]").onclick = () =>
    state.view === "backpack" ? closePack() : change("backpack");
  find("[data-pack-close]").onclick = closePack;
  for (const b of panel.querySelectorAll("[data-return]"))
    b.onclick = () => change(b.dataset.return);
  for (const b of panel.querySelectorAll("[data-library]"))
    b.onclick = () =>
      actions.wardrobe(sheet, {
        initialSlot:
          b.dataset.library === "slot" ? state.slot : b.dataset.library,
      });
  for (const b of panel.querySelectorAll("[data-roll-type=stat]"))
    b.onclick = (e) => sheet.isEditable && sheet._onRoll(e);
  find("[data-init]").onclick = () => find(".cpr-hud-roll-initiative")?.click();
  find("[data-quick]").onclick = () => find(".cpr-shortcuts-toggle")?.click();
  find("[data-portrait]").onclick = () =>
    find(".actor-details-image .profile-img")?.click();
  for (const b of panel.querySelectorAll("[data-death-save]"))
    b.onclick = () =>
      find(".actor-details-death-save [data-roll-type=deathsave]")?.click();
  for (const b of panel.querySelectorAll("[data-equip]"))
    b.onclick = () =>
      sheet.isEditable &&
      actions.equip(sheet, b.dataset.equip, b.dataset.replace);
  drawBattleSkills(panel);
  drawOutfit(sheet, panel, state, gear.wardrobe, actions);
  const { zones, choose } = drawScanner(
    sheet,
    panel,
    state,
    ripper,
    actions.install,
  );
  // In the injury view, the scanner navigates within the wound list.
  find(".cp-scan").addEventListener("click", (e) => {
    if (!e.target.closest(".cp-dot") || root.dataset.profile !== "play") return;
    if (state.view === "injuries") injuries.focus(state.zone);
    else change("chrome");
  });
  for (const el of root.querySelectorAll(".effect[data-effect-id]")) {
    const uuid = el.dataset.effectId;
    const z = zones.find(
      (zone) =>
        zone.tiles.some((t) => uuid.includes(".Item." + t.id + ".")) ||
        (sheet.actor.itemTypes.criticalInjury ?? []).some(
          (i) =>
            injuryRegion(i) === zone.hotspot &&
            uuid.includes(".Item." + i.id + "."),
        ),
    );
    if (!z) continue;
    const source = el.querySelector(".effect-source");
    if (!source) continue;
    const btn = node(source, "button", "cp-source");
    icon(btn, "fa-location-crosshairs");
    hint(btn, tr(z.labelKey));
    btn.onclick = () => {
      choose(
        z,
        z.tiles.find((t) => uuid.includes(".Item." + t.id + ".")),
      );
      change("chrome");
    };
  }
  for (const injury of panel.querySelectorAll("[data-injury]")) {
    injury.onclick = () =>
      sheet.actor.items
        .get(injury.dataset.injury)
        ?.sheet.render({ force: true });
  }
  const displayName = panel.querySelector(".cp-persona b");
  const parts = displayName.textContent.trim().match(/^(.+?)\s+(\([^()]+\))$/u);
  if (parts) {
    displayName.textContent = parts[1] + " ";
    node(displayName, "span", "cpr-play-alias", parts[2]);
  }
  drawProfileEffects(root, panel, state);
  const updateRack = drawKit(sheet, panel, state, gear, actions);
  drawWeapon(sheet, panel, state, gear, updateRack);
  draw();
}
