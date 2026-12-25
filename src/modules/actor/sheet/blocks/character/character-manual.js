const label = (key) => game.i18n.localize("CPR.manual." + key);
const get = (obj, path) => path.split(".").reduce((o, key) => o?.[key], obj);

export function manualChanges(fields) {
  const update = {};
  const items = new Map();
  for (const { path, input, initial, item } of fields) {
    if (input.value === initial) continue;
    if (
      path.startsWith("flags.cyberpunk-red-core.manualDerived.") &&
      input.value === "" &&
      input.checkValidity()
    ) {
      update[path] = null;
      continue;
    }
    const value = input.type === "number" ? input.valueAsNumber : input.value;
    if (
      !input.checkValidity() ||
      (input.type === "number" && !Number.isSafeInteger(value)) ||
      (path === "name" && !value.trim())
    ) {
      input.focus();
      return null;
    }
    if (item) {
      if (!items.has(item.id)) items.set(item.id, { _id: item.id });
      items.get(item.id)[path] = value;
    } else update[path] = value;
  }
  return { update, items: Array.from(items.values()) };
}

export function bindManualEditor(sheet, panel) {
  const actor = sheet.actor;
  const open = panel.querySelector("[data-edit-character]");
  const editor = panel.querySelector(".cp-manual");
  if (!open || !editor || !actor.isOwner || !sheet.isEditable) return;
  const wizard = panel.querySelector("[data-open-wizard]");
  wizard.onclick = () => {
    if (actor.isOwner && sheet.isEditable)
      game.cpr.openCharacterWizard(actor, { resume: true });
  };
  const make = (parent, tag, text) => {
    const el = panel.ownerDocument.createElement(tag);
    if (text !== undefined) el.textContent = text;
    parent.append(el);
    return el;
  };
  function close() {
    editor.hidden = true;
    editor.replaceChildren();
    open.setAttribute("aria-expanded", "false");
    open.focus();
  }
  editor.onchange = (event) => event.stopPropagation();
  editor.oninput = (event) => event.stopPropagation();
  open.onclick = () => {
    if (!editor.hidden) return close();
    const fields = [];
    editor.hidden = false;
    open.setAttribute("aria-expanded", "true");
    const icon = (parent, name) => {
      const i = make(parent, "i");
      i.className = "fa-solid fa-" + name;
      i.setAttribute("aria-hidden", "true");
      return i;
    };
    const btn = (parent, name, text, action) => {
      const button = make(parent, "button");
      button.type = "button";
      if (name) icon(button, name);
      if (text) make(button, "span", text);
      button.onclick = action;
      return button;
    };
    const rail = make(editor, "aside");
    const portrait = make(rail, "div");
    portrait.className = "cm-portrait";
    const art = make(portrait, "img");
    art.alt = "";
    art.src = actor.img;
    art.className = actor.img?.includes("merc-holo") ? "cm-merc" : "";
    portrait.title = actor.name;
    const identity = make(portrait, "div");
    make(identity, "strong", actor.name);
    const roleLabel = (role) =>
      game.i18n.localize(Handlebars.helpers.cprGetLocalizedlNameKey(role));
    make(
      identity,
      "span",
      actor.itemTypes.role
        .map((role) => roleLabel(role) + " " + role.system.rank)
        .join(" / ") || game.i18n.localize("TYPES.Actor.character"),
    );
    const nav = make(rail, "nav");
    nav.setAttribute("aria-label", label("title"));
    const status = make(rail, "output");
    status.setAttribute("aria-live", "polite");
    const header = make(editor, "header");
    const title = make(header, "strong", label("title"));
    btn(header, "", label("cancel"), close);
    const save = btn(header, "check", label("save"));
    save.className = "cm-save";
    const tabs = new Map();
    const updateStatus = () => {
      const changed = fields.filter((f) => f.input.value !== f.initial);
      for (const [key, { button }] of tabs) {
        button.classList.toggle(
          "cm-pending",
          changed.some((f) => f.tab === key),
        );
      }
      status.classList.toggle("cm-dirty", !!changed.length);
      status.textContent = changed.length
        ? label("changed") + " " + changed.length
        : label("clean");
    };
    let scroll;
    let group;
    let tab;
    const select = (key) => {
      for (const [k, page] of tabs) {
        page.button.setAttribute("aria-pressed", String(k === key));
        page.body.hidden = k !== key;
      }
      title.textContent = label(key === "stats" ? "title" : key);
    };
    function page(key, glyph) {
      tab = key;
      const button = btn(nav, glyph, label(key), () => select(key));
      button.dataset.manualTab = key;
      scroll = make(editor, "div");
      scroll.className = "cm-page";
      scroll.dataset.manualPage = key;
      tabs.set(key, { button, body: scroll });
    }
    function section(key, type = "") {
      if (key) make(scroll, "h3", label(key));
      group = make(scroll, "section");
      group.className = type;
    }
    function field(path, text, min = 0, item = null, parent = null) {
      const row = parent ?? make(group, "label");
      if (!parent) make(row, "span", text);
      const input = make(row, min === "html" ? "textarea" : "input");
      input.setAttribute("aria-label", text);
      if (min === "html") row.className = "wide";
      else if (min === "text") input.type = "text";
      else {
        input.type = "number";
        input.step = "1";
        if (min !== null) input.min = String(min);
      }
      input.required = input.type === "number" || path === "name";
      const doc = item ?? actor;
      input.value = get(doc._source, path) ?? get(doc, path) ?? "";
      input.dataset.manualPath = path;
      if (min === "html" && /^<p>[^<>]*<\/p>\s*$/i.test(input.value)) {
        const text = panel.ownerDocument.createElement("textarea");
        text.innerHTML = input.value.trim().slice(3, -4);
        input.value = text.value;
      }
      const initial = input.value;
      fields.push({ input, path, item, initial, tab });
      input.addEventListener("input", () => {
        input.classList.toggle("cm-edited", initial !== input.value);
        updateStatus();
      });
      input.addEventListener("focus", () => {
        if (input.type === "number") input.select();
      });
      return input;
    }
    page("stats", "sliders");
    make(scroll, "p", label("hint"));
    section(null, "cm-stats");
    for (const [key, glyph] of [
      ["int", "brain"],
      ["ref", "bolt"],
      ["dex", "person-running"],
      ["tech", "screwdriver-wrench"],
      ["cool", "masks-theater"],
      ["will", "shield-halved"],
      ["move", "angles-right"],
      ["body", "dumbbell"],
    ]) {
      const row = make(group, "div");
      row.className = "cm-stat";
      icon(row, glyph);
      const name = make(row, "div");
      make(name, "span", label(key));
      const bar = make(name, "div");
      bar.className = "cm-bar";
      const controls = make(row, "div");
      controls.className = "cm-stepper";
      function step(delta) {
        const value = Number.isFinite(input.valueAsNumber)
          ? input.valueAsNumber
          : 0;
        input.value = String(Math.max(0, value + delta));
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
      const minus = btn(controls, "minus", "", () => step(-1));
      minus.setAttribute("aria-label", label("less") + " · " + label(key));
      const input = field(
        "system.stats." + key + ".value",
        label(key),
        0,
        null,
        controls,
      );
      const plus = btn(controls, "plus", "", () => step(1));
      plus.setAttribute("aria-label", label("more") + " · " + label(key));
      const draw = () => {
        const value = input.valueAsNumber || 0;
        bar.style.setProperty(
          "--fill",
          Math.max(0, Math.min(100, value * 10)) + "%",
        );
        minus.disabled = value <= 0;
      };
      input.addEventListener("input", draw);
      draw();
    }
    section("condition", "cm-pairs");
    for (const [key, glyph, path, min] of [
      ["hp", "heart-pulse", "derivedStats", 0],
      ["humanity", "fingerprint", "derivedStats", -100],
      ["luck", "dice", "stats", 0],
      ["emp", "people-arrows", "stats", -10],
    ]) {
      const row = make(group, "div");
      row.className = "cm-pair cm-" + key;
      icon(row, glyph);
      make(row, "span", label(key));
      const values = make(row, "div");
      const prefix = "system." + path + "." + key + ".";
      const input = field(prefix + "value", label(key), min, null, values);
      make(values, "span", "/");
      const max = field(prefix + "max", label(key + "Max"), 0, null, values);
      max.title = label(key + "Max");
      const bar = make(row, "div");
      bar.className = "cm-bar";
      const draw = () =>
        bar.style.setProperty(
          "--fill",
          Math.min(
            100,
            Math.max(
              0,
              ((input.valueAsNumber || 0) * 100) /
                Math.max(1, max.valueAsNumber || 0),
            ),
          ) + "%",
        );
      for (const el of [input, max]) el.addEventListener("input", draw);
      draw();
    }
    page("resources", "wallet");
    section("funds");
    for (const key of ["wealth", "improvementPoints", "reputation"]) {
      field("system." + key + ".value", label(key), null);
    }
    section("defense", "cm-defense");
    field("system.derivedStats.deathSave.penalty", label("death"));

    for (const loc of ["head", "body"]) {
      const slot = loc === "head" ? "currentArmorHead" : "currentArmorBody";
      const armor = actor.items.get(actor.system.externalData[slot].id);
      if (!armor?.system?.[loc + "Location"]) continue;
      field("system." + loc + "Location.sp", label(loc + "Sp"), 0, armor);
      field(
        "system." + loc + "Location.ablation",
        label(loc + "Loss"),
        0,
        armor,
      );
    }
    section("derived");
    make(scroll, "p", label("derivedHint"));
    for (const key of ["walk", "run", "seriouslyWounded"]) {
      const value = actor.system.derivedStats[key];
      const input = field(
        "flags.cyberpunk-red-core.manualDerived." + key,
        label(key),
      );
      input.required = false;
      input.placeholder = label("automatic") + " · " + (value?.value ?? value);
    }
    page("profile", "id-card");
    section("identity");
    field("name", label("name"), "text");
    for (const role of actor.itemTypes.role)
      field(
        "system.rank",
        label("rank") +
          " · " +
          game.i18n.localize(Handlebars.helpers.cprGetLocalizedlNameKey(role)),
        0,
        role,
      );
    section("living", "cm-living");
    for (const k of ["housing", "lifeStyle", "traumaTeam", "extras"]) {
      if (!actor._source.system.lifestyle[k]) continue;
      field(
        "system.lifestyle." + k + ".description",
        label(k + "Desc"),
        "text",
      );
      field("system.lifestyle." + k + ".cost", label(k));
    }
    section("personal", "cm-personal");
    field("system.lifestyle.fashion.desription", label("fashion"), "text");
    field("system.information.alias", label("alias"), "text");
    for (const k of ["description", "history", "notes"])
      field("system.information." + k, label(k), "html");
    page("lifepath", "route");
    for (const [heading, keys] of [
      [
        "roots",
        [
          "culturalOrigin",
          "languages",
          "familyBackground",
          "childhoodEnvironment",
          "familyCrisis",
          "roleLifepath",
        ],
      ],
      [
        "character",
        [
          "personality",
          "aboutPeople",
          "valueMost",
          "lifeGoals",
          "hairStyle",
          "clothingStyle",
          "affectations",
          "valuedPossession",
        ],
      ],
      ["people", ["valuedPerson", "friends", "enemies", "tragicLoveAffairs"]],
    ]) {
      section(heading, "cm-stories");
      for (const key of keys)
        field("system.lifepath." + key, label(key), "html");
    }
    select("stats");
    updateStatus();
    save.onclick = async () => {
      const bad = fields.find(
        (f) =>
          !f.input.checkValidity() ||
          (f.path === "name" && !f.input.value.trim()),
      );
      if (bad) select(bad.tab);
      if (!actor.isOwner || !sheet.isEditable || save.disabled) return;
      const changes = manualChanges(fields);
      if (!changes) return ui.notifications.warn(label("invalid"));
      const { update, items } = changes;
      for (const key of ["hp", "humanity"]) {
        const path = "system.derivedStats." + key;
        const resource = actor.system.derivedStats[key];
        if (
          (update[path + ".value"] ?? resource.value) >
          (update[path + ".max"] ?? resource.max)
        ) {
          select("stats");
          return ui.notifications.warn(label("limit"));
        }
      }
      save.disabled = true;
      try {
        if (items.length) update.items = items;
        if (Object.keys(update).length) await actor.update(update);
        close();
      } catch (error) {
        save.disabled = false;
        ui.notifications.error(error.message);
      }
    };
    editor.onkeydown = (event) => {
      if (
        event.key === "Escape" ||
        (event.key === "Enter" && event.target.tagName === "INPUT")
      ) {
        event.preventDefault();
        event.stopPropagation();
        if (event.key === "Escape") close();
        else save.click();
      }
    };
    title.tabIndex = -1;
    title.focus({ preventScroll: true });
  };
}
