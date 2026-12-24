import { SYSTEM_ID as sys } from "../gm-console/core/util.js";
import {
  available,
  config,
  eligible,
  roleOf,
  battlefield,
  weaponList,
  magazineFor,
} from "./npc-board.js";
import { roles, planTurn, turnAllowed } from "./npc-planner.js";
import { master } from "./npc-field.js";
import { breakCover } from "./npc-cover.js";
import { resolveArea } from "./npc-area.js";
import { recovering, blockedReason } from "./npc-care.js";
import { treat } from "./npc-treatment.js";
import { netPlan, playNetTurn } from "./npc-net-turn.js";
import { syncNpcDefense } from "../apps/netrunning/site-service.js";
import { tools } from "./npc-squad.js";
import { strike, line } from "./npc-actions.js";
import { label as t } from "./npc-labels.js";

export const activeGM = () => game.user === game.users.activeGM;
export const turnKey = (c) => [c.id, c.round, c.combatant?.id].join("/");
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const cancelled = Symbol("cancelled");
function samePosition(token, point) {
  return token._source.x === point.x && token._source.y === point.y;
}
export class Director {
  auto = false;
  mode = "ask";
  delay = 1500;
  focus = "";
  log = [];
  status = "";
  busy = false;
  moving = null;
  version = 0;

  constructor(combat, paint) {
    this.combat = combat;
    this.paint = paint;
  }
  usable() {
    return (
      activeGM() &&
      master() &&
      game.combat === this.combat &&
      canvas.ready &&
      canvas.scene?.id === this.combat.scene?.id &&
      !game.paused
    );
  }
  note(text) {
    this.status = text;
    if (text !== t("pause") || this.log[0] !== text) this.log.unshift(text);
    this.log.length = Math.min(8, this.log.length);
    this.paint();
  }
  interrupt() {
    this.version++;
    this.path = null;
    this.wake?.();
    this.wake = null;
    const token = this.moving;
    this.moving = null;
    if (token && token.parent === canvas.scene && token.movement?.user?.isSelf)
      token.stopMovement();
  }
  stop(take = false, reason = "pause") {
    clearTimeout(this.timer);
    this.auto = false;
    this.interrupt();
    this.note(t(reason));
    const c = this.combat.combatant;
    if (take && eligible(c) && this.usable())
      c.token.object?.control({ releaseOthers: true });
  }
  async toggle(key) {
    if (!activeGM() || this.switching || !["enabled", ...tools].includes(key))
      return;
    const options = config(this.combat);
    this.switching = true;
    this.stop();
    try {
      await this.combat.setFlag(sys, "npcOptions", {
        ...options,
        [key]: !options[key],
      });
      if (key === "netIceAI" || key === "netGuard")
        await syncNpcDefense(this.combat, key, !options[key]);
    } finally {
      this.switching = false;
      this.paint();
    }
  }
  async assign(list, role) {
    if (!activeGM() || !roles.includes(role)) return;
    this.stop();
    const updates = list
      .filter(eligible)
      .map((c) => ({ _id: c.id, ["flags." + sys + ".npcRole"]: role }));
    if (updates.length)
      await this.combat.updateEmbeddedDocuments("Combatant", updates, {
        turnEvents: false,
      });
    this.paint();
  }
  usableUnit(c) {
    return (
      eligible(c) &&
      available(c) &&
      Number.isFinite(c.initiative) &&
      (!canvas.level || c.token._source.level === canvas.level.id) &&
      c.getFlag(sys, "heldRound") !== this.combat.round
    );
  }
  preview() {
    const combat = this.combat,
      c = combat.combatant;
    if (
      !this.usable() ||
      !combat.started ||
      !this.usableUnit(c) ||
      roleOf(c) === "manual"
    )
      return null;
    const { board, self, targets } = battlefield(c);
    if (!targets.length && !self.pinned && !board.care?.length) return null;
    const plan = planTurn(
      board,
      self,
      targets,
      weaponList(c.actor, board.squad?.options),
      roleOf(c),
      this.focus,
    );
    if (
      targets.length &&
      !self.pinned &&
      !plan.care &&
      board.squad?.options.enabled
    ) {
      const net = netPlan(c, board, self, targets, this.focus);
      if (net) return { ...net, role: plan.role };
    }
    return plan.action === "wait" && !targets.length ? null : plan;
  }
  describe(plan) {
    if (!plan) return "";
    const target = this.combat.combatants.get(plan.target);
    return [
      t(plan.role),
      plan.job
        ? t(plan.job) +
          (plan.partner
            ? " · " +
              (this.combat.combatants.get(plan.partner)?.token?.name ?? "")
            : "")
        : "",
      plan.meters ? plan.meters.toFixed(1) + " " + t("meter") : "",
      plan.forced ? t("pinned") : "",
      t(plan.action),
      plan.net?.label,
      plan.care?.label,
      plan.care?.skill ? t(plan.care.skill) : "",
      plan.care?.healing ? "+" + plan.care.healing + " HP" : "",
      plan.action === "breach" ? plan.hp + " HP" : "",
      plan.weapon?.name,
      plan.area
        ? "→ " +
          plan.area
            .map((id) => this.combat.combatants.get(id)?.token?.name)
            .join(", ")
        : target && !plan.care?.self
          ? "→ " + target.token.name
          : "",
      ["burst", "suppress"].includes(plan.action)
        ? "−10"
        : plan.action === "grenade"
          ? "10 × 10 " + t("meter")
          : "",
      plan.dv ? t("dv") + " " + plan.dv : "",
      plan.cover ? t("cover") : "",
    ]
      .filter(Boolean)
      .join(" · ");
  }
  changed() {
    this.interrupt();
    this.paint();
    if (this.auto) this.schedule();
  }
  schedule() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      if (!this.auto) return;
      if (this.busy) this.schedule();
      else this.play(true);
    }, 300);
  }
  async play(automatic = false) {
    if (this.busy || this.switching || !activeGM()) return;
    clearTimeout(this.timer);
    const combat = this.combat,
      c = combat.combatant;
    if (!this.usable()) return this.stop(false, "safe");
    this.auto = automatic;
    if (!combat.started || !eligible(c) || roleOf(c) === "manual") {
      this.status = t(
        !combat.started ? "waiting" : eligible(c) ? "stop" : "player",
      );
      this.paint();
      return;
    }
    // A living patient cannot take a turn during post-stabilization
    // unconsciousness. Leave mortally wounded actors to the GM for Death Saves.
    const resting = () =>
      config(combat).enabled &&
      config(combat).firstAid &&
      eligible(c) &&
      !c.hidden &&
      !c.token.hidden &&
      !c.defeated &&
      !c.isDefeated &&
      roleOf(c) !== "manual" &&
      recovering(c.actor);
    if (
      automatic &&
      resting() &&
      combat.turns.some((x) => x !== c && available(x))
    ) {
      const current = turnKey(combat),
        serial = this.version;
      this.note(c.token.name + " · " + t("outCold"));
      await delay(this.delay);
      if (
        this.auto &&
        serial === this.version &&
        this.usable() &&
        turnKey(combat) === current &&
        resting()
      )
        await combat.nextTurn();
      return;
    }
    if (!this.usableUnit(c)) return this.stop(false, blockedReason(c));
    if (!turnAllowed(combat.round, c.getFlag(sys, "npcTurn")))
      return this.stop(false, "spent");
    this.busy = true;
    const serial = ++this.version,
      key = turnKey(combat),
      order = roleOf(c);
    const interrupted = new Promise((resolve) => {
      this.wake = resolve;
    });
    const verify = () => {
      if (serial !== this.version) throw cancelled;
      if (
        !this.usable() ||
        !this.usableUnit(c) ||
        !combat.started ||
        key !== turnKey(combat) ||
        order !== roleOf(c)
      )
        throw Error(t("pauseReason"));
    };
    const wait = async (text) => {
      verify();
      this.note(text);
      await Promise.race([delay(this.delay), interrupted]);
      verify();
    };
    const token = c.token;
    let here = { x: token._source.x, y: token._source.y };
    const guard = () => {
      verify();
      if (!samePosition(token, here)) throw Error(t("pauseReason"));
    };
    const move = async (path) => {
      if (!path.length) return;
      guard();
      const { board, self } = battlefield(c);
      let from = self.p;
      for (const to of path) {
        if (!board.free(from, to)) throw Error(t("pauseReason"));
        from = to;
      }
      const waypoints = path.map((p) => ({
        ...board.top(p),
        explicit: true,
        checkpoint: true,
      }));
      this.moving = token;
      const complete = await token.move(waypoints, { showRuler: false });
      this.moving = null;
      verify();
      here = waypoints.at(-1);
      if (!complete || !samePosition(token, here))
        throw Error(t("pauseReason"));
    };
    try {
      const plan = this.preview();
      if (!plan) {
        this.stop(false, "noTarget");
        return;
      }
      this.path = plan;
      await wait(c.token.name + " · " + this.describe(plan));
      guard();
      if (!turnAllowed(combat.round, c.getFlag(sys, "npcTurn")))
        throw Error(t("spent"));
      // Claim once before the first mutation. Interrupted turns stay manual, also after reload.
      await c.setFlag(sys, "npcTurn", { round: combat.round });
      guard();
      this.path = null;
      await move(plan.move);
      guard();
      if (plan.net)
        await playNetTurn(c, plan, this.focus, guard, wait, (s) =>
          this.note(s),
        );
      const area = ["grenade", "suppress"].includes(plan.action);
      const burst = plan.action === "burst";
      if (plan.care && plan.action !== "rescueRun") {
        if (plan.move.length) await wait(this.describe({ ...plan, meters: 0 }));
        guard();
        const result = await treat(c, plan, guard);
        verify();
        this.note(result);
      }
      if (plan.action === "breach") {
        for (let i = 0; i < plan.weapon.shots; i++) {
          if (i || plan.move.length)
            await wait(t("breach") + " · " + (i + 1) + "/" + plan.weapon.shots);
          guard();
          const shot = await breakCover(c, plan);
          verify();
          this.note(shot.result);
          if (shot.stop) break;
        }
      }
      if (area) {
        const preview = (center) => {
          if (this.version !== serial) return;
          this.path = { ...plan, center, move: [] };
          this.paint();
        };
        preview(plan.center);
        if (plan.move.length) await wait(this.describe({ ...plan, meters: 0 }));
        guard();
        const result = await resolveArea(c, plan, this.mode, preview);
        verify();
        this.path = null;
        this.note(result);
      }
      if (plan.action === "attack" || burst) {
        const target = combat.combatants.get(plan.target);
        for (let i = 0; i < plan.weapon.shots; i++) {
          if (!available(target)) break;
          if (i || plan.move.length)
            await wait(
              t(plan.action) +
                " " +
                (i + 1) +
                "/" +
                plan.weapon.shots +
                " · " +
                plan.weapon.name +
                " → " +
                target.token.name,
            );
          guard();
          if (!line(c, target, plan.weapon.id, burst))
            throw Error(t("pauseReason"));
          const shot = await strike(
            c,
            target,
            plan.weapon,
            this.mode,
            guard,
            interrupted,
            burst,
          );
          verify();
          this.note(
            token.name +
              " → " +
              target.token.name +
              " · " +
              shot.total +
              "/" +
              shot.dv +
              " · " +
              shot.result,
          );
          if (shot.jam) break;
        }
      }
      if (area || plan.action === "attack" || burst) {
        guard();
        if (config(combat).enabled && config(combat).team) {
          await c.setFlag(sys, "npcOrder", {
            round: combat.round,
            target: plan.target,
            action: plan.action,
            area: plan.area ?? [],
          });
          guard();
        }
        if (plan.back.length) {
          await wait(t(plan.cover ? "cover" : "move"));
          await move(plan.back);
        }
      } else if (["reload", "unjam"].includes(plan.action)) {
        if (plan.move.length)
          await wait(t(plan.action) + " · " + plan.weapon.name);
        guard();
        const item = c.actor.items.get(plan.weapon.id);
        if (
          !weaponList(
            c.actor,
            config(combat).enabled ? config(combat) : null,
          ).some((w) => w.id === item?.id && w.service === plan.action)
        )
          throw Error(t("pauseReason"));
        if (plan.action === "reload") {
          const ammo = magazineFor(item, config(combat));
          if (!ammo) throw Error(t("pauseReason"));
          if (!item.getInstalledItems("ammo").length) {
            const installed = await item.installItems([ammo]);
            if (!installed) throw Error(t("pauseReason"));
          }
          const gun = c.actor.items.get(item.id);
          if (!gun.getInstalledItems("ammo").length)
            throw Error(t("pauseReason"));
          await gun.reload();
          if (!c.actor.items.get(item.id).system.magazine.value)
            throw Error(t("pauseReason"));
        } else await item.unsetFlag(sys, "npcJam");
      }
      guard();
      if (this.auto) {
        await wait(t("next") + " · " + token.name);
        guard();
        await combat.nextTurn();
      } else this.note(t("done"));
    } catch (e) {
      if (e !== cancelled && serial === this.version) {
        console.warn("CPR NPC", e);
        this.stop(false, "pauseReason");
        ui.notifications.warn(e.message ?? t("pauseReason"));
      }
    } finally {
      this.path = null;
      this.wake = null;
      this.busy = false;
      this.moving = null;
      this.paint();
    }
  }
}
