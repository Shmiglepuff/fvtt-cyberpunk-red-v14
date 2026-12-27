import { citySettings } from "../../../../modules/night-city/registry.js";
import { MODULE_ID, SETTINGS_KEYS } from "../data/constants.js";
import { cleanPlan, planGroups, TOOLS } from "../state/map-data.js";
import { tr } from "./map-hud.js";

export class Operation {
  constructor(overlay) {
    this.map = overlay;
    this.tool = null;
    this.draft = null;
    this.start = true;
    this.label = "";
  }
  get published() {
    return cleanPlan(citySettings.get(MODULE_ID, SETTINGS_KEYS.PLAN));
  }
  refresh() {
    const root = this.map.rootEl;
    if (!root) return;
    const published = this.published;
    this.map.hud.setPlan(game.user.isGM && this.open ? (this.draft ?? published) : published);
    this.map.engine?.wake();
    const bar = root.querySelector("[data-operation]");
    const button = root.querySelector('.ncm-tools [data-step="plan"]');
    const allowed = game.user.isGM && this.map.mode === "agent";
    const show = allowed && !!this.open;
    if (button) {
      button.hidden = !allowed;
      button.setAttribute("aria-pressed", String(show));
    }
    this.map.hud.planning = show;
    bar.hidden = !show;
    if (!show) return;
    const esc = (s) => foundry.utils.escapeHTML(String(s));
    const b = (key, icon = "", disabled = false) =>
      `<button type="button" class="ncm3d-mini" data-ncm-act="plan" data-step="${key}" aria-pressed="${this.tool === key}" ${disabled ? "disabled" : ""}>${icon ? `<i class="fa-solid fa-${icon}"></i>` : ""}${esc(tr(key))}</button>`;
    bar.innerHTML = `<div class="ncm-plan-head"><strong>${esc(tr("draft"))} · ${this.draft?.length ?? published.length}/100</strong><button type="button" class="ncm3d-mini" data-ncm-act="plan" data-step="plan" aria-label="${esc(game.i18n.localize("CPR_NCM.controls.close"))}"><i class="fa-solid fa-xmark"></i></button></div>
   <div class="ncm-plan-list">${TOOLS.map((k) => b(k)).join("")}</div>
   <input type="text" maxlength="40" aria-label="${esc(tr("label"))}" placeholder="${esc(tr("label"))}" value="${esc(this.label)}"/>
   <small>${esc(tr(this.tool ? "hint" : "draftHint"))}</small>
   <div class="ncm-plan-list">${b("undo")}${b("done")}${b("clear")}</div>
   <div class="ncm-plan-list">${b("publish", "eye", !this.draft?.length)}${published.length ? b("unshare", "eye-slash") : ""}</div>`;
    bar.querySelector("input").oninput = (ev) => {
      this.label = ev.target.value;
      this.start = true;
    };
  }
  stop() {
    this.tool = null;
    this.start = true;
    this.map.engine?.setPlaceMode(false);
    this.refresh();
  }
  add(coords) {
    if (!this.tool || !game.user.isGM) return;
    this.draft ??= this.published;
    if (this.draft.length >= 100) {
      ui.notifications.warn(tr("limit"));
      return;
    }
    this.draft.push({
      kind: this.tool,
      x: coords.x,
      y: coords.y,
      elevation: coords.elevation,
      start: this.start,
      label: this.label,
    });
    this.start = false;
    this.refresh();
  }
  async action(step) {
    if (!game.user.isGM) return;
    if (step === "plan") {
      this.open = !this.open;
      this.stop();
      return;
    }
    if (TOOLS.includes(step)) {
      this.tool = step;
      this.start = true;
      this.map.engine.setPlaceMode(true);
    } else if (step === "publish" || step === "unshare") {
      if (step === "publish" && !this.draft?.length) return;
      const next = step === "publish" ? cleanPlan(this.draft) : [];
      if (planGroups(next).some((g) => g.length < ({ territory: 3, route: 2 }[g[0].kind] ?? 1))) {
        ui.notifications.warn(tr("invalid"));
        return;
      }
      if (step === "unshare") this.draft ??= this.published;
      await citySettings.set(MODULE_ID, SETTINGS_KEYS.PLAN, next);
      if (step === "publish") {
        this.draft = null;
        this.open = false;
        ui.notifications.info(tr("shared"));
      }
      this.stop();
      return;
    } else {
      if (step === "undo") {
        this.draft ??= this.published;
        this.draft.pop();
      }
      if (step === "clear") this.draft = [];
      this.stop();
      return;
    }
    this.refresh();
  }
}
