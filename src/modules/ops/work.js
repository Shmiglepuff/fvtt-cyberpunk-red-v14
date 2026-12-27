import { feature } from "../night-city/registry.js";
import {
  t,
  esc,
  read,
  prompt,
  select,
  field,
  update,
  line,
  id,
  serial,
  sys,
  warn,
  input,
  record,
  active,
  check,
  button,
  menu,
  on,
} from "./core.js";
import { ledgerChange } from "../actor/blocks/actor-ledger.js";
import { repairQuote, medicalRank } from "../gm-console/core/downtime.js";
import { materials, models } from "../system/corgo/rules.js";
import { getEffectiveArmorMax } from "../actor/blocks/actor-armor-queries.js";
const types = [
  "make",
  "upgrade",
  "repair",
  "medicine",
  "software",
  "treat",
  "service",
];
const choices = ["none", "heal", "hustle", "therapy", "therapyHeavy", "repair"];
const jobs = (a) => read(a, "projects") ?? [];
const now = () => game.time.worldTime;
const list = (a) =>
  a.items.filter((i) =>
    [
      "weapon",
      "armor",
      "ammo",
      "program",
      "gear",
      "drug",
      "vehicle",
      "itemUpgrade",
      "criticalInjury",
      "cyberware",
    ].includes(i.type),
  );
export function progress(job, time) {
  if (job.start == null) return 0;
  return Math.min(1, Math.max(0, (time - job.start) / (job.hours * 3600)));
}
export function schedule(entries, job, time) {
  const start = entries
    .filter((j) => j.start != null)
    .reduce((n, j) => Math.max(n, j.start + j.hours * 3600), time);
  return { ...job, start };
}
const replace = (a, j, next) =>
  jobs(a).flatMap((x) => (x.id === j.id ? (next ? [next] : []) : [x]));
function assertLive(a, j) {
  if (
    !active() ||
    !a.isOwner ||
    !on("Work") ||
    JSON.stringify(jobs(a).find((x) => x.id === j.id)) !== JSON.stringify(j)
  )
    throw Error(t("stale"));
}
export function charge(a, n, reason) {
  if (!Number.isSafeInteger(n) || n < 0 || n > a.system.wealth.value)
    throw new Error(t("funds"));
  return n ? ledgerChange(a, "wealth", -n, reason) : {};
}
export async function plan(a) {
  const f = await prompt(
    t("plan"),
    select(
      "activity",
      choices.map((k) => [k, game.i18n.localize("CPR.downtime." + k)]),
    ) +
      select("doctor", [
        ["", "—"],
        ...game.actors
          .filter(
            (x) =>
              x !== a && x.visible && x.type === "character" && medicalRank(x),
          )
          .map((x) => [x.id, x.name]),
      ]) +
      check("food") +
      check("housing") +
      input("note"),
  );
  if (!f || !a.isOwner) return;
  await a.setFlag(sys, "playerPlan", { ...f, at: now(), id: id() });
  await notify(
    a,
    t("plan") + " · " + game.i18n.localize("CPR.downtime." + f.activity),
  );
}
export function usePlan(a, initial) {
  const p = read(a, "playerPlan");
  if (!on("Work") || !p || !choices.includes(p.activity)) return;
  Object.assign(initial, {
    activity: p.activity,
    note: String(p.note ?? "").slice(0, 140),
    food: !!p.food,
    housing: !!p.housing,
    doctor: typeof p.doctor === "string" ? p.doctor : "",
    proposal: p.id,
  });
}
export async function checkDeadlines(days) {
  const key = "cpr-night-city-map";
  if (!days || !game.settings.settings.has(key + ".agenda")) return true;
  const start = now() + game.settings.get(key, "cityEpoch");
  const rows = (game.settings.get(key, "agenda")?.events ?? []).filter((e) => {
    const date = Date.parse(e.at + ":00Z") / 1000;
    return (
      e.kind === "deadline" &&
      !e.done &&
      date > start &&
      date <= start + days * 86400
    );
  });
  return (
    !rows.length ||
    !!(await prompt(
      t("deadlines"),
      rows.map((e) => line(e.title, e.at)).join(""),
      "continue",
    ))
  );
}
export function notify(a, text) {
  const users = game.users
    .filter((u) => u.isGM || a.testUserPermission(u, "OWNER"))
    .map((u) => u.id);
  return ChatMessage.create({
    whisper: users,
    content: "<b>" + esc(a.name) + "</b> · " + esc(text),
  });
}
export async function requestJob(a, preset = {}) {
  const units = read(a, "fleet") ?? [];
  const options = [
    ["", "—"],
    ...list(a).map((i) => [i.id, i.name]),
    ...units.map((d) => ["unit-" + d.id, d.name]),
  ];
  const pick = preset.target
    ? { target: preset.target, kind: preset.kind }
    : await prompt(
        t("work"),
        select(
          "kind",
          types.map((k) => [k, t(k), k === preset.kind]),
        ) + select("target", options),
      );
  if (!pick) return;
  const item = a.items.get(pick.target),
    unit = units.find((x) => "unit-" + x.id === pick.target);
  const price = Number(preset.price || item?.system.price?.market || 100);
  const quote = repairQuote(price) ?? { hours: 1, dv: 9 };
  const cost =
    pick.kind === "make"
      ? materials(price).make
      : pick.kind === "upgrade"
        ? price
        : 0;
  const supply = a.items.filter((i) => i.system.amount > 0 && i !== item);
  const f = await prompt(
    t(pick.kind),
    input("name", preset.name || item?.name || unit?.name || t(pick.kind)) +
      input("hours", preset.hours || quote.hours, "number", 1, 100000) +
      input("cost", preset.cost ?? cost, "number") +
      input("dv", preset.dv ?? quote.dv, "number", 0, 100) +
      select("supply", [
        ["", "—"],
        ...supply.map((i) => [i.id, i.name + " ×" + i.system.amount]),
      ]) +
      input("amount", 1, "number", 1) +
      input("note", preset.note || ""),
  );
  if (!f?.name.trim() || !a.isOwner || !on("Work")) return;
  const job = {
    ...pick,
    ...f,
    id: id(),
    start: null,
    hours: Number(f.hours),
    cost: Number(f.cost),
    amount: Number(f.amount),
  };
  await serial(a.uuid, async () => {
    if (jobs(a).length >= 30) throw Error(t("full"));
    await a.setFlag(sys, "projects", [...jobs(a), job]);
  });
  await notify(a, t("work") + " · " + job.name);
}
async function approve(a, j) {
  const supply = a.items.get(j.supply);
  const f = await prompt(
    t("approve"),
    line(t(j.kind), j.name) +
      line(t("difficultyShort") + " " + j.dv, j.note) +
      line(
        t("supply"),
        j.supply ? (supply?.name ?? "—") + " ×" + j.amount : "—",
      ) +
      input("hours", j.hours, "number", 1, 100000) +
      input("cost", j.cost, "number") +
      check("accept"),
  );
  if (!f?.accept) return;
  await serial(a.uuid, async () => {
    assertLive(a, j);
    const next = schedule(
      jobs(a),
      { ...j, hours: Number(f.hours), cost: Number(f.cost) },
      now(),
    );
    if (!Number.isSafeInteger(next.hours) || next.hours < 1)
      throw Error(t("stale"));
    const patch = charge(a, next.cost, j.name);
    if (j.supply) {
      const current = a.items.get(j.supply);
      if (
        !current ||
        !Number.isSafeInteger(j.amount) ||
        j.amount < 1 ||
        !(current.system.amount >= j.amount)
      )
        throw Error(t("funds"));
      patch.items = [
        {
          _id: current.id,
          system: { amount: current.system.amount - j.amount },
        },
      ];
    }
    await update(a, {
      ...patch,
      [field("projects")]: replace(a, j, next),
      ...record(a, {
        id: id(),
        kind: "work",
        title: j.name + " · −" + next.cost + " €$",
      }),
    });
  });
}
export async function issue(a, jobId, source) {
  const old = a.items.find((i) => read(i, "issued") === jobId);
  if (old) return old;
  const data = source.toObject();
  delete data._id;
  delete data.folder;
  delete data.ownership;
  data.flags ??= {};
  data.flags[sys] = { ...data.flags[sys], issued: jobId };
  if (data.system.equipped) data.system.equipped = "carried";
  if (data.system.installedItems?.list?.length) throw Error(t("complex"));
  const [doc] = await a.createEmbeddedDocuments("Item", [data], {
    CPRsplitStack: true,
  });
  if (!doc || read(doc, "issued") !== jobId) throw Error(t("failed"));
  return doc;
}
async function finish(a, j) {
  const target = a.items.get(j.target);
  const needs = ["make", "upgrade", "medicine", "software"].includes(j.kind);
  const items = game.items.filter((i) =>
    [
      "weapon",
      "ammo",
      "armor",
      "drug",
      "gear",
      "itemUpgrade",
      "program",
      "cyberware",
    ].includes(i.type),
  );
  const f = await prompt(
    t("complete"),
    line(j.name, j.note) +
      line(t("target"), target?.name ?? "—") +
      (needs
        ? select("result", [["", "—"], ...items.map((i) => [i.id, i.name])]) +
          input("uuid")
        : "") +
      (j.kind === "treat"
        ? input("healing", 0, "number", 0, a.system.derivedStats.hp.max) +
          check("cured")
        : "") +
      input("note") +
      check("accept"),
  );
  if (!f?.accept) return;
  await serial(a.uuid, async () => {
    assertLive(a, j);
    if (progress(j, now()) < 1) return warn("stale");
    const patch = {};
    if (needs) {
      const src = f.uuid
        ? await fromUuid(f.uuid.trim())
        : game.items.get(f.result);
      if (!src || src.documentName !== "Item" || src.parent || src.system.core)
        throw Error(t("chooseItem"));
      await issue(a, j.id, src);
    } else if (j.kind === "repair" || j.kind === "service") {
      const units = read(a, "fleet") ?? [];
      const d = units.find((x) => "unit-" + x.id === j.target);
      if (d) {
        const [, sp, hp] = models[d.model];
        patch[field("fleet")] = units.map((x) =>
          x === d
            ? {
                ...d,
                hp,
                sp,
                log: [...d.log.slice(-19), { at: now(), note: t("repair") }],
              }
            : x,
        );
      } else if (target?.type === "armor") {
        const system = {
          bodyLocation: { ablation: 0 },
          headLocation: { ablation: 0 },
        };
        if (target.system.isShield)
          system.shieldHitPoints = {
            value: getEffectiveArmorMax(target, "shield"),
          };
        patch.items = [{ _id: target.id, system }];
      } else if (target?.type === "vehicle") {
        patch.items = [
          {
            _id: target.id,
            flags: {
              [sys]: {
                garage: {
                  damage: 0,
                  log: [],
                  mods: read(target, "garage")?.mods ?? "",
                },
              },
            },
          },
        ];
      } else if (target?.type === "weapon") {
        patch.items = [
          {
            _id: target.id,
            flags: { [sys]: { servicedAt: now(), broken: false } },
          },
        ];
      } else throw Error(t("chooseItem"));
    } else if (j.kind === "treat") {
      const hp = a.system.derivedStats.hp;
      if (Number(f.healing) > 0)
        patch["system.derivedStats.hp.value"] = Math.min(
          hp.max,
          hp.value + Number(f.healing),
        );
      if (f.cured && target?.type === "criticalInjury")
        await a.deleteEmbeddedDocuments("Item", [target.id]);
    }
    await update(a, {
      ...patch,
      [field("projects")]: replace(a, j, null),
      ...record(a, {
        id: j.id,
        kind: j.kind === "treat" ? "treat" : "complete",
        title: j.name + " · " + f.note,
      }),
    });
    void import("../hooks/foundry/ui/interface-sounds.js").then((m) =>
      m.playInterfaceCue("enable"),
    );
    await notify(a, t("complete") + " · " + j.name);
  });
}
export function workshop(a) {
  const actions = { new: () => requestJob(a), plan: () => plan(a) };
  let html =
    '<div class="ops-grid">' + button("new") + button("plan") + "</div>";
  for (const [i, j] of jobs(a).entries()) {
    const pct = progress(j, now());
    html +=
      "<fieldset>" +
      line(
        j.name,
        j.cost +
          " €$ · " +
          j.hours +
          " " +
          t("hourUnit") +
          " · " +
          t("difficultyShort") +
          " " +
          j.dv,
      ) +
      line(t(j.kind), j.note) +
      (j.start == null
        ? t("waiting")
        : '<progress value="' +
          pct +
          '" max="1"></progress> ' +
          Math.floor(100 * pct) +
          "% · " +
          Math.ceil(Math.max(0, j.start + j.hours * 3600 - now()) / 3600) +
          " " +
          t("hourUnit"));
    if (active() && (j.start == null || pct === 1)) {
      actions["go" + i] = () =>
        j.start == null ? approve(a, j) : finish(a, j);
      html += button("go" + i, t(j.start == null ? "approve" : "complete"));
    }
    if (j.start == null || active()) {
      actions["cancel" + i] = async () => {
        if (!(await prompt(t("cancel"), line(j.name, t("noRefund"))))) return;
        await serial(a.uuid, async () => {
          if (j.start != null) assertLive(a, j);
          else if (!jobs(a).some((x) => x.id === j.id && x.start == null))
            return;
          await a.setFlag(sys, "projects", replace(a, j, null));
        });
      };
      html += button("cancel" + i, t("cancel"));
    }
    html += "</fieldset>";
  }
  return menu(a.name + " · " + t("work"), html, actions);
}
const agent = () => feature("cpr-agent-net")?.api;
function directRooms(a) {
  const api = agent();
  const owner = "actor-" + a.id;
  const sender = api?.getActivePersona?.()?.id;
  if (!sender || sender === owner) return [];
  return (api.getWorldState()?.chats ?? []).filter(
    (x) =>
      !x.isPublic &&
      x.memberIds?.length === 2 &&
      x.memberIds.includes(owner) &&
      x.memberIds.includes(sender),
  );
}
async function configureAlerts(a) {
  const chats = directRooms(a);
  const f = await prompt(
    t("medicalAlerts"),
    "<p>" +
      t("alertsHelp") +
      "</p>" +
      select("channel", [
        ["", "—"],
        ...chats.map((c) => [
          c.id,
          c.name || c.title || c.id,
          read(a, "medicalChat") === c.id,
        ]),
      ]),
  );
  if (f && active()) await a.setFlag(sys, "medicalChat", f.channel);
}
export async function alertPatient(a, msg) {
  await notify(a, msg);
  if (!active() || !read(a, "medicalChat")) return;
  const chat = directRooms(a).find((c) => c.id === read(a, "medicalChat"));
  if (chat)
    await agent().dispatch("sendMessage", { chatId: chat.id, text: msg });
}
export function clinic(a) {
  const hp = a.system.derivedStats.hp;
  const actions = {
    treat: () => requestJob(a, { kind: "treat", target: "patient" }),
  };
  let html =
    line(a.name, t("healthShort") + " " + hp.value + " / " + hp.max) +
    (a.isOwner ? button("treat") : "");
  for (const [i, x] of (a.itemTypes.criticalInjury ?? []).entries()) {
    const dv = [x.system.quickFix, x.system.treatment]
      .flatMap((o) =>
        Object.entries(o)
          .filter(([k, v]) => k.startsWith("dv") && v > 0)
          .map(([k, v]) => t(k) + " " + v),
      )
      .join(" · ");
    html +=
      line(x.name, dv) +
      (a.isOwner ? button("inj" + i, t("treat") + " · " + x.name) : "");
    actions["inj" + i] = () =>
      requestJob(a, { kind: "treat", target: x.id, note: dv });
  }
  html += line(
    t("inventory"),
    a.items
      .filter((i) => ["gear", "drug"].includes(i.type) && i.system.amount !== 0)
      .map((i) => i.name)
      .join(" · "),
  );
  html += line(
    t("chrome"),
    (a.itemTypes.cyberware ?? []).map((i) => i.name).join(" · "),
  );
  html += (read(a, "opsHistory") ?? [])
    .filter((x) => ["treat", "damage", "chrome"].includes(x.kind))
    .reverse()
    .map((x) => line(t(x.kind), x.title))
    .join("");
  if (active() && agent()) {
    actions.medicalAlerts = () => configureAlerts(a);
    html += button("medicalAlerts");
  }
  return menu(t("clinic"), html, actions);
}
