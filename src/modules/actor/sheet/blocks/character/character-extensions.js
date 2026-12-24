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

const points = {
  head: [50, 8],
  eyes: [43, 14],
  audio: [57, 14],
  arms: [23, 37],
  skin: [65, 26],
  torso: [50, 35],
  style: [36, 23],
  frame: [50, 49],
  legs: [59, 69],
};
function anatomy(root, actor, activated) {
  const figure = root.querySelector(".cpr-ripper-body-figure");
  if (!figure) return;
  const stage = figure.closest(".cpr-ripper-stage");
  if (!stage) return;
  const display = stage.querySelector(".cpr-ripper-telemetry-live");
  const zones = [...stage.querySelectorAll(".cpr-ripper-zone")];
  const injuries = actor.itemTypes.criticalInjury ?? [];
  const nodes = new Map();
  function highlight(zone) {
    for (const [z, dot] of nodes) {
      dot.classList.toggle("is-selected", z === zone);
      z.classList.toggle("is-hotspot-active", z === zone);
    }
    if (display) {
      display.textContent = zone
        ? nodes.get(zone).getAttribute("aria-label")
        : display.dataset.defaultText;
      display.classList.toggle("is-zone-locked", !!zone);
    }
  }
  for (const z of zones) {
    const key = z.dataset.hotspot;
    if (!points[key]) continue;
    const injuriesHere = injuries.filter((i) => injuryRegion(i) === key);
    const tiles = [...z.querySelectorAll(".cpr-ripper-tile.is-filled")];
    const names = tiles
      .map((t) => actor.items.get(t.dataset.itemId)?.name)
      .filter(Boolean);
    const text = [
      z.dataset.telemetry,
      ...names,
      ...injuriesHere.map((i) => "⚠ " + i.name),
    ].join(" · ");
    const dot = button(figure, text, "cpr-bio-point");
    dot.textContent = injuriesHere.length ? "!" : tiles.length ? "●" : "+";
    dot.style.left = points[key][0] + "%";
    dot.style.top = points[key][1] + "%";
    dot.classList.toggle("wired", !!tiles.length);
    dot.classList.toggle("hurt", !!injuriesHere.length);
    z.classList.toggle("cpr-injured", !!injuriesHere.length);
    if (tiles.some((t) => activated.has(t.dataset.itemId)))
      dot.classList.add("cpr-implant-pulse");
    nodes.set(z, dot);
    for (const el of [dot, z]) {
      el.addEventListener("mouseenter", () => highlight(z));
      el.addEventListener("focusin", () => highlight(z));
    }
    dot.addEventListener("click", () => {
      highlight(z);
      const old = stage.querySelector(".cpr-bio-detail");
      const same = old?.dataset.zone === key;
      old?.remove();
      if (same) return;
      const panel = figure.ownerDocument.createElement("div");
      panel.className = "cpr-bio-detail";
      panel.dataset.zone = key;
      const close = button(panel, label("close"), "cpr-bio-close", "xmark");
      close.onclick = () => {
        panel.remove();
        dot.focus();
      };
      const title = figure.ownerDocument.createElement("strong");
      title.textContent =
        z.querySelector(".cpr-ripper-zone-title")?.textContent ?? key;
      panel.append(title);
      for (const i of injuriesHere)
        button(panel, "⚠ " + i.name, "cpr-bio-injury").onclick = () =>
          i.sheet.render({ force: true });
      for (const t of tiles) {
        const item = actor.items.get(t.dataset.itemId);
        if (item)
          button(panel, item.name, "cpr-bio-item").onclick = () =>
            t.querySelector(".item-view")?.click();
      }
      const catalog = stage.parentElement.querySelector(
        ".cpr-ripper-open-catalog",
      );
      if (!tiles.length && !injuriesHere.length) {
        panel.append(
          figure.ownerDocument.createTextNode(
            game.i18n.localize("CPR.characterSheet.ripperdoc.zoneEmpty"),
          ),
        );
      }
      if (catalog)
        button(panel, label("catalog"), "cpr-bio-item").onclick = () =>
          catalog.click();
      figure.append(panel);
      close.focus();
    });
  }
  stage.addEventListener("mouseleave", () => highlight(null));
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
  const anchor = root.querySelector(".cpr-hud-breach-right");
  if (!sheet.isEditable || !anchor) return;
  const toggle = button(
    anchor,
    label("quick"),
    "cpr-hud-icon-btn cpr-shortcuts-toggle",
    "grip",
  );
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
  root.querySelector(".cpr-hud-header").append(bar);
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

export function bindCharacterExtensions(
  sheet,
  root,
  { hudData, cp2077, fightData },
  actions,
) {
  const state = states.get(sheet) ?? {};
  const actor = sheet.actor;
  const portrait = root.querySelector(".actor-details-image");
  const hp = hudData.hp;
  const critical =
    ["mortal", "serious"].includes(hp.state) || hudData.breach.critCount > 0;
  portrait?.classList.toggle("cpr-wounded", critical);
  portrait?.classList.toggle(
    "cpr-unstable",
    hudData.humanity.state === "critical",
  );
  if (hudData.humanity.state === "critical") {
    const tag = portrait?.querySelector(".cpr-hud-portrait-tag");
    if (tag) {
      tag.textContent = "⚠ EMP";
      tag.dataset.tooltip = game.i18n.localize(
        "CPR.characterSheet.hud.cyberpsychosisRisk",
      );
    }
  }
  const active = new Set(),
    activated = new Set();
  for (const item of actor.itemTypes.cyberware ?? []) {
    if (
      item.system.core ||
      !(item.system.isInstalled || item.system.isInstalledInActor)
    )
      continue;
    const tokens = [
      item.id,
      ...Array.from(item.effects ?? [])
        .filter((e) => !e.disabled && !e.isSuppressed)
        .map((e) => item.id + "/" + e.id),
    ];
    for (const token of tokens) {
      active.add(token);
      if (state.active && !state.active.has(token)) activated.add(item.id);
    }
  }
  if (state.hp > hp.value)
    root
      .querySelectorAll(
        ".actor-details-image,.actor-details-hp,.cpr-hud-status-chip",
      )
      .forEach((el) => el.classList.add("cpr-hit-pulse"));
  if (activated.size) {
    root
      .querySelector(".cpr-hud-portrait-tag")
      ?.classList.add("cpr-implant-pulse");
    root.querySelectorAll(".cpr-ripper-tile").forEach((t) => {
      if (activated.has(t.dataset.itemId)) t.classList.add("cpr-implant-pulse");
    });
  }
  state.hp = hp.value;
  state.active = active;
  states.set(sheet, state);
  anatomy(root, actor, activated);
  quickBar(sheet, root, state, cp2077, actions);
  // Shift retains the original within-window focus mode.
  const focusButtons = root.querySelectorAll(
    ".cpr-inv-focus-btn,.cpr-ripper-focus-btn",
  );
  if (!root.matches(".is-gear-focus,.is-ripper-focus")) state.localOnly = false;
  root.classList.toggle("cpr-local-only", !!state.localOnly);
  for (const btn of focusButtons) {
    btn.addEventListener(
      "click",
      (event) => {
        state.localOnly =
          event.shiftKey && btn.getAttribute("aria-pressed") !== "true";
        root.classList.toggle("cpr-local-only", state.localOnly);
      },
      true,
    );
  }
  const isNet = fightData.fightState === "Netspace";
  const nav = root.querySelector(".cpr-hud-breach-right");
  if (!isNet) state.net = false;
  const net =
    isNet && nav
      ? button(nav, label("net"), "cpr-hud-icon-btn cpr-net-expand", "expand")
      : null;
  const setNet = (on) => {
    state.net = on;
    root.classList.toggle("is-net-focus", on);
    if (net) {
      net.setAttribute("aria-pressed", String(on));
      net.firstChild.className = "fa-solid fa-" + (on ? "compress" : "expand");
    }
  };
  setNet(!!state.net);
  if (net)
    net.onclick = () => {
      if (!state.net) {
        root
          .querySelector(
            ".cpr-ripper-focus-btn.is-active,.cpr-inv-focus-btn.is-active",
          )
          ?.click();
        root.querySelector('.navtabs-bottom a[data-tab="fight"]')?.click();
      }
      setNet(!state.net);
    };
  root.addEventListener(
    "click",
    (event) => {
      const tab = event.target.closest(
        ".navtabs-bottom [data-tab],.navtabs-right [data-tab]",
      );
      if (!tab) return;
      const bottom = tab.closest(".navtabs-bottom");
      if (bottom && tab.dataset.tab !== "fight") setNet(false);
      const target = root.querySelector(
        bottom ? ".bottom-content-section" : ".right-content-section",
      );
      if (
        !root.classList.contains("cpr-fx-off") &&
        !root.ownerDocument.defaultView.matchMedia(
          "(prefers-reduced-motion: reduce)",
        ).matches
      )
        target?.animate(
          [
            { opacity: 0.72, transform: "translateY(0.15rem)" },
            { opacity: 1, transform: "none" },
          ],
          { duration: 145, easing: "ease-out" },
        );
    },
    true,
  );
  exitKey(sheet, () => {
    const current = sheet.element.querySelector(".actor-sheet.character");
    const close =
      current?.querySelector(".cyberware-tab.active .cpr-bio-close") ??
      current?.querySelector(
        ".cpr-net-expand[aria-pressed=true],.cpr-inv-focus-btn.is-active,.cpr-ripper-focus-btn.is-active",
      );
    close?.click();
    return !!close;
  });
}
