const icons = {
  weapon: "gun",
  ammo: "bars-staggered",
  armor: "shield-halved",
  cyberware: "microchip",
  drug: "pills",
  gear: "toolbox",
  clothing: "shirt",
  vehicle: "car",
  cyberdeck: "network-wired",
  program: "terminal",
  itemUpgrade: "screwdriver-wrench",
  netarch: "sitemap",
};

export function backpackSelection(
  entries,
  { filter = "all", query = "", type = "" },
) {
  const match = query.trim().toLowerCase();
  const counts = new Map([["", 0]]);
  const visible = new Set();
  for (const entry of entries) {
    if (
      filter === "pinned"
        ? !entry.pinned
        : filter !== "all" && entry.equipped !== filter
    )
      continue;
    if (!entry.name.toLowerCase().includes(match)) continue;
    counts.set("", counts.get("") + 1);
    counts.set(entry.type, (counts.get(entry.type) ?? 0) + 1);
    if (!type || type === entry.type) visible.add(entry.id);
  }
  return { counts, visible };
}

// Move the original list only while the backpack is open. This keeps Foundry's
// drag handlers, item actions, nested upgrades and amount inputs on a single node.
export function bindBackpack(sheet, root, state, catalog) {
  const pack = root.querySelector(".cp-pack");
  const home = root.querySelector(".gear-tab-data");
  const list = home.querySelector(":scope > ol.items-list");
  const scroller = pack.querySelector(".cp-pack-list");
  const search = pack.querySelector('input[type="search"]');
  const categories = pack.querySelectorAll("[data-pack-type]");
  const filters = pack.querySelectorAll("[data-pack-filter]");
  const empty = pack.querySelector(".cp-pack-empty");
  const entries = [];
  const sections = [];
  state.type ??= "";
  state.filter ??= "all";
  search.value = state.query ?? "";

  function indexItems() {
    for (const group of list.querySelectorAll(":scope > .collapsible")) {
      const section = { group, rows: [] };
      sections.push(section);
      for (const row of group.querySelectorAll(":scope > ol > li.item")) {
        const id = row.dataset.itemId;
        const item = sheet.actor.items.get(id);
        if (!item) continue;
        const equipped = item.system.equipped;
        const entry = {
          id,
          row,
          name: item.name,
          type: item.type,
          equipped,
          pinned: item.system.favorite,
        };
        entries.push(entry);
        section.rows.push(entry);
        if (equipped) row.dataset.packState = equipped;
        const equip = row.querySelector(":scope > .gear-actions .equip");
        if (equip)
          equip.dataset.caption =
            equip.querySelector("i")?.dataset.tooltip ?? "";
      }
    }
  }

  function show(reset = true) {
    const { counts, visible } = backpackSelection(entries, state);
    for (const button of categories) {
      const key = button.dataset.packType;
      button.setAttribute("aria-pressed", String(key === state.type));
      button.querySelector("b").textContent = counts.get(key) ?? 0;
    }
    for (const button of filters)
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.packFilter === state.filter),
      );
    for (const { group, rows } of sections) {
      group.toggleAttribute(
        "data-pack-hidden",
        !rows.some((entry) => visible.has(entry.id)),
      );
      for (const { row, id } of rows)
        row.toggleAttribute("data-pack-hidden", !visible.has(id));
    }
    empty.hidden = visible.size > 0;
    if (reset) state.scroll = 0;
    scroller.scrollTop = state.scroll ?? 0;
  }
  for (const button of categories) {
    const key = button.dataset.packType;
    if (key)
      button.querySelector("i").className =
        "fa-solid fa-" + (icons[key] ?? "box");
    button.onclick = () => {
      state.type = key;
      show();
    };
  }
  for (const button of filters)
    button.onclick = () => {
      state.filter = button.dataset.packFilter;
      show();
    };
  search.oninput = () => {
    state.query = search.value;
    show();
  };
  const catalogBtn = pack.querySelector("[data-catalog]");
  if (catalogBtn) catalogBtn.onclick = () => catalog(sheet, state.type);
  scroller.onscroll = () => {
    if (scroller.clientHeight) state.scroll = scroller.scrollTop;
  };
  return {
    setActive(active) {
      if (!active) {
        if (list.parentElement === scroller) home.append(list);
        return;
      }
      // The detail sheet has a separate filter which hides rows with !important.
      // Reset it before moving the list so all items are available here.
      const all = home.querySelector('[data-gear-filter="all"]');
      if (all?.getAttribute("aria-pressed") === "false") all.click();
      if (!sections.length) indexItems();
      scroller.append(list);
      show(false);
    },
  };
}
