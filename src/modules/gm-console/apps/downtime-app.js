import { usePlan, checkDeadlines } from "../../ops/work.js";
import { enabled } from "../../system/corgo/rules.js";
import {
  CSS_ROOT,
  SYSTEM_ID,
  TEMPLATE_BASE,
  esc,
  formatEb,
  refuse,
} from "../core/util.js";
import { postSimpleCard } from "../core/cards.js";
import SystemAdapter from "../system-adapter.js";
import { isEra2077 } from "../../system/era-2077.js";
import { ledgerChange } from "../../actor/blocks/actor-ledger.js";
import CPRMod from "../../rolls/cpr-modifiers.js";
import {
  woundFactor,
  damaged,
  roles,
  environment,
  pay,
  medicalRank,
  humanity,
  planFor,
  quote,
  validate,
} from "../core/downtime.js";
import { check } from "../../combat/npc-actions.js";
import { supplies } from "../../combat/npc-care.js";
import { woundDV } from "../../combat/npc-triage.js";
import { restoreArmor } from "../../actor/sheet/blocks/character/character-equipment.js";

import { dt, labels } from "./downtime-text.js";

const { ApplicationV2, HandlebarsApplicationMixin, DialogV2 } =
  foundry.applications.api;
export const DOWNTIME_APP_ID = SYSTEM_ID + "-downtime";
const activities = [
  "none",
  "hustle",
  "heal",
  "therapy",
  "therapyHeavy",
  "repair",
  "market",
  "laylow",
  "train",
];
const period = () =>
  game.time.components.year + "-" + (game.time.components.month + 1);
const signed = (n) => (n > 0 ? "+" + n : String(n));
const pick = (key, label, value) => ({ key, label, selected: key === value });
const flag = "flags." + SYSTEM_ID + ".downtime.";
function doctorBase(actor) {
  const mods = CPRMod.getAllModifiers(
    Array.from(actor.allApplicableEffects()),
  ).filter((m) => !m.isSituational || m.onByDefault);
  return (
    actor.system.stats.tech.value +
    medicalRank(actor) +
    actor.getWoundStateMods() +
    ["medicalTechSkill", "allActions"].reduce(
      (n, k) =>
        n +
        CPRMod.getRelevantMods(mods, k).reduce(
          (a, m) => a + Number(m.value),
          0,
        ),
      0,
    )
  );
}
function details(actor, p, q, party) {
  const history = actor.flags?.[SYSTEM_ID]?.downtime ?? {};
  const { hp, humanity: hum } = actor.system.derivedStats;
  const conditions = Object.entries(environment).map(([key, v]) => ({
    key,
    label: dt(key),
    value: signed(v) + "d6",
    checked: p.conditions[key],
    loss: v < 0,
  }));
  const preview = [];
  if (p.activity === "hustle" && q.role) {
    const pays = [1, 2, 3, 4, 5, 6].map((face) =>
      pay(q.role.key, q.role.rank, face),
    );
    preview.push(
      dt("weeks") +
        " " +
        q.weeks +
        " · " +
        Math.min(...pays) * q.weeks +
        "–" +
        formatEb(Math.max(...pays) * q.weeks),
    );
  }
  if (q.therapy)
    preview.push(
      dt("week") +
        " · +" +
        q.dice +
        "d6 · " +
        formatEb(q.fee) +
        (p.doctor ? " · DV " + q.dv : ""),
    );
  if (p.activity === "heal" && p.stable)
    preview.push("+" + q.healed + " " + dt("hp"));
  if (q.repair)
    preview.push(
      dt("basicTech") +
        " · DV " +
        q.repair.dv +
        " · " +
        (q.repair.hours >= 24
          ? q.repair.hours / 24 + " " + dt("abbrev")
          : q.repair.hours + " " + dt("hours")),
    );
  if (activities.indexOf(p.activity) >= 6) preview.push(dt("manual"));
  if (p.month)
    preview.push(
      "−" +
        q.env.loss +
        "d6 / +" +
        q.env.gain +
        "d6 " +
        dt("hum") +
        (q.env.bonus ? " · " + dt("bonus") : ""),
    );
  return {
    id: actor.id,
    name: actor.name,
    img: actor.img,
    meta:
      dt("hp") +
      " " +
      hp.value +
      "/" +
      hp.max +
      " · " +
      dt("hum") +
      " " +
      hum.value +
      "/" +
      hum.max +
      " · " +
      formatEb(actor.system.wealth.value),
    p,
    hustle: p.activity === "hustle",
    heal: p.activity === "heal",
    dv:
      p.activity === "heal" && !p.stable && !actor.statuses.has("dead")
        ? woundDV(hp.value, hp.max)
        : null,
    repair: p.activity === "repair",
    armor: damaged(actor).map((i) =>
      pick(i.id, i.name + " · " + formatEb(i.system.price.market), p.armor),
    ),
    therapy: q.therapy,
    allowDrug: enabled("therapy"),
    cost: q.cost ? formatEb(q.cost) : "",
    preview: preview.join("   /   "),
    housing: formatEb(q.bills.housing),
    food: formatEb(q.bills.food),
    paidHousing: history.housing === period(),
    paidFood: history.food === period(),
    settled: history.environment === period(),
    options: activities.map((key) => pick(key, dt(key), p.activity)),
    roles: roles(actor).map((r) => pick(r.id, r.name + " · " + r.rank, p.role)),
    doctors: [
      pick("", dt("clinic"), p.doctor),
      ...party
        .filter((a) => a !== actor && medicalRank(a) > 0)
        .map((a) =>
          pick(a.id, a.name + " · " + signed(doctorBase(a)), p.doctor),
        ),
    ],
    events: [0, -1, -2, -3, 1, 2, 3].map((n) =>
      pick(
        n,
        n
          ? signed(n) + "d6 · " + dt((n < 0 ? "harm" : "joy") + Math.abs(n))
          : dt("skip"),
        p.event,
      ),
    ),
    losses: conditions.filter((c) => c.loss),
    gains: conditions.filter((c) => !c.loss),
  };
}
async function resolve(actor, p, q, party) {
  const update = { _id: actor.id },
    pieces = [],
    rolls = [];
  const roll = async (formula) => {
    const r = await new foundry.dice.Roll(formula).evaluate();
    rolls.push(r);
    return r.total;
  };
  const hum = actor.system.derivedStats.humanity;
  let value = hum.value;
  let repair = null;
  function apply(label, change, formula) {
    const result = humanity(value, hum.max, change);
    value = result.value;
    update["system.derivedStats.humanity.value"] = value;
    update["system.stats.emp.value"] = result.emp;
    pieces.push(
      label +
        " (" +
        formula +
        ") → " +
        signed(result.delta) +
        " " +
        dt("hum") +
        " · " +
        value +
        "/" +
        hum.max +
        " · " +
        dt("emp") +
        " " +
        result.emp,
    );
  }
  const money = [];
  for (const key of ["housing", "food"]) {
    if (!p[key]) continue;
    update[flag + key] = period();
    const label = dt(key === "housing" ? "housingOnly" : "foodOnly");
    pieces.push(label + " −" + formatEb(q.bills[key]));
    money.push([-q.bills[key], label + " " + period()]);
  }
  if (p.month) {
    update[flag + "environment"] = period();
    const loss = q.env.loss ? await roll(q.env.loss + "d6") : 0;
    const gain = q.env.gain ? await roll(q.env.gain + "d6") : 0;
    apply(dt("month"), gain - loss, "−" + loss + " / +" + gain);
  }
  if (p.activity === "hustle") {
    const results = [];
    let total = 0;
    for (let i = 0; i < q.weeks; i++) {
      const face = await roll("1d6"),
        amount = pay(q.role.key, q.role.rank, face);
      total += amount;
      results.push(face + " → " + amount);
    }
    pieces.push(
      dt("hustle") +
        " · " +
        q.role.name +
        " " +
        q.role.rank +
        " (" +
        results.join(", ") +
        ") +" +
        formatEb(total),
    );
    money.push([total, dt("hustle") + " · " + q.weeks + " × 1d6"]);
  } else if (p.activity === "heal") {
    const hp = actor.system.derivedStats.hp;
    if (q.healed) {
      update["system.derivedStats.hp.value"] = hp.value + q.healed;
      update["flags." + SYSTEM_ID + ".npcCare.stable"] = true;
    }
    pieces.push(dt("heal") + " +" + q.healed + " " + dt("hp"));
  } else if (q.repair) {
    const item = actor.items.get(p.armor);
    const skill = check(actor, "basicTech");
    await skill.roll();
    rolls.push(skill);
    const ok = skill.resultTotal > q.repair.dv;
    if (ok) repair = () => restoreArmor(actor, item);
    pieces.push(
      dt("repair") +
        " · " +
        item.name +
        " · " +
        skill.resultTotal +
        " / DV " +
        q.repair.dv +
        " · " +
        dt(ok ? "success" : "fail"),
    );
  } else if (q.therapy) {
    const name = dt(p.activity);
    if (value >= hum.max) pieces.push(dt("full"));
    else {
      money.push([-q.fee, name]);
      pieces.push(name + " −" + formatEb(q.fee));
      let ok = true;
      if (p.doctor) {
        const doctor = party.find((a) => a.id === p.doctor);
        const resultCheck = await roll(
          "1d10red + " +
            (doctorBase(doctor) + (enabled("therapy") && p.drug ? 2 : 0)),
        );
        ok = resultCheck > q.dv;
        pieces.push(
          doctor.name +
            " " +
            resultCheck +
            " / DV " +
            q.dv +
            " · " +
            dt(ok ? "success" : "fail"),
        );
      }
      if (ok) apply(name, await roll(q.dice + "d6"), q.dice + "d6");
    }
  } else if (p.activity !== "none") pieces.push(dt(p.activity));
  if (p.event)
    apply(
      dt("event"),
      Math.sign(p.event) * (await roll(Math.abs(p.event) + "d6")),
      signed(p.event) + "d6",
    );
  if (p.note) pieces.push(p.note);
  let ledger = actor.system.wealth;
  for (const [delta, reason] of money) {
    if (!delta) continue;
    const fields = ledgerChange(
      { system: { wealth: ledger } },
      "wealth",
      delta,
      reason,
    );
    Object.assign(update, fields);
    ledger = {
      value: fields["system.wealth.value"],
      transactions: fields["system.wealth.transactions"],
    };
  }
  return {
    update,
    repair,
    rolls,
    line: pieces.length
      ? "<li><strong>" +
        esc(actor.name) +
        "</strong> · " +
        pieces.map(esc).join(" · ") +
        "</li>"
      : "",
  };
}

export class DowntimeApp extends HandlebarsApplicationMixin(ApplicationV2) {
  days = 7;
  planByActor = new Map();
  busy = false;
  static DEFAULT_OPTIONS = {
    id: DOWNTIME_APP_ID,
    classes: ["cpr", CSS_ROOT],
    window: {
      title: "CPR.downtime.title",
      icon: "fa-solid fa-calendar-week",
      resizable: true,
    },
    position: { width: 830, height: 660 },
    actions: {
      setDays: DowntimeApp.#onSetDays,
      stabilize: DowntimeApp.#stabilize,
      runDowntime: DowntimeApp.#onRunDowntime,
    },
  };
  static PARTS = {
    main: {
      template: `${TEMPLATE_BASE}/apps/gm-console/downtime.hbs`,
      scrollable: [".gmc-scroll"],
    },
  };
  static open() {
    if (!game.user?.isGM) return refuse(dt("gm"));
    const existing = foundry.applications.instances?.get(DOWNTIME_APP_ID);
    if (existing) {
      existing.render({ force: true });
      existing.bringToFront();
      return existing;
    }
    const app = new this({ window: { title: dt("title") } });
    app.render({ force: true });
    return app;
  }
  async _prepareContext() {
    const party = SystemAdapter.getPartyActors();
    const era = isEra2077();
    const heroes = party.map((a) => {
      const history = a.flags?.[SYSTEM_ID]?.downtime ?? {};
      if (!this.planByActor.has(a.id) || this.reviewPeriod !== period()) {
        const initial = planFor(a);
        usePlan(a, initial);
        const { year, month } = game.time.components;
        const previous = month
          ? year + "-" + month
          : year - 1 + "-" + game.time.calendar.months.values.length;
        initial.conditions.wounds = woundFactor(history.injuries, previous);
        this.planByActor.set(a.id, initial);
      }
      const p = this.planByActor.get(a.id);
      if (p.hpAtReview !== a.system.derivedStats.hp.value) {
        p.hpAtReview = a.system.derivedStats.hp.value;
        p.stable = Boolean(a.flags?.[SYSTEM_ID]?.npcCare?.stable);
      }
      if (history.housing === period()) p.housing = false;
      if (history.food === period()) p.food = false;
      if (history.environment === period()) p.month = false;
      if (!era) {
        p.event = 0;
        p.month = false;
      }
      if (
        p.activity === "repair" &&
        !damaged(a).some((i) => i.id === p.armor)
      ) {
        p.armor = damaged(a)[0]?.id ?? "";
        p.half = false;
      }
      return details(a, p, quote(a, p, this.days), party);
    });
    const errors = validate(party, this.planByActor, this.days, period(), era);
    for (const h of heroes)
      if (errors.has(h.id)) h.error = dt(errors.get(h.id));
    this.reviewPeriod = period();
    this.snapshot = this.#signature();
    return {
      t: labels(),
      heroes,
      days: this.days,
      era,
      month: game.time.components.month + 1,
      invalid: errors.size > 0 || !heroes.length,
      dateLabel: SystemAdapter.getDateLabel(),
    };
  }
  #signature() {
    return JSON.stringify([
      this.days,
      game.time.worldTime,
      isEra2077(),
      SystemAdapter.getPartyActors().map((a) => [
        a.id,
        a._stats.modifiedTime,
        a.system.wealth.value,
        a.system.derivedStats.hp.value,
        a.system.derivedStats.humanity.value,
        roles(a),
        damaged(a).map((i) => [i.id, i.system.price.market]),
        monthlySignature(a),
      ]),
    ]);
  }
  _onRender() {
    const root = this.element;
    const input = root.querySelector('[data-dt="days"]');
    input.addEventListener("change", () => {
      this.days = Math.clamp(Math.trunc(Number(input.value) || 0), 0, 90);
      this.render();
    });
    for (const el of root.querySelectorAll("[data-field]")) {
      const plan = this.planByActor.get(
        el.closest("[data-dt-actor]").dataset.dtActor,
      );
      el.addEventListener(el.type === "text" ? "input" : "change", () => {
        const k = el.dataset.field;
        if (el.hasAttribute("data-condition")) plan.conditions[k] = el.checked;
        else
          plan[k] =
            el.type === "checkbox"
              ? el.checked
              : k === "event"
                ? Number(el.value)
                : el.value;
        if (k === "activity") {
          if (el.value === "repair") plan.half = false;
          plan.doctor = "";
          plan.drug = false;
        }
        if (k === "doctor") plan.drug = false;
        if (k === "armor") plan.half = false;
        if (k !== "note") this.render();
      });
    }
  }
  static #onSetDays(_ev, target) {
    this.days = Number(target.dataset.days);
    this.render();
  }
  static async #stabilize(_event, target) {
    if (!game.user?.isGM || this.busy) return;
    this.busy = true;
    try {
      const party = SystemAdapter.getPartyActors();
      const patient = party.find(
        (o) => o.id === target.closest("[data-dt-actor]").dataset.dtActor,
      );
      if (
        !patient ||
        patient.statuses.has("dead") ||
        this.snapshot !== this.#signature()
      )
        return refuse(dt("stale"));
      const hp = patient.system.derivedStats.hp;
      const dv = woundDV(hp.value, hp.max);
      if (!dv || patient.flags?.[SYSTEM_ID]?.npcCare?.stable)
        return refuse(dt("stale"));
      const candidates = party
        .filter(
          (o) =>
            !o.statuses.has("dead") &&
            !o.statuses.has("unconscious") &&
            (o === patient || o.system.derivedStats.hp.value > 0),
        )
        .map((o) => ({ actor: o, ...supplies(o) }))
        .sort((l, r) => r.base - l.base);
      if (!candidates.length) return refuse(dt("unsafe"));
      const options = candidates
        .map(
          (o) =>
            '<option value="' +
            esc(o.actor.id) +
            '">' +
            esc(
              o.actor.name +
                " · " +
                dt(o.skill) +
                " " +
                signed(o.base) +
                (o.bag ? "" : " · " + dt("noKit") + " −2"),
            ) +
            "</option>",
        )
        .join("");
      const selected = await DialogV2.wait({
        window: { title: dt("stabilize") + " · DV " + dv },
        content:
          "<p>" +
          esc(dt("patient") + " · " + patient.name) +
          "</p><select name='provider'>" +
          options +
          "</select><p>" +
          esc(dt("reroll")) +
          "</p>",
        buttons: [
          {
            action: "aid",
            label: dt("attempt"),
            callback: (_e, b) => b.form.querySelector("select").value,
          },
          {
            action: "cancel",
            label: game.i18n.localize("CPR.dialog.common.cancel"),
            callback: () => false,
          },
        ],
        modal: true,
        rejectClose: false,
      });
      if (!selected) return;
      const provider = candidates.find((o) => o.actor.id === selected);
      if (!provider || this.snapshot !== this.#signature())
        return refuse(dt("stale"));
      const skill = check(provider.actor, provider.skill);
      if (!provider.bag) skill.addMod([{ value: -2, source: dt("noKit") }]);
      await skill.roll();
      if (this.snapshot !== this.#signature()) return refuse(dt("stale"));
      const ok = skill.resultTotal > dv;
      if (ok) {
        const patch = { ["flags." + SYSTEM_ID + ".npcCare.stable"]: true };
        if (dv === 15) {
          patch["system.derivedStats.hp.value"] = 1;
          patch["system.derivedStats.deathSave.penalty"] = 0;
        }
        await patient.update(patch);
        this.planByActor.get(patient.id).stable = true;
        if (dv === 15)
          await patient.createEmbeddedDocuments("ActiveEffect", [
            {
              name: dt("outCold"),
              img: "icons/svg/unconscious.svg",
              statuses: ["unconscious"],
              transfer: false,
              flags: {
                [SYSTEM_ID]: {
                  npcTherapy: {
                    kind: "outCold",
                    until: game.time.worldTime + 60,
                  },
                },
              },
            },
          ]);
      }
      await postSimpleCard(
        patient,
        dt("stabilize") + " · " + patient.name,
        esc(
          provider.actor.name +
            " · " +
            dt(provider.skill) +
            " " +
            skill.resultTotal +
            " / DV " +
            dv +
            " · " +
            dt(ok ? "success" : "fail") +
            (ok && dv === 15 ? " · " + dt("outCold") : ""),
        ),
        { rolls: [skill] },
      );
    } finally {
      this.busy = false;
      this.render();
    }
  }
  static async #onRunDowntime() {
    if (!game.user?.isGM || this.busy) return;
    this.busy = true;
    let committed = false;
    try {
      const party = SystemAdapter.getPartyActors();
      if (!party.length) return refuse(dt("noParty"));
      const { days, snapshot } = this;
      if (snapshot !== this.#signature()) return refuse(dt("stale"));
      if (!(await checkDeadlines(days))) return;
      const plans = structuredClone(this.planByActor);
      const errors = validate(party, plans, days, period(), isEra2077());
      if (errors.size) return refuse(dt(errors.values().next().value));
      const entries = party
        .map((a) => [a, plans.get(a.id)])
        .filter(
          ([, p]) =>
            p.activity !== "none" ||
            p.food ||
            p.housing ||
            p.month ||
            p.event ||
            p.note ||
            p.proposal,
        );
      if (!days && !entries.length) return refuse(dt("empty"));
      const summary = entries.map(([a, p]) => {
        const q = quote(a, p, days);
        return (
          "<li>" +
          esc(
            [
              a.name,
              dt(p.activity),
              details(a, p, q, party).preview,
              p.event ? signed(p.event) + "d6 " + dt("hum") : "",
              q.cost ? "−" + formatEb(q.cost) : "",
            ]
              .filter(Boolean)
              .join(" · "),
          ) +
          "</li>"
        );
      });
      const title =
        dt("title") +
        " · " +
        (days ? "+" + days + " " + dt("abbrev") : dt("noTime"));
      const ok = await DialogV2.confirm({
        window: { title: dt("confirm") },
        content:
          "<strong>" +
          esc(title) +
          "</strong><ul>" +
          summary.join("") +
          "</ul>",
        modal: true,
        rejectClose: false,
      });
      if (!ok) return;
      if (snapshot !== this.#signature()) return refuse(dt("stale"));
      const results = [];
      for (const [a, p] of entries)
        results.push(await resolve(a, p, quote(a, p, days), party));
      if (snapshot !== this.#signature()) return refuse(dt("stale"));
      for (const [a, p] of entries) {
        if (!p.proposal) continue;
        if (a.getFlag(SYSTEM_ID, "playerPlan")?.id !== p.proposal)
          return refuse(dt("stale"));
        const result = results.find((r) => r.update?._id === a.id);
        if (result) result.update["flags." + SYSTEM_ID + ".playerPlan"] = null;
      }
      const updates = results
        .map((r) => r.update)
        .filter((u) => Object.keys(u).length > 1);
      if (updates.length) {
        const changed =
          await CONFIG.Actor.documentClass.updateDocuments(updates);
        committed = true;
        if (changed.length !== updates.length) throw Error(dt("partial"));
      }
      for (const result of results)
        if (result.repair) {
          committed = true;
          await result.repair();
        }
      this.planByActor.clear();
      this.days = 0;
      if (days) await SystemAdapter.advanceTime(days * 86400);
      committed = true;
      await postSimpleCard(
        null,
        title,
        "<ul>" + results.map((r) => r.line).join("") + "</ul>",
        {
          icon: "fa-solid fa-calendar-week",
          rolls: results.flatMap((r) => r.rolls),
        },
      );
    } catch (e) {
      console.error(e);
      if (committed) {
        this.planByActor.clear();
        this.days = 0;
      }
      ui.notifications.error(dt(committed ? "partial" : "failed"));
    } finally {
      this.busy = false;
      this.render();
    }
  }
}
function monthlySignature(a) {
  return [
    a.system.lifestyle.housing.cost,
    a.system.lifestyle.lifeStyle.cost,
    a.flags?.[SYSTEM_ID]?.downtime,
  ];
}
export default DowntimeApp;
