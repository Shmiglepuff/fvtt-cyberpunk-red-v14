import {
  t,
  esc,
  read,
  prompt,
  select,
  update,
  line,
  id,
  serial,
  sys,
  input,
  record,
  active,
  button,
  menu,
  on,
  history,
} from "./core.js";
import { offer, allowed } from "./trade.js";
import {
  configureGun,
  diagnostics,
  vehicle,
  syncFleet,
  deploy,
} from "./gear.js";
import { medicalRank } from "../gm-console/core/downtime.js";
import { enabled } from "../system/corgo/rules.js";
import { workshop, clinic, requestJob, alertPatient } from "./work.js";
import { undoImpact } from "./battle.js";
import { resume } from "./reward.js";
import { playInterfaceCue } from "../hooks/foundry/ui/interface-sounds.js";
function journal(a) {
  const actions = {},
    rows = history(a)
      .slice()
      .reverse()
      .map((e, i) => {
        let html = line(t(e.kind), e.title + (e.undone ? " · ↶" : ""));
        if (
          !e.undone &&
          e.changes?.length &&
          (e.kind === "damage" || (active() && e.kind === "reward"))
        ) {
          html += button("undo" + i, t("undo"));
          actions["undo" + i] = async () => {
            if (await prompt(t("undo"), line(t(e.kind), e.title)))
              await undoImpact(a, e.id);
          };
        }
        return "<fieldset>" + html + "</fieldset>";
      });
  if (active() && game.settings.get(sys, "pendingReward")?.id) {
    rows.unshift(button("resume"));
    actions.resume = resume;
  }
  return menu(t("journal"), rows.join("") || "—", actions);
}
function gear(a) {
  const actions = {},
    html = [];
  for (const d of read(a, "fleet") ?? []) {
    html.push(
      line(
        d.name,
        d.hp +
          " " +
          t("healthShort") +
          " · " +
          d.sp +
          " " +
          t("armorShort") +
          " · " +
          d.mods,
      ),
    );
    if (active()) {
      actions["unit" + d.id] = () => deploy(a, d);
      html.push(button("unit" + d.id, t("deploy")));
    }
    if (on("Work")) {
      actions["fix" + d.id] = () =>
        requestJob(a, { kind: "repair", target: "unit-" + d.id });
      html.push(button("fix" + d.id, t("repair")));
    }
  }
  for (const i of a.items) {
    if (i.type === "vehicle") {
      html.push(
        button(
          i.id,
          i.name +
            " · " +
            Math.max(0, i.system.sdp - (read(i, "garage")?.damage ?? 0)) +
            " " +
            t("structureShort"),
        ),
      );
      actions[i.id] = () => vehicle(a, i);
    } else if (i.type === "weapon") {
      if (!i.system.isRanged || !enabled("recoil")) {
        html.push(button(i.id, i.name + " · " + stats(i)));
        actions[i.id] = () => inspect(a, i);
        continue;
      }
      html.push(button(i.id, i.name + " · " + t("recoil")));
      actions[i.id] = () => configureGun(i);
    }
  }
  return menu(
    t("gear"),
    html.join("") +
      diagnostics(a)
        .map((x) => line("!", x))
        .join("") || "—",
    actions,
  );
}
function stats(i) {
  const s = i.system;
  if (i.type === "weapon")
    return [
      s.damage,
      t("speedShort") + " " + s.rof,
      s.magazine?.max ? i.getMagazineCapacity?.() + " " + t("ammo") : "",
      s.handsReq + " ✋",
    ]
      .filter(Boolean)
      .join(" · ");
  if (i.type === "armor")
    return (
      t("armorShort") +
      " " +
      Math.max(s.headLocation?.sp ?? 0, s.bodyLocation?.sp ?? 0) +
      " · " +
      (s.penalty ?? 0)
    );
  if (i.type === "cyberware")
    return [s.type, s.humanityLoss?.static ?? s.humanityLoss?.roll]
      .filter(Boolean)
      .join(" · ");
  return i.system.amount != null ? "× " + s.amount : "";
}
function inspect(a, i) {
  const actions = { open: () => i.sheet.render({ force: true }) };
  let html = line(i.name, stats(i)) + button("open");
  if (["weapon", "armor"].includes(i.type)) {
    for (const other of a.itemTypes[i.type].filter(
      (x) => x.system.equipped === "equipped" && x !== i,
    ))
      html += line("● " + other.name, stats(other));
  }
  if (
    on("Work") &&
    ["weapon", "armor", "vehicle", "criticalInjury"].includes(i.type)
  ) {
    html += button("work");
    actions.work = () =>
      requestJob(a, {
        kind: i.type === "criticalInjury" ? "treat" : "repair",
        target: i.id,
      });
  }
  if (i.type === "weapon" && enabled("recoil") && i.system.isRanged) {
    actions.recoil = () => configureGun(i);
    html += button("recoil");
  }
  if (allowed(i) && !a.isToken) {
    actions.transfer = () => offer(a, i);
    html += button("transfer");
  }
  return menu(i.name, html, actions);
}
function search(a) {
  const actions = {};
  const rows = a.items.map((item, i) => {
    actions["item" + i] = () => inspect(a, item);
    return button("item" + i, item.name + " · " + stats(item));
  });
  return menu(
    t("search"),
    input("search", "", "search") +
      '<div class="ops-list">' +
      rows.join("") +
      "</div>",
    actions,
  );
}
export function openPanel(a) {
  const actions = {
    search: () => search(a),
    journal: () => journal(a),
    gear: () => gear(a),
  };
  if (on("Work"))
    Object.assign(actions, {
      work: () => workshop(a),
      clinic: () => clinic(a),
    });
  if (on("Work") && (active() || medicalRank(a))) {
    actions.visit = async () => {
      const patients = game.actors.filter(
        (x) =>
          x.type === "character" && x.testUserPermission(game.user, "OBSERVER"),
      );
      const f = await prompt(
        t("visit"),
        select(
          "patient",
          patients.map((x) => [x.id, x.name]),
        ),
      );
      const patient = patients.find((x) => x.id === f?.patient);
      if (patient) await clinic(patient);
    };
  }
  if (active() && on("Work"))
    actions.plan = async () => {
      const { DowntimeApp } =
        await import("../gm-console/apps/downtime-app.js");
      DowntimeApp.open();
    };
  if (on("City"))
    actions.city = () => import("./city.js").then((m) => m.city(a));
  if (on("Net")) actions.net = () => import("./net.js").then((m) => m.files(a));
  if (active() && on("Alert") && canvas.scene)
    actions.alert = () =>
      import("./alert.js").then((m) => m.consoleFor(canvas.scene));
  const glyph = {
    search: "magnifying-glass",
    journal: "clock-rotate-left",
    gear: "toolbox",
    work: "screwdriver-wrench",
    clinic: "heart-pulse",
    visit: "stethoscope",
    plan: "calendar-days",
    city: "location-dot",
    net: "database",
    alert: "tower-broadcast",
  };
  const hp = a.system.derivedStats.hp;
  const counts = {
    work: read(a, "projects")?.length,
    city: read(a, "orders")?.filter((x) => !x.done).length,
    net: a.items.filter((x) => read(x, "evidence")?.state === "new").length,
    clinic: a.itemTypes.criticalInjury.length,
  };
  const vitals =
    '<div class="ops-status"><span>' +
    t("healthShort") +
    " <b>" +
    hp.value +
    " / " +
    hp.max +
    "</b></span><span><b>" +
    a.system.wealth.value +
    "</b> €$</span></div>";
  const entries = Object.keys(actions).map(
    (k) =>
      '<button type="button" data-op="' +
      k +
      '"><i aria-hidden="true" class="fa-solid fa-' +
      glyph[k] +
      '"></i><span>' +
      t(k) +
      "</span>" +
      (counts[k] ? "<b>" + counts[k] + "</b>" : "") +
      "</button>",
  );
  return menu(
    a.name + " · " + t("ops"),
    vitals + '<div class="ops-grid ops-home">' + entries.join("") + "</div>",
    actions,
  );
}
export function bindOperations(sheet, panel, root) {
  const a = sheet.actor;
  panel.querySelector("[data-operations]")?.remove();
  const b = document.createElement("button");
  b.type = "button";
  b.dataset.operations = "";
  b.dataset.tooltip = t("ops");
  b.setAttribute("aria-label", t("ops"));
  b.innerHTML = '<i class="fa-solid fa-layer-group"></i>';
  b.onclick = () => openPanel(a);
  panel.querySelector("[data-edit-character]")?.before(b);
  if (!root.dataset.ops) {
    root.dataset.ops = "1";
    root.addEventListener(
      "contextmenu",
      (e) => {
        const row = e.target.closest("[data-item-id], [data-ops-item]");
        const item = a.items.get(row?.dataset.itemId || row?.dataset.opsItem);
        if (
          !item ||
          e.target.closest("input,textarea,select") ||
          ![
            "armor",
            "weapon",
            "vehicle",
            "cyberware",
            "gear",
            "drug",
            "ammo",
          ].includes(item.type)
        )
          return;
        e.preventDefault();
        e.stopPropagation();
        inspect(a, item);
      },
      true,
    );
  }
}
export function registerEffects() {
  Hooks.on("updateActor", syncFleet);
  const prior = new Map();
  Hooks.on("preUpdateActor", (a, data, opts) => {
    if (a.type === "character") opts.opsHp = a.system.derivedStats.hp.value;
  });
  Hooks.on("updateActor", (a, _, opts) => {
    const hp = a.system.derivedStats?.hp;
    if (
      !hp ||
      !a.isOwner ||
      !on("Work") ||
      !(opts.opsHp > hp.value) ||
      !(hp.value < a.system.derivedStats.seriouslyWounded)
    )
      return;
    playInterfaceCue("close");
    ui.notifications.warn(
      esc(a.name) +
        " · " +
        t("critical") +
        " · " +
        hp.value +
        " " +
        t("healthShort"),
    );
    if (active() && opts.opsHp >= a.system.derivedStats.seriouslyWounded)
      alertPatient(
        a,
        t("critical") + " · " + hp.value + " " + t("healthShort"),
      ).catch(console.warn);
  });
  Hooks.on("preUpdateItem", (i, data, opts) => {
    if (i.type === "cyberware" && i.actor?.type === "character")
      opts.opsInstalled = !!i.system.isInstalled;
  });
  Hooks.on("updateItem", (i, _, opts) => {
    const a = i.actor;
    if (
      opts.opsInstalled == null ||
      opts.opsInstalled === !!i.system.isInstalled ||
      !a?.isOwner ||
      !on("Work")
    )
      return;
    const effects =
      i.effects?.flatMap((e) =>
        (e.system?.changes ?? e.changes ?? []).map(
          (c) => c.key + " " + c.value,
        ),
      ) ?? [];
    const title = [
      (i.system.isInstalled ? "+ " : "− ") + i.name,
      ...effects,
    ].join(" · ");
    ui.notifications.info(esc(title));
    if (active())
      serial(a.uuid, () =>
        update(a, record(a, { kind: "chrome", id: id(), title })),
      ).catch(console.warn);
  });
  Hooks.on("renderApplicationV2", (app) => {
    const root = app.element;
    if (
      !root?.classList.contains("cpr") ||
      !app.options?.window?.resizable ||
      !app.id
    )
      return;
    const key = app.constructor.name;
    if (!prior.has(key)) {
      try {
        const saved = JSON.parse(localStorage.getItem("cpr-position-" + key));
        if (
          saved &&
          [saved.left, saved.top, saved.width, saved.height].every(
            Number.isFinite,
          ) &&
          saved.width > 100 &&
          saved.height > 100 &&
          saved.width <= window.innerWidth &&
          saved.height <= window.innerHeight
        )
          prior.set(key, saved);
      } catch {
        /* restricted storage */
      }
    }
    if (prior.has(key) && !root.dataset.opsPosition) {
      const p = prior.get(key);
      app.setPosition({
        width: p.width,
        height: p.height,
        left: Math.max(0, Math.min(p.left, window.innerWidth - p.width)),
        top: Math.max(0, Math.min(p.top, window.innerHeight - p.height)),
      });
    }
    root.dataset.opsPosition = "1";
  });
  Hooks.on("closeApplicationV2", (app) => {
    if (!app.element?.dataset?.opsPosition) return;
    const { left, top, width, height } = app.position;
    if ([left, top, width, height].every(Number.isFinite)) {
      const rect = { left, top, width, height };
      prior.set(app.constructor.name, rect);
      try {
        localStorage.setItem(
          "cpr-position-" + app.constructor.name,
          JSON.stringify(rect),
        );
      } catch {
        /* restricted storage */
      }
    }
  });
}
