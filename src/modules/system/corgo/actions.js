import { pickUnit, saveUnit, deploy } from "../../ops/gear.js";
import { t, line, active, on, prompt } from "../../ops/core.js";
import {
  materials,
  companion,
  settings,
  groups,
  enabled,
  text,
  roleActions,
  models,
  caches,
  ignoreInjury,
  droneHit,
  bodyRequired,
} from "./rules.js";
import { tuningPart, original, iconic } from "./gear.js";
import { medicalRank, repairQuote } from "../../gm-console/core/downtime.js";
import { executeCartPurchase } from "../../apps/browser/cart/cart-checkout.js";

const esc = (x) => foundry.utils.escapeHTML(String(x));
const warn = (k) => ui.notifications.warn(text(k));
const input = (key, n, min = 0, max = 999) =>
  "<label>" +
  text(key) +
  '<input type="number" required name="' +
  key +
  '" min="' +
  min +
  '" max="' +
  max +
  '" value="' +
  n +
  '"></label>';
const tick = (key) =>
  '<label><input type="checkbox" name="' + key + '">' + text(key) + "</label>";
const select = (key, choices, selected = null) =>
  "<label>" +
  text(key) +
  '<select name="' +
  key +
  '">' +
  choices
    .map(
      ([id, label]) =>
        '<option value="' +
        esc(id) +
        (id === selected ? '" selected>' : '">') +
        esc(label) +
        "</option>",
    )
    .join("") +
  "</select></label>";
async function ask(title, content, submit = "roll") {
  return foundry.applications.api.DialogV2.wait({
    window: { title: text(title) },
    classes: ["cpr", "c77-prompt"],
    position: { width: 480 },
    rejectClose: false,
    content: '<div class="c77-fields">' + content + "</div>",
    buttons: [
      { action: "cancel", label: text("cancel"), callback: () => false },
      {
        action: "confirm",
        label: text(submit),
        default: true,
        callback: (_, button) => Object.fromEntries(new FormData(button.form)),
      },
    ],
  });
}
function can(actor, action) {
  return actor.isOwner && roleActions(actor)[action];
}
async function roll(actor, formula, label) {
  const r = await new foundry.dice.Roll(formula).evaluate();
  await r.toMessage({
    speaker: ChatMessage.getSpeaker({ actor }),
    flavor: esc(label(r.total)),
  });
  return r.total;
}
async function order(actor) {
  const entries = [];
  for (const pack of game.packs) {
    if (
      pack.documentName !== "Item" ||
      !pack.visible ||
      !/(?:gear|cyberdeck|upgrade|hardware|program|quick)/i.test(
        pack.collection,
      )
    )
      continue;
    const rows = await pack.getIndex({
      fields: ["system.price.market", "system.type"],
    });
    for (const row of rows) {
      if (
        !(
          row.type === "cyberdeck" ||
          row.type === "program" ||
          (row.type === "itemUpgrade" && row.system?.type === "cyberdeck")
        )
      )
        continue;
      const price = row.system?.price?.market;
      if (price >= 500 && price < 1000 && !iconic(row))
        entries.push([pack.getUuid(row._id), row.name + " · " + price + " €$"]);
    }
  }
  if (!entries.length) return warn("noStock");
  const pick = await ask(
    "order",
    select(
      "product",
      entries.sort((a, b) => a[1].localeCompare(b[1])),
    ),
    "next",
  );
  if (!pick || !can(actor, "order")) return;
  const doc = await foundry.utils.fromUuid(pick.product);
  if (
    !doc ||
    iconic(doc) ||
    doc.getPriceCategory(doc.system.price.market) !== "expensive"
  )
    return warn("noStock");
  await executeCartPurchase({
    cartActor: actor,
    cart: [{ uuid: doc.uuid, quantity: 1, price: doc.system.price.market }],
    render: () => {},
  });
}
async function project(actor, key) {
  const med = key === "therapy";
  const pattern =
    key === "chemistry"
      ? /chemistry|хими[яи]/iu
      : /electronics.*security|электроник.*безопасност/iu;
  const skill = actor.itemTypes.skill?.find(
    (i) => pattern.test(original(i)) || pattern.test(i.name),
  );
  if (!med && !skill) return warn("skillMissing");
  const stat = med ? "tech" : skill.system.stat;
  const base =
    (actor.getStat(stat) ?? 0) +
    (med ? medicalRank(actor) : Number(skill.system.level || 0)) +
    actor.getWoundStateMods();
  const fields = med
    ? "<p>" + text("synthesis") + "</p>"
    : select(
        "job",
        ["upgrade", "make", "invent"].map((x) => [x, text(x)]),
      ) +
      select(
        "price",
        [10, 20, 50, 100, 500, 1000, 5000, 10000].map((x) => [
          x,
          x + " €$ · " + text("dv") + " " + repairQuote(x).dv,
        ]),
      );
  const f = await ask(
    key,
    fields +
      "<p>" +
      text("projectHint") +
      "</p>" +
      input("modifier", 0, -99, 99),
  );
  if (!f || !can(actor, key)) return;
  const dv = med ? 15 : repairQuote(Number(f.price)).dv;
  const title = med ? text("synth") : text(f.job) + " · " + text(key);
  const score = await roll(
    actor,
    "1d10red + " + (base + Number(f.modifier)),
    (n) =>
      title +
      " · " +
      text("dv") +
      " " +
      dv +
      " · " +
      text(n > dv ? "success" : "failure"),
  );
  if (
    score > dv &&
    on("Work") &&
    (await prompt(t("work"), line(title, "DV " + dv + " · " + score)))
  ) {
    const { requestJob } = await import("../../ops/work.js");
    await requestJob(actor, {
      kind:
        med || key === "chemistry"
          ? "medicine"
          : key === "netTech"
            ? "software"
            : "make",
      price: Number(f.price),
      name: title,
      dv,
      note: "DV " + dv + " · " + score,
    });
  }
}
async function tuneGun(actor) {
  const choices = actor.itemTypes.weapon
    .map((g) => [g, tuningPart(g)])
    .filter(
      ([, part]) =>
        part && (game.user.isGM || !part.getFlag(game.system.id, "corgoTune")),
    );
  if (!choices.length || companion())
    return warn(companion() ? "companion" : "tuningHint");
  const names = ["accuracy", "ergonomics", "output", "weight"];
  const f = await ask(
    "tuning",
    "<p>" +
      text("tuningHint") +
      "</p>" +
      select(
        "product",
        choices.map(([g]) => [g.id, g.name]),
      ) +
      names
        .map((k) =>
          select(
            k,
            ["A", "B"].map((x) => [x, text(k + x)]),
          ),
        )
        .join(""),
    "save",
  );
  if (!f || !can(actor, "tuning")) return;
  const [gun, part] = choices.find(([g]) => g.id === f.product);
  if (
    tuningPart(gun) !== part ||
    (!game.user.isGM && part.getFlag(game.system.id, "corgoTune"))
  )
    return warn("unavailable");
  await part.setFlag(
    game.system.id,
    "corgoTune",
    names.map((k) => f[k]).join(""),
  );
  ui.notifications.info(text("tuned"));
}
async function calculatePrice(actor) {
  const f = await ask(
    "maker",
    input("market", 750, 1, 10000000) +
      select(
        "price",
        [10, 20, 50, 100, 500, 1000, 5000, 10000].map((x) => [x, x + " €$"]),
        500,
      ),
    "calculate",
  );
  if (!f || !can(actor, "maker")) return;
  const price = Number(f.price);
  const { upgrade, make } = materials(price);
  const { dv, hours } = repairQuote(price);
  const lines = [
    text("upgrade") + " · " + upgrade + " €$",
    text("make") + " · " + make + " €$",
    text("repairTask") +
      " · " +
      text("dv") +
      " " +
      dv +
      " · " +
      hours +
      " " +
      text("hours"),
    text("maintenance") + " · " + Number(f.market) + " €$",
  ];
  await foundry.applications.api.DialogV2.prompt({
    window: { title: text("maker") },
    ok: { label: text("close") },
    content: lines.map((v) => "<p>" + esc(v) + "</p>").join(""),
    rejectClose: false,
  });
}
async function recoil(actor) {
  const f = await ask(
    "recoil",
    input("dice", 4, 1, 100) +
      input("existing", 0) +
      input("rof", 2, 1) +
      input("auto", 0) +
      tick("oneHand") +
      tick("onlyAuto") +
      tick("mounted"),
    "calculate",
  );
  if (!f || !can(actor, "recoil")) return;
  const min = Number(f.existing)
    ? Number(f.existing) + Math.ceil(Number(f.dice) / 2)
    : bodyRequired(
        Number(f.dice),
        f.oneHand,
        Number(f.rof),
        f.onlyAuto,
        Number(f.auto),
      );
  const actual = actor.getStat("body");
  ui.notifications.info(
    text("minimum") +
      " " +
      min +
      " · " +
      text("body") +
      " " +
      actual +
      " · " +
      text(f.mounted || actual >= min ? "success" : "failure"),
  );
}
const injuries = {
  head: [
    "lostEye",
    "brainInjury",
    "damagedEye",
    "concussion",
    "brokenJaw",
    "foreign",
    "whiplash",
    "crackedSkull",
    "damagedEar",
    "crushedWindpipe",
    "lostEar",
  ],
  body: [
    "dismemberedArm",
    "dismemberedHand",
    "collapsedLung",
    "brokenRibs",
    "brokenArm",
    "foreign",
    "brokenLeg",
    "tornMuscle",
    "spinalInjury",
    "crushedFingers",
    "dismemberedLeg",
  ],
};
async function critical(actor, head, kind) {
  const table = injuries[head ? "head" : "body"];
  const total = await roll(
    actor,
    "2d6",
    (n) =>
      text("droneCrit") +
      " · " +
      text(table[n - 2]) +
      " · " +
      (ignoreInjury(kind, table[n - 2]) ? text("ignored") : "+5"),
  );
  return !ignoreInjury(kind, table[total - 2]);
}
async function machine(actor, key) {
  const list =
    key === "android"
      ? ["android"]
      : ["stealth", "inspector", "combat", "support"];
  const choice =
    key === "android"
      ? { model: "android" }
      : await ask(
          key,
          select(
            "model",
            list.map((k) => [k, text(k)]),
          ),
          "next",
        );
  if (!choice || !can(actor, key)) return;
  const { model } = choice;
  const [move, sp, hp, cn] = models[model];
  const current = await pickUnit(actor, model);
  if (!current) return;
  const f = await ask(
    model,
    line(current.name, current.mods) +
      current.log
        .slice(-3)
        .map((x) => line(x.at, x.note))
        .join("") +
      "<p>" +
      text("move") +
      " " +
      move +
      " · " +
      text("cn") +
      " " +
      cn +
      " · " +
      text("hp") +
      " " +
      hp +
      " · " +
      text("sp") +
      " " +
      sp +
      "</p><p>" +
      text(model + "Kit") +
      "</p>" +
      select("job", [
        ...["test", "hit", "repair"].map((k) => [k, text(k)]),
        ...(active() ? [["deploy", t("deploy")]] : []),
      ]) +
      input("hp", current.hp, 0, hp) +
      input("sp", current.sp, 0, sp) +
      input("damage", 0) +
      input("modifier", 0, -99, 99) +
      tick("head") +
      (enabled("droneCrit") ? tick("crit") : ""),
    "apply",
  );
  if (!f || !can(actor, key)) return;
  if (f.job === "deploy") return deploy(actor, current);
  if (f.job === "test") {
    if (current.hp < 1) return warn("disabled");
    await roll(
      actor,
      "1d10red + " + (cn + Number(f.modifier)),
      () => text(model) + " · " + text("cn") + " " + cn,
    );
    return;
  }
  const status = { hp: Number(f.hp), sp: Number(f.sp) };
  const crit =
    f.job === "hit" &&
    f.crit &&
    enabled("droneCrit") &&
    (await critical(actor, Boolean(f.head), "drone"));
  const result = droneHit(
    model,
    status,
    f.job === "hit" ? Number(f.damage) : 0,
    crit,
    f.head,
  );
  await saveUnit(actor, { ...current, ...result }, current, {
    at: game.time.worldTime,
    note:
      text(f.job) +
      " · " +
      result.hp +
      " HP · " +
      result.sp +
      " SP" +
      (crit ? " · " + text("crit") : ""),
  });
  ui.notifications.info(
    text(model) +
      " · " +
      text("hp") +
      " " +
      result.hp +
      " · " +
      text("sp") +
      " " +
      result.sp,
  );
}
async function run(actor, key) {
  if (!can(actor, key)) return warn("unavailable");
  if (key === "order") return order(actor);
  if (key === "tuning") return tuneGun(actor);
  if (key === "maker") return calculatePrice(actor);
  if (key === "recoil") return recoil(actor);
  if (key === "crew" || key === "android") return machine(actor, key);
  if (key === "cache") {
    const face = await roll(
      actor,
      "1d6",
      (n) =>
        text("cache" + n) +
        " · " +
        (caches[n - 1] === null ? text("decide") : caches[n - 1] + " €$"),
    );
    if (on("Net")) {
      const { capture } = await import("../../ops/net.js");
      await capture(actor, {
        key: foundry.utils.randomID(),
        name: text("cache" + face),
        text: text("cache" + face),
        value: caches[face - 1],
        source: "CORGO",
      });
    }
    return;
  }
  if (key === "droneCrit") {
    const f = await ask(
      key,
      select(
        "target",
        ["drone", "environment"].map((k) => [k, text(k)]),
      ) + tick("head"),
    );
    if (f && can(actor, key)) await critical(actor, Boolean(f.head), f.target);
    return;
  }
  return project(actor, key);
}
export function bindCorgo(actor, panel) {
  const nav = panel.querySelector(".cp-nav");
  if (!nav) return;
  nav.querySelector(".c77-trigger")?.remove();
  if (!Object.values(settings()).some((v) => v === true)) return;
  const b = document.createElement("button");
  b.type = "button";
  b.className = "c77-trigger";
  b.dataset.tooltip = text("title");
  b.setAttribute("aria-label", text("title"));
  b.textContent = "77";
  nav.querySelector("[data-edit-character]")?.before(b);
  b.onclick = async () => {
    const actions = roleActions(actor);
    const rows = groups
      .flatMap(([, , group]) => Object.keys(group))
      .filter(enabled);
    const commands = rows.filter(
      (key) =>
        actions[key] &&
        (key !== "tuning" ||
          (!companion() && actor.itemTypes.weapon.some(tuningPart))),
    );
    const content =
      '<div class="c77-fields"><p>' +
      text("available") +
      "</p>" +
      rows
        .map(
          (k) =>
            "<details><summary>" +
            text(k) +
            "</summary>" +
            text(k + "Info") +
            "</details>",
        )
        .join("") +
      "</div>";
    const key = await foundry.applications.api.DialogV2.wait({
      window: { title: text("title") + " · " + esc(actor.name) },
      classes: ["cpr", "c77-prompt"],
      position: { width: 590 },
      content,
      rejectClose: false,
      buttons: [
        ...commands.map((k) => ({
          action: k,
          label: text(k === "therapy" ? "synth" : k),
          callback: () => k,
        })),
        { action: "close", label: text("close"), callback: () => false },
      ],
    });
    if (key) await run(actor, key);
  };
}
