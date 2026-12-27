// Sheet-local presentation state. No actor flags or world migrations.
const states = new WeakMap();
const label = (key) => game.i18n.localize("CPR.characterSheet.ext." + key);
function button(parent, text, cls, icon) {
  const b = parent.ownerDocument.createElement("button");
  b.type = "button";
  b.className = cls;
  b.setAttribute("aria-label", text);
  if (icon) {
    const i = parent.ownerDocument.createElement("i");
    i.className = "fa-solid fa-" + icon;
    i.setAttribute("aria-hidden", "true");
    b.append(i);
    b.dataset.tooltip = text;
  } else b.textContent = text;
  parent.append(b);
  return b;
}

export function injuryRegion(item) {
  // RED only records head/body. Use the original compendium art for named limb injuries.
  const source = [
    item.img?.split("/").pop(),
    item.flags?.babele?.originalName,
    item.name,
  ]
    .join(" ")
    .toLowerCase();
  if (item.system?.location === "head") return "head";
  if (
    /(?:^|[ _-])(arm|hand|fingers?)(?:[ ._-]|$)|рук[аиуе]|кист[ьи]|пальц|предплеч/.test(
      source,
    )
  )
    return "arms";
  if (
    /(?:^|[ _-])(leg|foot)(?:[ ._-]|$)|ног[аиуе]|голен|бедр|стоп[аыу]/.test(
      source,
    )
  )
    return "legs";
  return "torso";
}

export function getShortcuts(actor, cp) {
  const list = [];
  for (const item of actor.system.weapons?.equipped ?? []) {
    list.push({
      kind: "weapon",
      name: item.name,
      data: { itemId: item.id, rollType: "attack" },
    });
  }
  for (const item of [
    ...(actor.itemTypes.drug ?? []),
    ...(actor.itemTypes.gear ?? []),
  ]) {
    const sys = item.system;
    const immuno =
      cp.is2077 &&
      /immunoblocker|иммуноблокатор/i.test(
        [item.flags?.babele?.originalName, item.name].join(" "),
      );
    if (!["equipped", "carried"].includes(sys.equipped) || !(sys.amount > 0))
      continue;
    const consumable =
      /patch|dose|bandage|[а-я]*пластыр|доз[аы]|бинт|инъекц/i.test(item.name);
    if (item.type === "gear" && !immuno && !consumable && sys.amount === 1)
      continue;
    list.push({
      kind: immuno ? "immuno" : item.type === "drug" ? "drug" : "supply",
      name: item.name + " ×" + sys.amount,
      data: { itemId: item.id },
    });
  }
  const deck = actor.hasItemTypeEquipped?.("cyberdeck")
    ? actor.getEquippedCyberdeck()
    : null;
  if (deck) {
    for (const p of deck.system.installedPrograms ?? []) {
      if (!p?.system) continue;
      const toggle = ["booster", "defender", "blackice"].includes(
        p.system.class,
      );
      list.push({
        kind: "program",
        name: (toggle ? (p.system.isRezzed ? "− " : "+ ") : "") + p.name,
        data: {
          rollType: "cyberdeckProgram",
          cyberdeckId: deck.id,
          programId: p.id,
          executionType: toggle ? (p.system.isRezzed ? "derez" : "rez") : "atk",
        },
      });
    }
    if (cp.is2077 && cp.isNetrunner && cp.neuroport.canQuickhack)
      for (const q of cp.neuroport.quickhacks.filter((h) => h.unlocked)) {
        list.push({
          kind: "script",
          name: game.i18n.localize(q.nameKey),
          data: { quickhackId: q.id },
        });
      }
  }
  return list;
}

function quickBar(sheet, root, state, cp, actions) {
  const toggle = root.querySelector("[data-quick]");
  if (!sheet.isEditable || !toggle) return;
  const bar = root.ownerDocument.createElement("div");
  bar.className = "cpr-shortcuts";
  const refresh = () => {
    toggle.setAttribute("aria-expanded", String(!!state.open));
    bar.hidden = !state.open;
  };
  refresh();
  toggle.onclick = () => {
    state.open = !state.open;
    refresh();
  };
  root.querySelector(".cpr-profile").append(bar);
  const icons = {
    weapon: "crosshairs",
    supply: "box",
    drug: "capsules",
    immuno: "syringe",
    program: "code",
    script: "bolt",
  };
  const entries = getShortcuts(sheet.actor, cp);
  if (!entries.length) bar.textContent = label("empty");
  for (const { kind, name, data } of entries) {
    const btn = button(bar, name, "cpr-shortcut");
    const icon = root.ownerDocument.createElement("i");
    icon.className = "fa-solid fa-" + icons[kind];
    btn.prepend(icon);
    Object.assign(btn.dataset, data);
    btn.addEventListener("click", async (event) => {
      if (!sheet.isEditable || btn.disabled) return;
      btn.disabled = true;
      try {
        if (kind === "weapon") await sheet._onRoll(event);
        else if (kind === "program") await actions.program(sheet, event);
        else if (kind === "script") await actions.hack(sheet, data.quickhackId);
        else if (kind === "immuno") await actions.immuno(sheet);
        else {
          const item = sheet.actor.items.get(data.itemId);
          if (!item || !(item.system.amount > 0)) return;
          if (kind === "drug") {
            await item.snort();
            return;
          }
          const content = root.ownerDocument.createElement("p");
          content.textContent = item.name + " −1";
          const confirm = await foundry.applications.api.DialogV2.confirm({
            window: { title: label("spend") },
            content: content.outerHTML,
            rejectClose: false,
          });
          if (
            confirm &&
            sheet.isEditable &&
            sheet.actor.items.get(item.id)?.system.amount > 0
          )
            await item.setItemAmount("-1");
        }
      } finally {
        btn.disabled = false;
      }
    });
  }
}

function exitKey(app, reset) {
  const el = app.element;
  if (!el || el.dataset.cprFocusBound) return;
  el.dataset.cprFocusBound = "1";
  el.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || app.manualDicePrompt || app.gmModalOpen)
        return;
      if (reset()) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    true,
  );
}

export function bindDeckScreen(app) {
  const el = app.element,
    anchor = el.querySelector(".window-header");
  if (!anchor || anchor.querySelector(".cpr-deck-expand")) return;
  const b = button(
    anchor,
    label("screen"),
    "header-control icon cpr-deck-expand",
    "expand",
  );
  anchor.querySelector('[data-action="close"]')?.before(b);
  const update = (on) => {
    el.classList.toggle("cpr-deck-wide", on);
    b.setAttribute("aria-pressed", String(on));
    b.firstChild.className = "fa-solid fa-" + (on ? "compress" : "expand");
    el.ownerDocument.defaultView.requestAnimationFrame(() =>
      app.duelCanvas?.resize(),
    );
  };
  b.onclick = () => update(!el.classList.contains("cpr-deck-wide"));
  exitKey(app, () => {
    if (!el.classList.contains("cpr-deck-wide")) return false;
    update(false);
    return true;
  });
}

export function bindCharacterExtensions(sheet, root, { cp2077 }, actions) {
  const state = states.get(sheet) ?? {};
  states.set(sheet, state);
  quickBar(sheet, root, state, cp2077, actions);
}
