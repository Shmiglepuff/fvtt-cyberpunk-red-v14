import SystemUtils from "../../../../utils/cpr-systemUtils.js";

const tr = (key) => SystemUtils.Localize("CPR." + key);
const uiText = (key) => tr("play." + key);

function add(parent, tag, className, value) {
  const el = parent.ownerDocument.createElement(tag);
  if (className) el.className = className;
  if (value !== undefined) el.textContent = value;
  parent.append(el);
  return el;
}

function action(parent, title, fn, cls) {
  const b = add(parent, "button", cls, title);
  b.type = "button";
  b.onclick = fn;
  return b;
}

function thumb(parent, src) {
  if (!src) return;
  const img = add(parent, "img");
  img.alt = "";
  img.src = src;
}

export function weaponState(weapons, selectedId) {
  const equipped = weapons.filter((w) => w.filled);
  const index = Math.max(
    0,
    equipped.findIndex((w) => w.id === selectedId),
  );
  const gun = equipped[index];
  return {
    equipped,
    gun,
    next: equipped.length > 1 ? equipped[(index + 1) % equipped.length] : null,
    empty: !!(
      gun?.isRanged &&
      gun.ammoMax > 0 &&
      (!gun.hasAmmoLoaded || gun.ammoValue <= 0)
    ),
    reload: !!(gun?.isRanged && gun.ammoValue < gun.ammoMax),
  };
}

// Forward to the actual skill row so the roll uses the same item and modifiers
// even when the skill list is filtered or the category is collapsed.
export function drawBattleSkills(panel) {
  const grid = panel.querySelector(".cpr-battle-skills");
  grid.replaceChildren();
  for (const [skill, icon] of [
    ["evasion", "person-running"],
    ["brawling", "hand-fist"],
    ["athletics", "person-hiking"],
    ["perception", "eye"],
    ["stealth", "user-ninja"],
    ["firstAid", "kit-medical"],
  ]) {
    const row = panel.querySelector(
      `.ca-row[data-skill-key="CPR.global.itemType.skill.${skill}"]`,
    );
    if (!row) continue;
    const roll = row.querySelector(".ca-roll");
    const button = action(grid, undefined, () => roll.click());
    button.title = roll.getAttribute("aria-label");
    add(button, "i", "fa-solid fa-" + icon);
    add(button, "span", "", row.querySelector(".ca-name b").textContent);
    add(button, "b", "", roll.querySelector("b").textContent);
  }
  grid.parentElement.hidden = !grid.childElementCount;
}

// Keep the quick bar, the wardrobe and combat on the same per-sheet selection.
// All document changes are delegated to the system's native item and sheet APIs.
export function drawWeapon(sheet, panel, state, gear, update) {
  const box = panel.querySelector(".cp-weapon");
  const list = panel.querySelector(".cpr-play-weapons");
  const selected = panel.querySelector(".cpr-play-selected");
  const { equipped, gun, next, empty, reload } = weaponState(
    gear.weapons,
    state.weapon,
  );
  for (const area of [box, list, selected]) area.replaceChildren();
  panel.querySelector(".cpr-play-count").textContent = String(equipped.length);
  const picker = panel.querySelector('[data-equip="weapon"]');
  picker.hidden = !gun;
  if (equipped.length >= 5) {
    picker.dataset.replace = gun.id;
    picker.textContent = uiText("switchWeapon");
  }
  const quality = (w) => {
    const item = sheet.actor.items.get(w.id);
    if (item?.type === "cyberware")
      return game.i18n.localize("TYPES.Item.cyberware");
    if (item?.system.quality === "excellent") return uiText("attackQuality");
    if (item?.system.quality === "poor") return uiText("poor");
    return game.i18n.localize(w.weaponTypeKey);
  };
  const select = (id) => {
    state.weapon = id;
    update();
    drawWeapon(sheet, panel, state, gear, update);
  };
  if (!gun) {
    const choose = () => picker.click();
    const label = tr("characterSheet.inventory.weaponsTitle");
    action(box, label + " +", choose, "cpr-play-equip");
    const emptySlot = action(list, undefined, choose, "cpr-play-equip");
    add(emptySlot, "i", "fa-solid fa-plus");
    add(
      emptySlot,
      "span",
      "",
      tr("dialog.common.select") +
        " " +
        tr("characterSheet.bottomPane.fight.weapons").toLocaleLowerCase(
          game.i18n.lang,
        ),
    );
    return;
  }
  for (const w of equipped) {
    const row = action(list, undefined, () => select(w.id), "cpr-play-gun");
    row.setAttribute("aria-pressed", String(w === gun));
    row.dataset.weapon = w.id;
    thumb(row, w.img);
    const main = add(row, "span", "cpr-play-gun-title");
    add(main, "b", "", w.name);
    add(
      main,
      "small",
      "",
      quality(w) + " · " + tr("itemSheet.weapon.rof") + " " + w.rof,
    );
    add(row, "span", "cpr-play-dice", w.damage);
  }
  const doc = sheet.actor.items.get(gun.id);
  const itemView = () => doc?.sheet.render({ force: true });
  const native = panel
    .closest(".actor-sheet")
    .querySelector(`.weapon-grid[data-item-id="${gun.id}"]`);
  const choice = action(box, undefined, itemView, "cp-equipped");
  thumb(choice, gun.img);
  const caption = add(choice, "span", "cpr-play-caption");
  add(caption, "b", "", gun.name);
  add(caption, "small", "", quality(gun) + " · " + gun.damage);
  choice.title = gun.name;
  const count = gun.isRanged
    ? gun.ammoDisplay
    : tr("itemSheet.weapon.rof") + " " + gun.rof;
  add(
    choice,
    "small",
    empty ? "cpr-play-empty" : "",
    empty ? count + " " + tr("mookSheet.items.unloaded") : count,
  );
  const head = add(selected, "div", "cpr-play-line");
  const details = action(
    head,
    tr(
      "characterSheet.bottomPane.fight." + (gun.isRanged ? "ranged" : "melee"),
    ),
    itemView,
    "cpr-play-title",
  );
  details.title = gun.name;
  add(details, "i", "fa-solid fa-arrow-up-right-from-square");
  const status = empty ? tr("mookSheet.items.unloaded") + " · " + count : count;
  add(head, "strong", empty ? "cpr-play-empty" : "", status);
  if (gun.isRanged && gun.ammoMax > 0) {
    const track = add(selected, "div", "cpr-play-mag");
    track.style.setProperty("--cpr-play-slots", Math.min(gun.ammoMax, 50));
    add(track, "div").style.width =
      Math.min(100, Math.max(0, (100 * gun.ammoValue) / gun.ammoMax)) + "%";
    track.setAttribute("aria-hidden", "true");
  }
  selected.classList.toggle("is-empty", empty);
  const modes = add(selected, "div", "cpr-play-modes");
  for (const check of native?.querySelectorAll(".fire-checkbox") ?? []) {
    const title =
      check.closest("li")?.innerText.trim() ||
      check.closest("li")?.textContent.trim();
    const mode = action(modes, title || check.dataset.fireMode, () =>
      check.click(),
    );
    mode.setAttribute(
      "aria-pressed",
      String(!!check.querySelector(".fa-circle-dot")),
    );
  }
  const buttons = add(selected, "div", "cpr-play-commands");
  const ammoAction = (place, type) => {
    const loading = type === "reload";
    return action(
      place,
      tr("actorSheets.commonActions." + (loading ? "reload" : "changeAmmo")),
      async (event) => {
        if (!sheet.isEditable || !doc) return;
        const button = event.currentTarget;
        button.disabled = true;
        try {
          await (loading ? doc.reload() : doc.load());
        } finally {
          button.disabled = false;
        }
      },
      loading
        ? empty
          ? "cpr-play-primary"
          : "cpr-play-reload"
        : "cpr-play-ammo",
    );
  };
  const makeRoll = (place, type) => {
    const damage = type === "damage";
    if (damage && native && !native.querySelector('[data-roll-type="damage"]'))
      return;
    const caption = damage
      ? tr("global.generic.damage") + " " + gun.damage
      : tr("rolls.attack");
    const b = action(
      place,
      caption,
      (e) => sheet.isEditable && sheet._onRoll(e),
      !damage && place === buttons ? "cpr-play-primary" : "cpr-play-" + type,
    );
    b.dataset.rollType = type;
    b.dataset.itemId = gun.id;
    if (damage) b.dataset.damage = gun.damage;
  };
  for (const place of [buttons, box]) {
    if (reload) ammoAction(place, "reload");
    if (next && place === box) {
      const switcher = action(
        place,
        uiText("switchWeapon"),
        () => select(next.id),
        "cpr-play-next",
      );
      switcher.title = next.name;
    }
    if (!empty) makeRoll(place, "attack");
    if (place === buttons || !empty) makeRoll(place, "damage");
    if (place === buttons && gun.isRanged) ammoAction(place, "load");
  }
}

// A single effect can contain both conditional and unconditional modifiers.
export function countEffectStates(rows) {
  const ids = new Set(rows.map((row) => row.dataset.effectId));
  const inactive = new Set(
    rows
      .filter((row) => row.dataset.effectState === "inactive")
      .map((row) => row.dataset.effectId),
  );
  return {
    all: ids.size,
    inactive: inactive.size,
    active: ids.size - inactive.size,
  };
}

export function drawProfileEffects(root, panel, state, editable) {
  const dest = panel.querySelector(".cpr-play-effects");
  const source = root.querySelector(".cpr-effect-bank");
  if (!source || !dest) return;
  dest.replaceChildren();
  const rows = Array.from(source.querySelectorAll(".effect[data-effect-id]"));
  const counts = countEffectStates(rows);
  const header = add(dest, "div", "cpr-play-line");
  const title = add(
    header,
    "h2",
    "",
    tr("characterSheet.rightPane.effects.title"),
  );
  const chip = add(title, "i", "fa-solid fa-microchip");
  title.prepend(chip);
  add(
    header,
    "small",
    "",
    uiText("active") + " · " + counts.active + " / " + counts.all,
  );
  const filters = add(dest, "div", "cpr-play-filter");
  const info = add(dest, "p", "cpr-play-info");
  info.textContent = counts.active ? uiText("activeHint") : uiText("emptyHint");
  if (!counts.active && counts.all)
    add(info, "small", "", uiText("activation"));
  const list = add(dest, "div", "cpr-play-effect-list");
  const show = (filter) => {
    state.effectFilter = filter;
    for (const button of filters.children)
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.filter === filter),
      );
    list.replaceChildren();
    const rendered = new Map();
    for (const row of rows) {
      const disabled = row.dataset.effectState === "inactive";
      if (filter !== "all" && disabled !== (filter === "inactive")) continue;
      const mods = row.querySelectorAll(
        ".effect-item .text-pill,.cpr-unconfigured",
      );
      const existing = rendered.get(row.dataset.effectId);
      if (existing) {
        for (const entry of mods) existing.append(entry.cloneNode(true));
        continue;
      }
      const card = add(list, "div", "cpr-play-effect");
      card.dataset.state = row.dataset.effectState;
      const name =
        row.querySelector(".cpr-effect-title")?.textContent.trim() ?? "";
      const from = row.querySelector(".effect-source span")?.textContent.trim();
      thumb(card, row.querySelector(".effect-image")?.getAttribute("src"));
      const details = add(card, "div", "cpr-play-mods");
      add(details, "strong", "", name);
      if (from && from !== name) add(details, "small", "", from);
      rendered.set(row.dataset.effectId, details);
      for (const entry of mods) details.append(entry.cloneNode(true));
      const controls = add(card, "div", "cpr-play-controls");
      const use = row.querySelector(".effect-source small")?.textContent.trim();
      const toggle = row.querySelector('[data-action="toggle"]');
      const reason = disabled
        ? row.dataset.usage === "installed"
          ? uiText("installed")
          : row.dataset.usage === "equipped"
            ? uiText("equip")
            : use
        : row.dataset.effectState === "situational"
          ? tr("characterSheet.rightPane.effects.situational")
          : uiText("active");
      if (
        reason &&
        (!disabled || !toggle || row.dataset.suppressed === "true")
      ) {
        if (disabled) add(controls, "small", "", uiText("condition"));
        add(controls, "b", "cpr-play-condition", reason);
      }
      if (editable && toggle)
        action(
          controls,
          uiText(row.dataset.disabled === "true" ? "enable" : "disable"),
          () => toggle.click(),
          "cpr-play-toggle",
        );
      const tools = add(controls, "div", "cpr-play-tools");
      for (const a of row.querySelectorAll(
        ".cp-source,.effect-control:not([data-action=toggle])",
      )) {
        if (!editable && !a.classList.contains("cp-source")) continue;
        const b = action(tools, undefined, () => a.click());
        const description = a.getAttribute("aria-label") || a.dataset.tooltip;
        b.title = description;
        b.setAttribute("aria-label", description);
        const glyph = a.querySelector("i");
        if (glyph) b.append(glyph.cloneNode(true));
      }
    }
    if (!list.children.length)
      add(list, "p", "cpr-play-info", tr("characterSheet.wardrobe.noResults"));
  };
  for (const key of ["all", "active", "inactive"]) {
    action(
      filters,
      (key === "all" ? tr("characterSheet.hud.filterAll") : uiText(key)) +
        " · " +
        counts[key],
      () => show(key),
    ).dataset.filter = key;
  }
  const footer = add(dest, "div", "cpr-play-footer");
  if (!counts.active && counts.all)
    add(footer, "small", "", uiText("activeHint"));
  const create = source.querySelector('[data-action="create"]');
  if (editable && create)
    action(
      footer,
      "+ " + create.textContent.trim(),
      () => create.click(),
      "cpr-play-create",
    );
  show(state.effectFilter ?? "all");
}
