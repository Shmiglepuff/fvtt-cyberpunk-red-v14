import SystemUtils from "../../../../utils/cpr-systemUtils.js";
import { injuryRegion } from "./character-extensions.js";

const tr = (key) => SystemUtils.Localize("CPR." + key);
const icons = {
  head: "brain",
  arms: "hand-fist",
  torso: "heart-pulse",
  skin: "person",
  frame: "robot",
  eyes: "eye",
  audio: "ear-listen",
  style: "star",
  legs: "person-walking",
};

// Only show the difficulties used by the selected treatment type. Unused
// fields can retain old values after editing an injury.
export function careText(care, localize = tr) {
  const skill = (key, dv) =>
    localize(key) +
    (dv > 0 ? " " + localize("itemSheet.criticalInjury.dv") + " " + dv : "");
  const paramedic = () =>
    skill("global.itemType.skill.paramedic", care.dvParamedic);
  const surgery = () =>
    skill("global.role.medtech.ability.surgery", care.dvSurgery);
  switch (care?.type) {
    case "firstAidParamedic":
      return (
        skill("global.itemType.skill.firstAid", care.dvFirstAid) +
        " / " +
        paramedic()
      );
    case "paramedic":
      return paramedic();
    case "surgery":
      return surgery();
    case "paramedicSurgery":
      return paramedic() + " / " + surgery();
    case "quickFix":
      return localize("global.criticalInjury.quickfix");
    default:
      return localize("global.generic.notApplicable");
  }
}

export function bindInjuries(actor, panel, state) {
  const area = panel.querySelector(".cp-trauma");
  for (const card of area.querySelectorAll(".cp-injury")) {
    const injury = actor.items.get(card.dataset.itemId);
    if (!injury) continue;
    card.dataset.regionInjury = injuryRegion(injury);
    if (card.dataset.regionInjury === "legs")
      card.querySelector("[data-location]").textContent = tr(
        "global.location.leg",
      );
    for (const text of card.querySelectorAll("[data-care]"))
      text.textContent = careText(injury.system[text.dataset.care]);
  }
  area.onscroll = () => {
    if (area.clientHeight) state.scroll = area.scrollTop;
  };
  return {
    restore() {
      area.scrollTop = state.scroll ?? 0;
    },
    focus(region) {
      const card = area.querySelector(`[data-region-injury="${region}"]`);
      card?.querySelector(".item-edit")?.focus({ preventScroll: true });
      card?.scrollIntoView({ block: "nearest" });
    },
  };
}

function prepareRow(row, item, tile) {
  const img = row.ownerDocument.createElement("img");
  img.alt = "";
  img.src = item.img || "icons/svg/item-bag.svg";
  row.prepend(img);
  const link = row.querySelector(".item-view");
  link.textContent = item.name;
  if (tile?.isUpgraded) {
    const badge = row.ownerDocument.createElement("i");
    badge.className = "fa-solid fa-square-caret-up";
    badge.dataset.tooltip = tr("global.generic.upgraded");
    link.append(" ", badge);
  }
  link.tabIndex = 0;
  link.setAttribute("role", "button");
  row.classList.toggle("cp-option", Boolean(tile?.isOption));
  const stats = [];
  if (tile?.hasSlots)
    stats.push(
      tr("characterSheet.ripperdoc.slotsUsed") +
        " " +
        tile.usedSlots +
        "/" +
        tile.maxSlots,
    );
  if (tile)
    stats.push(tr("characterSheet.ripperdoc.zoneLoss") + " " + tile.staticHL);
  row.querySelector(".cyberware-data").textContent = stats.join(" · ");
  for (const action of row.querySelectorAll(".cyberware-actions a")) {
    action.tabIndex = 0;
    action.setAttribute("role", "button");
    const caption = action.querySelector("i")?.dataset.tooltip;
    if (caption) action.append(" " + caption);
  }
  for (const a of row.querySelectorAll("a"))
    a.onkeydown = (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        a.click();
      }
    };
}

// Reuse the system's recursive implant list so child installations and their
// native uninstall / upgrade handlers stay attached to the correct documents.
export function bindRegistry(actor, root, ripper, state) {
  const registry = root.querySelector(".cp-registry");
  const list = registry.querySelector(".cp-registry-list");
  const search = registry.querySelector("input");
  const empty = list.querySelector(".cp-pack-empty");
  const catalog = registry.querySelector(".cpr-ripper-open-catalog");
  const buttons = registry.querySelectorAll("[data-region]");
  state.type ??= "";
  search.value = state.query ?? "";
  let groups;
  function index() {
    return [...ripper.leftZones, ...ripper.rightZones].map((zone) => {
      const section = list.querySelector(`[data-zone-list="${zone.type}"]`);
      const heading = root.querySelector(
        `.cyberware-list [data-section-id="cyberwareTab-${zone.type}"]`,
      );
      const items = heading?.closest("li")?.nextElementSibling;
      if (!items) return { section, rows: [], type: zone.type };
      const tiles = new Map(zone.tiles.map((tile) => [tile.id, tile]));
      const rows = [];
      for (const row of items.querySelectorAll("li.item")) {
        const item = actor.items.get(row.dataset.itemId);
        if (!item) continue;
        prepareRow(row, item, tiles.get(item.id));
        rows.push({ row, name: item.name.toLowerCase() });
      }
      section.append(items);
      return { section, rows, type: zone.type };
    });
  }
  function show(reset = true) {
    groups ??= index();
    const query = search.value.trim().toLowerCase();
    catalog.dataset.zoneType = state.type;
    for (const b of buttons)
      b.setAttribute("aria-pressed", String(state.type === b.dataset.region));
    let any = false;
    for (const { section, rows, type } of groups) {
      let count = 0;
      for (const { row, name } of rows) {
        row.hidden = !name.includes(query);
        if (!row.hidden) count++;
      }
      section.hidden =
        (state.type && type !== state.type) ||
        (!count && (!state.type || !!query));
      section.querySelector(".cp-zone-empty").hidden = !!count;
      if (!section.hidden) any = true;
    }
    empty.hidden = any;
    if (!any)
      empty.querySelector("span").textContent = query
        ? tr("characterSheet.wardrobe.noResults")
        : tr("global.generic.installed") + " · 0";
    if (reset) state.scroll = 0;
    list.scrollTop = state.scroll ?? 0;
  }
  for (const button of buttons) {
    const type = button.dataset.region;
    const zone = ripper.hotspots.find((z) => z.zoneType === type);
    if (zone)
      button.querySelector("i").className = "fa-solid fa-" + icons[zone.id];
    button.onclick = () => {
      state.type = type;
      show();
    };
  }
  search.oninput = () => {
    state.query = search.value;
    show();
  };
  list.onscroll = () => {
    if (list.clientHeight) state.scroll = list.scrollTop;
  };
  return () => show(false);
}
