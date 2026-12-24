const paths = {
  search: "M33 20A13 13 0 1 1 7 20a13 13 0 0 1 26 0zM30 30l12 12",
  star: "M24 4l6 13 14 2-10 10 2 14-12-7-12 7 2-14L4 19l14-2z",
  aim: "M24 2v13m0 18v13M2 24h13m18 0h13M19 6a19 19 0 0 0-13 13m0 10a19 19 0 0 0 13 13m10 0a19 19 0 0 0 13-13m0-10A19 19 0 0 0 29 6M21 21h6v6h-6z",
  eye: "M2 24l9-10 8-4h10l9 4 8 10-9 10-8 4H19l-8-4zM16 19a10 10 0 1 0 16 0M24 11v4m-3 9 3-3 3 3-3 3zM4 13V6h9m22 36h9v-7",
  fist: "M6 17V9l3-3h5l2 2 3-5h6l2 3h6l2 4h6v14l-7 11v8H14v-7L5 24v-7h17v6H12m4-15v8m10-9v11m8-8v10m-12 3 5 6m-13 6h20m-16 4h6",
  chip: "M9 10h25l5 5v23H9zM15 4v6m9-6v6m8-6v6M15 38v6m9-6v6m8-6v6M3 16h6m-6 8h6m-6 8h6m30-16h6m-6 8h6m-6 8h6M16 17h15v14H16zM22 22h4v4h-4z",
  run: "M29 4h6v7h-6zM4 12h16M2 19h11m-7 9h6m0-6 9-7h7l5 9h9m-17-7-7 12 11 3 4 11m-14-14-7 9H4m25-15-3 4 7 3 6 12",
  chat: "M4 7h30v21H18L8 37v-9H4zM12 14h16m-16 7h10m16-6h6v21h-6v8L28 36h-9",
  wheel:
    "M44 24A20 20 0 1 1 4 24a20 20 0 0 1 40 0zM9 21q15-9 30 0M6 25l10 4 6 14m20-18-10 4-6 14M20 24l4-3 4 3-4 4z",
  book: "M24 12l-6-4H3v30h15l6 4 6-4h15V8H30zM24 12v30M9 15h8m-8 7h8m-8 7h5m17-14h8m-8 7h8m-8 7h5",
  mic: "M16 27 9 38l4 4 12-9m-6-8a13 13 0 1 1 18 2l-8 7-14-14 3-4m6-7 15 15M4 45l7-6M29 9l2 2m4 4 2 2",
};

const zones = [
  ["rangedweaponSkills", "aim", "CPR.characterSheet.bottomPane.fight.ranged"],
  ["awarenessSkills", "eye", "CPR.play.awareness"],
  ["fightingSkills", "fist", "CPR.characterSheet.bottomPane.fight.melee"],
  ["techniqueSkills", "chip", "CPR.play.tech"],
  ["bodySkills", "run", "CPR.play.bodySkill"],
  ["socialSkills", "chat", "CPR.global.itemType.skill.conversation"],
  [
    "controlSkills",
    "wheel",
    "CPR.global.role.netrunner.interfaceAbility.control",
  ],
  ["educationSkills", "book", "CPR.global.itemType.skill.education"],
  ["performanceSkills", "mic", "CPR.play.performance"],
];

const tr = (key) => game.i18n.localize(key);
const normalize = (text) => text.trim().toLowerCase().replaceAll("ё", "е");

export function skillSelection(
  items,
  { group, mode = "group", query = "", id },
) {
  const search = normalize(query);
  const selected =
    group ??
    zones.find(([key]) => items.some((item) => item.group === key))?.[0] ??
    zones[0][0];
  const visible = items.filter((item) => {
    if (mode === "pinned" && !item.pinned) return false;
    if (mode === "trained" && item.level <= 0) return false;
    if (search) return normalize(item.name).includes(search);
    return mode === "all" || mode === "pinned" || item.group === selected;
  });
  return {
    group: selected,
    visible,
    chosen: visible.find((item) => item.id === id) ?? visible[0],
  };
}

function symbol(parent, key) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = parent.ownerDocument.createElementNS(ns, "svg");
  const shape = parent.ownerDocument.createElementNS(ns, "path");
  svg.setAttribute("viewBox", "0 0 48 48");
  svg.setAttribute("aria-hidden", "true");
  shape.setAttribute("d", paths[key]);
  svg.append(shape);
  parent.prepend(svg);
  return svg;
}

// Each profile owns its controls. Levels, favorites, edits and rolls are
// handled by the regular sheet listeners on the template, including hotkeys.
export function bindSkillMap(panel, state) {
  const find = (selector) => panel.querySelector(selector);
  const atlas = find(".cp-atlas");
  if (!atlas) return null;
  const doc = panel.ownerDocument;
  const search = find(".ca-search input");
  const scroll = find(".ca-scroll");
  const controls = Array.from(atlas.querySelectorAll("[data-mode]"));
  const nodes = find(".ca-nodes");
  const title = find(".ca-title");
  const detail = find(".ca-detail");
  const formula = find(".ca-math");
  const roll = find(".ca-throw");
  const items = Array.from(scroll.querySelectorAll(".ca-row"), (row) => {
    const { itemId: id, category: group, level, stat, mod } = row.dataset;
    const name = row.querySelector(".ca-name b").textContent;
    const bonus = row.querySelector(".ca-bonus");
    const amount = Number(mod) || 0;
    bonus.textContent =
      (amount > 0 ? "+" + amount : amount || "") +
      (bonus.dataset.situational ? "*" : "");
    bonus.classList.toggle("ca-penalty", amount < 0);
    if (!bonus.dataset.tooltip) delete bonus.dataset.tooltip;
    return {
      id,
      group,
      name,
      row,
      stat,
      amount,
      level: Number(level),
      pinned:
        row.querySelector(".ca-pin").getAttribute("aria-pressed") === "true",
    };
  });

  function highlightStat(stat) {
    for (const cell of panel.querySelectorAll(".cp-attrs [data-roll-title]"))
      cell.classList.toggle("ca-lit", cell.dataset.rollTitle === stat);
  }

  function choose(item) {
    state.id = item?.id;
    if (state.mode === "all") {
      for (const btn of nodes.children)
        btn.setAttribute(
          "aria-pressed",
          String(btn.dataset.group === item?.group),
        );
    }
    detail.hidden = !item;
    highlightStat(item?.stat);
    for (const entry of items) {
      if (entry.row.hidden) continue;
      entry.row
        .querySelector(".ca-name")
        .setAttribute("aria-pressed", String(entry === item));
    }
    if (!item) {
      roll.disabled = true;
      return;
    }
    const { row, group, id, name, amount, level } = item;
    const zone = zones.find(([key]) => key === group);
    const desc = find(".ca-selected");
    desc.querySelector("svg")?.remove();
    if (zone) symbol(desc, zone[1]);
    desc.querySelector("strong").textContent = name;
    const mod = row.querySelector(".ca-bonus");
    const source = desc.querySelector("small");
    source.textContent = mod.dataset.sources || (zone ? tr(zone[2]) : "");
    if (mod.dataset.tooltip) source.dataset.tooltip = mod.dataset.tooltip;
    else delete source.dataset.tooltip;
    const stat = row.querySelector(".ca-name small");
    const base = row.querySelector(".ca-roll b").textContent;
    formula.replaceChildren();
    const terms = [
      [
        stat.querySelector("span").textContent,
        stat.querySelector("b").textContent,
      ],
      [tr("CPR.itemSheet.skill.level"), level],
      [
        tr("CPR.characterSheet.rightPane.skills.skillMod"),
        Math.abs(amount) + (mod.dataset.situational ? "*" : ""),
      ],
      [tr("CPR.characterSheet.rightPanke.skills.base"), base],
    ];
    terms.forEach(([label, value], index) => {
      if (index)
        formula.append(
          index === 3 ? "=" : index === 2 && amount < 0 ? "−" : "+",
        );
      const cell = doc.createElement("span");
      const caption = doc.createElement("small");
      const number = doc.createElement("b");
      caption.textContent = label;
      number.textContent = value;
      if (index === 2 && mod.dataset.tooltip)
        cell.dataset.tooltip = mod.dataset.tooltip;
      cell.append(caption, number);
      formula.append(cell);
    });
    const numericBase = Number(base);
    const total = Number.isFinite(numericBase)
      ? `1d10 ${numericBase < 0 ? "−" : "+"} ${Math.abs(numericBase)}`
      : "1d10";
    roll.querySelector("span").textContent = tr("CPR.rolls.roll") + " " + total;
    roll.disabled = false;
    roll.dataset.itemId = id;
    roll.dataset.rollTitle = row.querySelector(".ca-roll").dataset.rollTitle;
    roll.setAttribute(
      "aria-label",
      tr("CPR.rolls.roll") + " · " + name + " · " + total,
    );
  }

  function show(reset = true) {
    const { group, visible, chosen } = skillSelection(items, state);
    state.group = group;
    const searching = !!normalize(search.value);
    const pinned = state.mode === "pinned";
    const all = state.mode === "all";
    const current = zones.findIndex(([key]) => key === group);
    const active = zones[current] ?? zones[0];
    const category = tr("CPR.itemSheet.skills.category");
    for (const btn of controls)
      btn.setAttribute("aria-pressed", String(btn.dataset.mode === state.mode));
    for (const btn of nodes.children) {
      btn.setAttribute(
        "aria-pressed",
        String(
          !searching &&
            !pinned &&
            btn.dataset.group === (all ? chosen?.group : group),
        ),
      );
    }
    title.querySelectorAll("svg").forEach((s) => s.remove());
    title.querySelector("small").textContent =
      searching || pinned || all
        ? visible.length + " / " + items.length
        : category +
          " " +
          String(current + 1).padStart(2, "0") +
          " / " +
          String(zones.length).padStart(2, "0");
    title.querySelector("strong").textContent = searching
      ? search.placeholder
      : pinned
        ? tr("CPR.nexus.pin")
        : all
          ? tr("CPR.characterSheet.rightPane.skills.title")
          : tr(active[2]);
    const key = searching
      ? "search"
      : pinned
        ? "star"
        : all
          ? "aim"
          : active[1];
    symbol(title, key);
    symbol(title, key).classList.add("ca-ghost");
    const showing = new Set(visible);
    for (const item of items) item.row.hidden = !showing.has(item);
    find(".ca-empty").hidden = !!visible.length;
    choose(chosen);
    if (reset) {
      state.scroll = 0;
      scroll.scrollTop = 0;
    }
  }

  const resetMode = (mode) => {
    state.mode = mode;
    state.query = search.value = "";
    show();
  };
  nodes.replaceChildren();
  for (const [key, shape, label] of zones) {
    const button = doc.createElement("button");
    button.type = "button";
    button.dataset.group = key;
    const tile = doc.createElement("span");
    symbol(tile, shape);
    const name = doc.createElement("span");
    name.textContent = tr(label);
    button.append(tile, name);
    button.onclick = () => {
      state.group = key;
      resetMode("group");
    };
    nodes.append(button);
  }
  for (const item of items) {
    const more = item.row.querySelector(".ca-options-btn");
    if (more)
      more.onclick = () => {
        const edit = item.row.querySelector(".ca-edit");
        edit.hidden = !edit.hidden;
        more.setAttribute("aria-expanded", String(!edit.hidden));
        if (!edit.hidden) edit.scrollIntoView({ block: "nearest" });
      };
    item.row.querySelector(".ca-name").onclick = () => choose(item);
    item.row.querySelector(".ca-roll").addEventListener("click", () => {
      if (!item.row.hidden && panel.closest('[data-play-tab="skills"]'))
        choose(item);
    });
  }
  state.mode ??= items.length <= 8 ? "all" : "group";
  search.value = state.query ?? "";
  search.oninput = () => {
    state.query = search.value;
    show();
  };
  for (const btn of controls) btn.onclick = () => resetMode(btn.dataset.mode);
  scroll.onscroll = () => {
    if (scroll.clientHeight) state.scroll = scroll.scrollTop;
  };
  show(false);
  return {
    setActive(active) {
      highlightStat(
        active ? items.find((item) => item.id === state.id)?.stat : null,
      );
      if (active) scroll.scrollTop = state.scroll ?? 0;
    },
  };
}
