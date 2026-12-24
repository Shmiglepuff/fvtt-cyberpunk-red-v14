import { SYSTEM_ID as sys, esc } from "../gm-console/core/util.js";
import { label as t } from "./npc-labels.js";
import { registerReactions } from "./npc-actions.js";
import { Director, activeGM } from "./npc-director.js";
import { master, difficultyLevel } from "./npc-field.js";
import { levels } from "./npc-doctrine.js";
import { manageCover } from "./npc-cover.js";
import { registerField } from "./npc-effects.js";
import { supplies, careState, recovering, blockedReason } from "./npc-care.js";
import { registerCare } from "./npc-treatment.js";
import { switches } from "./npc-triage.js";
import { registerIntrusions, deckStatus } from "./npc-intrusion.js";
import { dbRead } from "../apps/netrunning/site-service.js";
import { tools, networkTools as netSwitches } from "./npc-squad.js";
import { eligible, available, roleOf, party, config } from "./npc-board.js";
import { roles, turnAllowed } from "./npc-planner.js";

const { ApplicationV2 } = foundry.applications.api;
let panel;
const opts = (values, selected) =>
  values
    .map(
      (k) =>
        '<option value="' +
        k +
        '" ' +
        (selected === k ? "selected" : "") +
        ">" +
        esc(t(k)) +
        "</option>",
    )
    .join("");
const button = (id, label, style = "", disabled = false) =>
  '<button type="button" class="gmc-mini-btn ' +
  style +
  '" data-npc="' +
  id +
  '" ' +
  (disabled ? "disabled" : "") +
  ">" +
  esc(label) +
  "</button>";
const row = 'style="display:flex;align-items:center;gap:6px;flex-wrap:wrap"';

async function setControl(key, value) {
  if (!activeGM()) return ui.notifications.warn(t("gm"));
  panel?.driver.stop();
  await game.settings.set(sys, key, value);
}
export function mountMaster(root) {
  if (!root) return;
  const allowed = master(),
    difficulty = difficultyLevel();
  root.innerHTML = `<button type="button" class="gmc-mini-btn" role="switch" aria-checked="${allowed}" data-master="power" style="color:${allowed ? "#65eaed" : "#ff768c"}"><i class="fa-solid fa-toggle-${allowed ? "on" : "off"}"></i> ${t("master")} · ${t(allowed ? "on" : "off")}</button>
 <label style="display:inline-flex;gap:6px;align-items:center;font-size:12px">${t("difficulty")} <select data-master="difficulty" style="min-width:105px;height:25px" title="${t(difficulty + "Hint")}">${opts(levels, difficulty)}</select></label>
 ${root.closest("#cpr-enemy-director") ? "" : '<button type="button" class="gmc-mini-btn" data-master="open">' + t("title") + "</button>"}
 <button type="button" class="gmc-mini-btn" data-master="walls" title="${t("selectWalls")}">${t("walls")}</button>`;
  root.onclick = (ev) => {
    const key = ev.target.closest("[data-master]")?.dataset.master;
    const action =
      key === "power"
        ? setControl("npcMaster", !master())
        : key === "open"
          ? openTactics()
          : key === "walls"
            ? manageCover()
            : null;
    action?.catch((e) => ui.notifications.error(e.message));
  };
  root.onchange = (ev) => {
    if (
      ev.target.dataset.master === "difficulty" &&
      levels.includes(ev.target.value)
    )
      setControl("npcDifficulty", ev.target.value).catch((e) =>
        ui.notifications.error(e.message),
      );
  };
}
class Tactics extends ApplicationV2 {
  static DEFAULT_OPTIONS = {
    id: "cpr-enemy-director",
    classes: ["cpr", "cpr-gmc"],
    position: { width: 435, height: 696 },
    window: { icon: "fa-solid fa-chess-knight", resizable: true },
  };
  constructor(combat) {
    super({
      window: { title: t("title") },
      position: {
        left: Math.max(15, innerWidth - (ui.sidebar?.expanded ? 795 : 495)),
        top: Math.max(20, Math.min(175, innerHeight - 715)),
      },
    });
    this.driver = new Director(combat, () => this.paint());
  }
  async _renderHTML() {
    return (
      '<div class="gmc-body" data-npc-root aria-label="' +
      esc(this.title) +
      '" style="overflow:auto;height:100%;padding:10px;"></div>'
    );
  }
  _replaceHTML(html, content) {
    content.innerHTML = html;
    this.box = content.querySelector("[data-npc-root]");
  }
  _onRender() {
    this.box.addEventListener("click", (event) => {
      const action = event.target.closest("[data-npc]")?.dataset.npc;
      if (action)
        this.click(action).catch((e) => ui.notifications.error(e.message));
    });
    this.box.addEventListener("change", (event) => {
      const el = event.target,
        d = this.driver;
      if (el.dataset.unit)
        d.assign([d.combat.combatants.get(el.dataset.unit)], el.value).catch(
          (e) => ui.notifications.error(e.message),
        );
      if (el.dataset.config === "network" && activeGM()) {
        d.stop();
        d.combat
          .setFlag(sys, "npcGuardSite", el.value)
          .then(() => this.paint())
          .catch(console.warn);
      }
      if (el.dataset.config === "mode") d.mode = el.value;
      if (el.dataset.config === "delay") d.delay = Number(el.value);
    });
    this.paint();
  }
  async close(options) {
    this.driver.stop();
    clearTimeout(this.driver.timer);
    if (panel === this) panel = null;
    this.clearPreview();
    return super.close(options);
  }
  async click(action) {
    const d = this.driver,
      combat = d.combat;
    if (!activeGM()) return this.close();
    if (action.startsWith("switch-")) return d.toggle(action.slice(7));
    if (action === "take" || action === "pause")
      return d.stop(action === "take", action === "take" ? "stop" : "pause");
    if (action === "all")
      return d.assign(
        combat.combatants.filter((c) => c.token?.disposition === -1),
        "auto",
      );
    if (action === "start") return d.play(true);
    if (action === "step") return d.play(false);
    if (
      action === "next" &&
      !d.busy &&
      d.usable() &&
      combat.started &&
      eligible(combat.combatant)
    ) {
      d.stop();
      return combat.nextTurn();
    }
    if (action === "focus" || action === "clear") {
      const selected = combat.combatants.filter(
        (c) =>
          game.user.targets.has(c.token?.object) &&
          available(c) &&
          (party(c.actor) || c.token.disposition === 1),
      );
      if (action === "focus" && selected.length !== 1)
        return ui.notifications.warn(t("aim"));
      d.stop();
      d.focus = action === "focus" ? selected[0].id : "";
      this.paint();
    }
  }
  clearPreview() {
    if (!this.trace?.destroyed) this.trace?.destroy();
    this.trace = null;
  }
  showPreview(c, plan) {
    this.clearPreview();
    if (
      !plan ||
      !globalThis.PIXI?.Graphics ||
      !canvas.ready ||
      !activeGM() ||
      !c?.token?.object
    )
      return;
    const g = (this.trace = new globalThis.PIXI.Graphics());
    g.eventMode = "none";
    g.zIndex = 1000;
    (canvas.interface ?? canvas.tokens).addChild(g);
    const start = c.token.getMovementOrigin(),
      point = plan.move.at(-1) ?? start;
    const target = this.driver.combat.combatants.get(plan.target)?.token;
    const path = (a, steps, color) => {
      if (!steps.length) return;
      if (!g.stroke) g.lineStyle(4, color, 0.9);
      g.moveTo(a.x, a.y);
      for (const p of steps) g.lineTo(p.x, p.y);
      if (g.stroke) g.stroke({ width: 4, color, alpha: 0.9 });
      const p = steps.at(-1);
      if (g.stroke) g.circle(p.x, p.y, 11).stroke({ width: 4, color });
      else g.drawCircle(p.x, p.y, 11);
    };
    const partner = this.driver.combat.combatants.get(plan.partner)?.token;
    if (
      partner &&
      plan.job &&
      plan.job === "cross" &&
      target &&
      this.driver.combat.combatants.get(plan.partner)?.getFlag(sys, "npcOrder")
        ?.round === this.driver.combat.round
    ) {
      const cover = partner.getMovementOrigin();
      if (
        partner.object &&
        !partner.object.checkCollision(target.getMovementOrigin(), {
          type: "sight",
          mode: "any",
          origin: cover,
        })
      )
        path(cover, [target.getMovementOrigin()], 0x9078ff);
    }
    path(start, plan.move, 0x39e6fd);
    path(point, plan.back, 0xffde30);
    if (target && plan.net?.key)
      path(point, [target.getMovementOrigin()], 0x73c2ff);
    if (target && plan.care && !plan.care.self)
      path(point, [target.getMovementOrigin()], 0x52f29d);
    if (target && ["attack", "burst"].includes(plan.action))
      path(point, [target.getMovementOrigin()], 0xff315f);
    if (plan.action === "breach") path(point, [plan.center], 0xffca36);
    if (plan.action === "suppress") {
      for (const id of plan.area) {
        const token = this.driver.combat.combatants.get(id)?.token;
        if (token) path(point, [token.getMovementOrigin()], 0xff9833);
      }
    }
    if (plan.action === "grenade" && plan.center) {
      const size = 10 / plan.scale,
        x = plan.center.x - size / 2,
        y = plan.center.y - size / 2;
      path(point, [plan.center], 0xff763e);
      if (g.stroke)
        g.rect(x, y, size, size)
          .fill({ color: 0xff315f, alpha: 0.15 })
          .stroke({ width: 3, color: 0xff763e });
      else
        g.lineStyle(3, 0xff763e)
          .beginFill(0xff315f, 0.15)
          .drawRect(x, y, size, size)
          .endFill();
    }
  }
  paint() {
    if (!this.box || panel !== this) return;
    const d = this.driver,
      combat = d.combat,
      c = combat.combatant;
    const list = combat.turns.filter(eligible);
    const own = combat.started && eligible(c);
    const spent = own && !turnAllowed(combat.round, c.getFlag(sys, "npcTurn"));
    const focus = combat.combatants.get(d.focus);
    const can =
      master() && own && !spent && d.usableUnit(c) && roleOf(c) !== "manual";
    const optsAI = config(combat);
    const stock =
      own && optsAI.enabled && optsAI.stims ? supplies(c.actor) : null;
    const suppliesNote = stock
      ? [
          ...(stock.medtech && stock.injector
            ? [stock.speedheal, stock.stim]
            : []),
          stock.lace,
        ]
          .filter(Boolean)
          .map((i) => esc(i.name) + " ×" + i.system.amount)
          .join(" · ")
      : "";
    const condition = (x) =>
      recovering(x.actor)
        ? t("outCold")
        : careState(x.actor).stable
          ? t("stable")
          : "";
    const suppressed =
      c?.getFlag(sys, "npcSuppression")?.round === combat.round;
    const scroll = this.box.querySelector("[data-list]")?.scrollTop || 0;
    let plan = "",
      route = d.path;
    if (can && !d.busy && d.usable())
      try {
        route = d.preview();
        plan = d.describe(route) || t("noTarget");
      } catch (err) {
        console.warn("CPR NPC preview", err);
      }
    this.showPreview(c, route);
    const weapons = c?.actor?.itemTypes?.weapon ?? [];
    const gun = weapons.find((w) => w.id === route?.weapon?.id);
    const hand = route?.action === "grenade" && !route.weapon.launcher;
    const ammo = hand
      ? " · ×" + c.actor.items.get(route.weapon.id)?.system.amount
      : gun?.system.isRanged
        ? " · " + gun.system.magazine.value + "/" + gun.getMagazineCapacity()
        : "";
    const optionButton = (k) =>
      '<button type="button" class="gmc-mini-btn" data-npc="switch-' +
      k +
      '" ' +
      (switches.includes(k) || netSwitches.includes(k)
        ? 'title="' + esc(t(k + "Hint")) + '" '
        : "") +
      (!optsAI.grenade && ["smoke", "flashbang", "emp"].includes(k)
        ? "disabled "
        : "") +
      ' aria-pressed="' +
      optsAI[k] +
      '" style="min-width:0;overflow:hidden;text-overflow:ellipsis;flex:1;white-space:nowrap;color:' +
      (optsAI[k] ? "#65eaed" : "#a2aab5") +
      '">' +
      (optsAI[k] ? "✓ " : "– ") +
      t(k) +
      "</button>";
    const netInfo =
      own && optsAI.enabled && netSwitches.some((k) => optsAI[k])
        ? deckStatus(c.actor)
        : "";
    const assignment = combat.getFlag(sys, "npcGuardSite");
    const sites =
      optsAI.enabled && optsAI.netGuard
        ? dbRead().plans.filter((p) => p.active && p.scene === canvas.scene?.id)
        : [];
    const status = !master()
      ? t("powerOff")
      : d.busy
        ? d.status
        : spent
          ? d.status === t("done")
            ? t("done")
            : t("spent")
          : plan ||
            (!combat.started
              ? t("waiting")
              : own
                ? t(roleOf(c) === "manual" ? "stop" : blockedReason(c))
                : t("player"));
    this.box.innerHTML = `
    <div style="display:grid;gap:8px;line-height:1.32">
     <div style="display:flex;align-items:center;gap:6px;position:sticky;top:0;z-index:2;background:#090f1a;padding:3px 0"><strong style="color:${d.auto ? "#fcee0a" : "#58e9ec"}">${t(d.auto ? "active" : "pause")}</strong> · ${t("round")} ${combat.round} <span style="flex:1"></span>${button("take", t("take") + " · Esc", "danger")}</div>
     <div data-npc-master style="display:flex;align-items:center;gap:6px;flex-wrap:wrap"></div>
     <div style="border-top:1px solid #264453;border-bottom:1px solid #264453;padding:5px 0;display:grid;gap:6px">
      <button type="button" class="gmc-mini-btn" role="switch" aria-checked="${optsAI.enabled}" data-npc="switch-enabled" ${d.switching ? "disabled" : ""} style="display:flex;align-items:center;justify-content:space-between;width:100%;height:28px;padding:0 8px;gap:7px;color:${optsAI.enabled ? "#5ee9ee" : "#c3d2e0"}">
      <i class="fa-solid fa-people-group"></i><strong style="flex:1;text-align:left">${t("advanced")}</strong> ${t(optsAI.enabled ? "on" : "off")} <span style="display:flex;align-items:center;border-radius:10px;width:32px;height:16px;background:${optsAI.enabled ? "#5ee9ee" : "#53647a"};padding:2px;justify-content:${optsAI.enabled ? "flex-end" : "flex-start"}"><span style="width:12px;height:12px;border-radius:50%;background:#081420"></span></span></button>
      ${
        optsAI.enabled
          ? '<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px">' +
            tools
              .filter((k) => !netSwitches.includes(k))
              .map(optionButton)
              .join("") +
            '</div><div style="display:flex;align-items:center;justify-content:space-between;color:#78dadd;gap:6px"><b><i class="fa-solid fa-network-wired"></i> ' +
            t("netOps") +
            "</b><small>" +
            esc(netInfo) +
            '</small></div><div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px">' +
            netSwitches.map(optionButton).join("") +
            "</div>" +
            (optsAI.netGuard
              ? '<label style="display:flex;align-items:center;gap:8px;color:#95ddea">' +
                t("netAssign") +
                '<select data-config="network" style="flex:1;min-width:0"><option value="">' +
                t("netAuto") +
                "</option>" +
                sites
                  .map(
                    (p) =>
                      '<option value="' +
                      esc(p.id) +
                      '" ' +
                      (assignment === p.id ? "selected" : "") +
                      ">" +
                      esc(p.name) +
                      "</option>",
                  )
                  .join("") +
                "</select></label>"
              : "")
          : ""
      }
     </div>
     ${optsAI.enabled && optsAI.firstAid ? '<small style="color:#76e3b2;line-height:1.3">' + t("supplyHint") + "</small>" : ""}
     ${suppliesNote ? '<small style="color:#76e3b2;line-height:1.3">' + suppliesNote + "</small>" : ""}
     ${stock?.lace ? '<small style="color:#ffb36b;line-height:1.3">' + t("stimsHint") + "</small>" : ""}
     ${!combat.started && optsAI.enabled && optsAI.implants ? '<small style="color:#76e3b2;line-height:1.3">' + t("implantsHint") + "</small>" : ""}
     ${suppressed ? '<div style="color:#ffb36b">' + t("pinned") + " · " + t("seek") + "</div>" : ""}
     <section class="gmc-hub-section" style="border-left:3px solid #39dae2;margin:0">
      <strong style="font-size:1rem">${esc(combat.started ? c?.token?.name || c?.name : t("title"))}</strong>
      <span style="float:right;color:#5ee9ee">${route?.weapon ? "ROF " + route.weapon.shots + ammo : ""}</span>
      <div style="min-height:2.6em;margin-top:3px" data-status>${esc(status)}</div>
      <div ${row}>${button(d.auto ? "pause" : "start", t(d.auto ? "pause" : "start"), d.auto ? "danger" : "primary", !master() || (!d.auto && d.busy))}${button("step", t("step"), "", !can || d.busy || d.auto)}${button("next", t("next"), "", !own || d.busy || d.auto)}</div>
     </section>
     <div ${row}>${button("all", t("all"), "", !list.length)}${button("focus", t("focus"))}${focus ? button("clear", t("clear")) : ""}</div>
     ${focus ? '<div style="color:#fcee0a">→ ' + esc(focus.token?.name) + "</div>" : ""}
     <div data-list style="max-height:160px;overflow:auto;display:grid;gap:3px">
     ${
       list
         .map(
           (
             x,
           ) => `<label class="gmc-list-row" style="display:grid;grid-template-columns:1fr 165px;align-items:center;${c === x && combat.started ? "border-left:3px solid #fcee0a" : ""}">
      <span style="display:flex;align-items:center;gap:4px;min-width:0" title="${esc(x.token.name)} · ${x.actor.system.derivedStats.hp.value} HP ${esc(condition(x))}"><span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${available(x) ? "" : "◌ "}${esc(x.token.name)}</span><strong style="flex:none;color:${x.actor.system.derivedStats.hp.value <= 0 ? "#ff768c" : condition(x) ? "#76e3b2" : "inherit"}">${x.actor.system.derivedStats.hp.value} HP</strong></span>
      <select style="width:100%" data-unit="${esc(x.id)}">${opts(roles, roleOf(x))}</select></label>`,
         )
         .join("") || t("idle")
     }</div>
     <div style="display:grid;grid-template-columns:1.5fr 1fr;gap:6px">
       <label>${t("dodge")} · ${t("ref")}<select style="width:100%" data-config="mode">${opts(["ask", "fixed", "best"], d.mode)}</select></label>
       <label>${t("delay")}<select style="width:100%" data-config="delay">${[650, 1500, 3000, 5000].map((ms) => '<option value="' + ms + '" ' + (d.delay === ms ? "selected" : "") + ">" + ms / 1000 + " " + t("second") + "</option>").join("")}</select></label>
     </div>
     <div style="font-size:.77rem;display:flex;gap:12px;flex-wrap:wrap"><span style="color:#39e6fd">━ ${t("move")}</span><span style="color:#ff6581">━ ${t("attack")}</span><span style="color:#ffde30">━ ${t("cover")}</span>${route?.job === "cross" ? '<span style="color:#b4a1ff">━ ' + t("support") + "</span>" : ""}</div>
     <div class="gmc-muted">${t("explain")} ${t("note")}</div>
     <div style="border-top:1px solid #236675;padding-top:5px;font-size:.81rem">${d.log
       .slice(0, 4)
       .map((s) => "<div>" + esc(s) + "</div>")
       .join("")}</div>
    </div>`;
    mountMaster(this.box.querySelector("[data-npc-master]"));
    this.box.querySelector("[data-list]").scrollTop = scroll;
  }
}

export async function openTactics(combat = game.combat) {
  if (!activeGM()) return ui.notifications.warn(t("gm"));
  if (
    !combat ||
    !combat.scene ||
    combat !== game.combat ||
    combat.scene.id !== canvas.scene?.id
  )
    return ui.notifications.warn(t("safe"));
  if (panel && panel.driver.combat !== combat) await panel.close();
  if (!panel) {
    panel = new Tactics(combat);

    await panel.render({ force: true });
  } else {
    await panel.maximize();
    panel.bringToFront();
    panel.paint();
  }
  return panel;
}
export function registerTactics() {
  registerReactions();
  const refresh = () => {
    if (panel) panel.driver.stop();
    const screen = foundry.applications.instances.get(sys + "-gm-screen");
    if (screen?.rendered)
      mountMaster(screen.element.querySelector("[data-npc-master]"));
  };
  game.settings.register(sys, "npcMaster", {
    scope: "world",
    config: false,
    type: Boolean,
    default: true,
    onChange: refresh,
  });
  game.settings.register(sys, "npcDifficulty", {
    scope: "world",
    config: false,
    type: String,
    default: "normal",
    onChange: refresh,
  });
  registerField();
  registerCare();
  registerIntrusions();
  window.addEventListener(
    "keydown",
    (ev) => {
      if (
        ev.key !== "Escape" ||
        !panel ||
        (!panel.driver.auto && !panel.driver.busy)
      )
        return;
      ev.preventDefault();
      ev.stopImmediatePropagation();
      panel.driver.stop(true, "stop");
    },
    true,
  );
  Hooks.on("updateCombat", (combat, data, options) => {
    if (
      ("turn" in data || "round" in data) &&
      combat.started &&
      combat === game.combat &&
      options.direction !== -1
    ) {
      const c = combat.combatant;
      if (
        c?.getFlag(sys, "npcSuppression")?.round === combat.round &&
        (activeGM() || c.actor?.isOwner)
      )
        ui.notifications.warn(
          esc(c.token.name) + " · " + t("pinned") + " · " + t("seek"),
        );
    }
    if (!panel || panel.driver.combat !== combat) return;
    if (!activeGM() || !combat.active) return panel.close();
    if (options.direction === -1 || options.turnEvents === false)
      return panel.driver.stop();
    if ("turn" in data || "round" in data) panel.driver.changed();
  });
  Hooks.on("pauseGame", (paused) => {
    if (paused) panel?.driver.stop();
  });
  Hooks.on("deleteCombat", (combat) => {
    if (panel?.driver.combat === combat) panel.close();
  });
  Hooks.on("canvasTearDown", () => panel?.close());
  Hooks.on("userConnected", () => {
    if (panel && !activeGM()) panel.close();
  });
  for (const hook of [
    "updateCombatant",
    "createCombatant",
    "deleteCombatant",
    "updateToken",
    "updateActor",
    "updateItem",
    "updateWall",
    "createWall",
    "deleteWall",
  ]) {
    Hooks.on(hook, () => {
      if (!panel || panel.driver.busy) return;
      clearTimeout(panel.refresh);
      panel.refresh = setTimeout(() => panel?.paint(), 180);
    });
  }
}
