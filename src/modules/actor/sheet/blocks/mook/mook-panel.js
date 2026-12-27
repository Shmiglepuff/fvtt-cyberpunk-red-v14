import CPR from "../../../../system/config.js";
import SystemUtils from "../../../../utils/cpr-systemUtils.js";
import { setWoundState } from "../../../blocks/actor-derived-stats.js";
import {
  updateCharacterItemAmount,
  updateCharacterSkill,
} from "../character/character-inline-edits.js";
import {
  adjustCharacterHp,
  rollCharacterInitiative,
} from "../character/character-hud.js";
import {
  installUninstallCyberwareAction,
  setItemEquipState,
  repairCharacterArmor,
} from "../character/character-equipment.js";

const tr = (key) => SystemUtils.Localize(key);
const norm = (s) =>
  String(s ?? "")
    .toLowerCase()
    .trim()
    .replaceAll("ё", "е");
const types = [
  "weapon",
  "ammo",
  "armor",
  "gear",
  "drug",
  "clothing",
  "cyberdeck",
  "program",
  "itemUpgrade",
  "vehicle",
  "netarch",
  "role",
];
const actions = ["owned", "carried", "equipped"];
const nameOf = (item) => {
  const slug = SystemUtils.slugify(
    item.flags?.babele?.originalName || item.name,
  );
  const key = `CPR.global.itemType.skill.${slug}`;
  return game.i18n.has(key) ? tr(key) : item.name;
};

function keyNames(item) {
  return [item.name, item.flags?.babele?.originalName, nameOf(item)]
    .filter(Boolean)
    .map(norm);
}

// Some imported actors have only trained skills, others have no skill items.
// A catalog row has no embedded ID and never writes to the compendium.
async function availableSkills(actor) {
  const owned = actor.itemTypes.skill;
  const known = new Set(owned.flatMap(keyNames));
  const pack = game.packs.get(`${game.system.id}.internal_skills`);
  if (!pack?.testUserPermission(game.user, "OBSERVER")) return [];
  const catalog = await SystemUtils.GetCoreSkills();
  return catalog.filter((item) => {
    const keys = keyNames(item);
    if (keys.some((key) => known.has(key))) return false;
    for (const key of keys) known.add(key);
    return true;
  });
}

function collectItems(actor, chrome) {
  const groups = new Map();
  for (const item of actor.items) {
    const { system: s, type } = item;
    if (
      chrome !== (type === "cyberware") ||
      type === "skill" ||
      type === "criticalInjury" ||
      (chrome && s.core)
    )
      continue;
    const key = chrome ? s.type : type;
    const label = chrome
      ? `CPR.global.cyberwareType.${key === "neuralWare" ? "neuralware" : key}`
      : CPR.objectTypes[type] || `TYPES.Item.${type}`;
    if (!groups.has(key))
      groups.set(key, {
        key,
        label: game.i18n.has(label) ? tr(label) : tr(`TYPES.Item.${type}`),
        items: [],
      });
    const parent = actor.items.get(s.installedIn?.[0]);
    groups.get(key).items.push({
      item,
      parent: parent && !parent.system.core ? parent.name : "",
      stackable: SystemUtils.hasMixin(type, "stackable"),
      equippable: !chrome && !s.isInstalled && actions.includes(s.equipped),
      weapon: type === "weapon",
      armor: type === "armor",
      drug: type === "drug",
      deck: type === "cyberdeck",
      upgrade: type === "itemUpgrade" || type === "program",
      role: type === "role",
      removable: !s.isInstalled,
    });
  }
  const result = [...groups.values()];
  if (!chrome)
    result.sort((a, b) => types.indexOf(a.key) - types.indexOf(b.key));
  for (const group of result)
    group.items.sort(
      (a, b) =>
        Number(b.item.system.isInstalled === true) -
          Number(a.item.system.isInstalled === true) ||
        a.item.name.localeCompare(b.item.name, game.i18n.lang),
    );
  return result;
}

export async function prepareMookPanel(actor, context) {
  const info = actor.system.information;
  const enrich = (key) =>
    foundry.applications.ux.TextEditor.implementation.enrichHTML(
      info[key] || "",
      { relativeTo: actor, secrets: actor.isOwner },
    );
  const [missing, description, history, alias] = await Promise.all([
    context.editable ? availableSkills(actor) : [],
    enrich("description"),
    enrich("history"),
    enrich("alias"),
  ]);
  const owned = actor.itemTypes.skill;
  const skillRows = [...owned, ...missing].map((item, i) => ({
    item,
    name: nameOf(item),
    owned: i < owned.length,
    level: i < owned.length ? item.system.level : 0,
    base: actor.system.stats[item.system.stat]?.value ?? 0,
    category:
      CPR.skillCategories[item.system.category] || "CPR.global.generic.skill",
  }));
  const categories = Object.keys(CPR.skillCategories);
  skillRows.sort(
    (a, b) =>
      categories.indexOf(a.item.system.category) -
        categories.indexOf(b.item.system.category) ||
      a.name.localeCompare(b.name, game.i18n.lang),
  );
  const gear = collectItems(actor, false);
  const chrome = collectItems(actor, true);
  const stats = Object.entries(actor.system.stats).map(([key, stat]) => {
    const value = actor._source.system.stats[key].value;
    return {
      key,
      value,
      min: key === "emp" ? -10 : 0,
      actual: stat.value,
      modified: value !== stat.value,
    };
  });
  const active = actor.system.externalData;
  // Compendium entries can be missing the derived wound label.
  const { hp, seriouslyWounded, currentWoundState } = actor.system.derivedStats;
  const derivedStats = { hp, seriouslyWounded, currentWoundState };
  if (!CPR.woundState[currentWoundState]) {
    setWoundState({ system: { derivedStats } });
  }
  return {
    woundState: derivedStats.currentWoundState,
    stats,
    skillRows,
    gear,
    chrome,
    categories: Object.entries(CPR.skillCategories).map(([key, label]) => ({
      key,
      label: tr(label),
    })),
    hasSkills: owned.length > 0,
    trained: owned.filter((s) => s.system.level > 0).length,
    editors: [
      { field: "alias", label: "CPR.manual.alias", content: alias },
      {
        field: "description",
        label: "CPR.manual.description",
        content: description,
      },
      { field: "history", label: "CPR.manual.history", content: history },
      {
        field: "notes",
        label: "CPR.global.generic.notes",
        content: context.enrichedHTML.systemInformationNotes,
      },
    ].map((editor) => ({
      ...editor,
      path: `system.information.${editor.field}`,
    })),
    gearCount: gear.reduce((n, g) => n + g.items.length, 0),
    chromeCount: chrome.reduce((n, g) => n + g.items.length, 0),
    body: active.currentArmorBody?.value ?? 0,
    head: active.currentArmorHead?.value ?? 0,
    resources: ["hp", "humanity"].map((key) => ({
      key,
      label: `CPR.manual.${key}`,
      ...actor.system.derivedStats[key],
      min: key === "hp" ? 0 : -100,
    })),
    createTypes: types
      .filter((key) => actor.itemTypes[key])
      .map((key) => ({ key, label: tr(`TYPES.Item.${key}`) })),
    canCreate:
      context.editable &&
      (game.user.isGM ||
        game.settings.get(game.system.id, "playersCreateInventory")),
  };
}

function bindIndex(panel, filter) {
  const list = panel.querySelector(".nc-list");
  const input = panel.querySelector("[data-npc-search]");
  const category = panel.querySelector("[data-npc-group]");
  const toggle = panel.querySelector("[data-npc-filter]");
  const groups = Array.from(
    panel.querySelectorAll("[data-npc-section]"),
    (el) => ({
      el,
      rows: Array.from(el.querySelectorAll("[data-npc-row]"), (row) => ({
        row,
        text: norm(row.querySelector(".nc-title").textContent),
        key: row.dataset.npcRow,
      })),
    }),
  );
  const apply = () => {
    let shown = 0;
    const query = norm(filter.query);
    for (const { el, rows } of groups) {
      let count = 0;
      for (const { row, text, key } of rows) {
        row.hidden = Boolean(
          (filter.group && filter.group !== key) ||
          (filter.active && !row.hasAttribute("data-active")) ||
          !text.includes(query),
        );
        if (!row.hidden) count++;
      }
      el.hidden = !count;
      shown += count;
    }
    panel.querySelector(".nc-none").hidden = shown > 0;
    panel.querySelector(".nc-count").textContent = shown;
    toggle.setAttribute("aria-pressed", String(filter.active));
  };
  input.value = filter.query;
  category.value = filter.group;
  if (category.selectedIndex < 0) {
    filter.group = "";
    category.value = "";
  }
  input.addEventListener("input", () => {
    filter.query = input.value;
    list.scrollTop = 0;
    apply();
  });
  input.addEventListener("change", (e) => e.stopPropagation());
  category.addEventListener("change", (e) => {
    e.stopPropagation();
    filter.group = category.value;
    list.scrollTop = 0;
    apply();
  });
  toggle.onclick = () => {
    filter.active = !filter.active;
    list.scrollTop = 0;
    apply();
  };
  apply();
}

export function bindMookPanel(sheet, root) {
  const actor = sheet.actor;
  const state = (sheet.npcView ??= { page: "skills", filters: {} });
  const panels = root.querySelectorAll("[data-npc-panel]");
  const tabs = root.querySelectorAll("[data-npc-tab]");
  const show = (key) => {
    state.page = key;
    for (const panel of panels) panel.hidden = panel.dataset.npcPanel !== key;
    for (const button of tabs)
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.npcTab === key),
      );
  };
  for (const tab of tabs) tab.onclick = () => show(tab.dataset.npcTab);
  for (const panel of panels) {
    if (!panel.querySelector("[data-npc-search]")) continue;
    const filter = (state.filters[panel.dataset.npcPanel] ??= {
      query: "",
      group: "",
      active: false,
    });
    bindIndex(panel, filter);
  }
  show(state.page);
  if (!sheet.isEditable) return;
  // Foundry v14's toolbar refocuses a toggled editor after save destroys
  // its view. Use the element's save action directly for rich text only.
  root.querySelector(".nc-notes").addEventListener(
    "click",
    (event) => {
      const button = event.target.closest('button[data-action="save"]');
      const editor = button?.closest("prose-mirror.active");
      if (
        !editor ||
        editor.querySelector(".source-editor") ||
        !sheet.isEditable
      )
        return;
      event.preventDefault();
      event.stopPropagation();
      editor.save();
    },
    true,
  );
  const on = (selector, action, callback) =>
    sheet._on(
      selector,
      action,
      async (event) => {
        event.stopPropagation();
        if (!sheet.isEditable) return;
        const el = event.currentTarget;
        if (el.dataset.saving) return;
        if (action === "change" && !el.reportValidity()) return;
        el.dataset.saving = "1";
        try {
          await callback(event, el);
        } catch (error) {
          ui.notifications.error(error.message);
          sheet.render();
        } finally {
          delete el.dataset.saving;
        }
      },
      root,
    );
  on("[data-npc-name]", "change", async (_, el) => {
    const name = el.value.trim();
    if (!name || name === actor.name) {
      el.value = actor.name;
      return;
    }
    if (actor.isToken && sheet.token) await sheet.token.update({ name });
    await actor.update({ name });
  });
  on("[data-npc-init]", "click", (event) =>
    rollCharacterInitiative(sheet, event),
  );
  on("[data-npc-delta]", "click", (_, el) =>
    adjustCharacterHp(sheet, Number(el.dataset.npcDelta)),
  );
  on("[data-npc-level]", "change", (event) =>
    updateCharacterSkill(sheet, event),
  );
  on("[data-npc-amount]", "change", (event) =>
    updateCharacterItemAmount(sheet, event),
  );
  on("[data-npc-repair]", "click", (event) =>
    repairCharacterArmor(sheet, event),
  );
  on("[data-npc-install]", "click", (event) =>
    installUninstallCyberwareAction(sheet, event),
  );
  on("[data-npc-equip]", "change", async (_, el) => {
    const item = actor.items.get(el.closest("[data-item-id]").dataset.itemId);
    if (item && actions.includes(el.value))
      el.value = await setItemEquipState(actor, item, el.value);
  });
  root
    .querySelector("[data-npc-create-type]")
    ?.addEventListener("change", (event) => event.stopPropagation());
  on("[data-npc-new]", "click", async (_, el) => {
    const key = el.closest("[data-npc-panel]").dataset.npcPanel;
    const type =
      key === "skills"
        ? "skill"
        : key === "chrome"
          ? "cyberware"
          : root.querySelector("[data-npc-create-type]").value;
    if (
      !game.user.isGM &&
      !game.settings.get(game.system.id, "playersCreateInventory")
    )
      return;
    const name = SystemUtils.Format("CPR.actorSheets.commonActions.new", {
      item: tr(`TYPES.Item.${type}`),
    });
    Object.assign(state.filters[key], { query: "", group: "", active: false });
    const [item] = await actor.createEmbeddedDocuments(
      "Item",
      [{ type, name, img: SystemUtils.GetDefaultImage("Item", type) }],
      { cprSkipMookAutoInstall: true },
    );
    if (item) await item.sheet.render({ force: true });
  });
  const add = async (_, el) => {
    const row = el.closest("[data-catalog]");
    if (row.dataset.pending) return;
    row.dataset.pending = "1";
    try {
      const item = (await availableSkills(actor)).find(
        (s) => s.id === row.dataset.catalog,
      );
      if (!item) return;
      const level = Number(row.querySelector("input").value);
      if (!Number.isInteger(level) || level < 0 || level > 99) return;
      // The embedded creation pipeline reserves core:true for fresh actors.
      const system = { ...item.toObject().system, core: false, level };
      await actor.createEmbeddedDocuments("Item", [
        { name: item.name, type: "skill", img: item.img, system },
      ]);
    } finally {
      delete row.dataset.pending;
    }
  };
  on("[data-catalog] input", "change", add);
  on("[data-npc-learn]", "click", add);
}
