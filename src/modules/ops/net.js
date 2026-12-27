import { feature } from "../night-city/registry.js";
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
  warn,
  input,
  record,
  active,
  button,
  menu,
  on,
} from "./core.js";
import { ledgerChange } from "../actor/blocks/actor-ledger.js";
import { notify } from "./work.js";
export function capture(a, file) {
  if (!on("Net") || !a.isOwner) return;
  return serial(a.uuid, async () => {
    if (a.items.some((i) => read(i, "evidence")?.key === file.key)) return;
    const data = {
      type: "gear",
      name: "NET · " + file.name,
      system: {
        amount: 1,
        description: { value: "<p>" + esc(file.text) + "</p>" },
      },
      flags: {
        [sys]: {
          evidence: {
            key: file.key,
            value: file.value ?? 0,
            state: "new",
            source: file.source ?? "NET",
          },
        },
      },
    };
    await a.createEmbeddedDocuments("Item", [data], { CPRsplitStack: true });
  });
}
async function resolve(a, i, op) {
  const data = read(i, "evidence");
  const pins = feature("cpr-night-city-map")?.api?.getPins?.() ?? [];
  const f = await prompt(
    t(op),
    line(i.name, data.source) +
      (op === "sell"
        ? input("cost", data.value, "number")
        : input("note") +
          select("place", [["", "—"], ...pins.map((p) => [p.id, p.name])])),
    "apply",
  );
  if (!f) return;
  if (!active())
    return notify(
      a,
      t(op) +
        " · " +
        i.name +
        " · " +
        (op === "sell" ? f.cost + " €$" : f.note),
    );
  await serial(a.uuid, async () => {
    const current = read(a.items.get(i.id), "evidence");
    if (
      !current ||
      current.state !== data.state ||
      ["sell", "deliver", "blackmail"].includes(current.state)
    )
      return warn("stale");
    const value = Number(f.cost || 0);
    if (!Number.isSafeInteger(value) || value < 0 || value > 999999)
      return warn("stale");
    const patch =
      op === "sell" && value ? ledgerChange(a, "wealth", value, i.name) : {};
    const title =
      i.name + " · " + t(op) + " · " + (op === "sell" ? value + " €$" : f.note);
    patch.items = [
      {
        _id: i.id,
        flags: {
          [sys]: {
            evidence: {
              ...data,
              state: op,
              note: f.note || "",
              place: f.place || "",
            },
          },
        },
      },
    ];
    await update(a, {
      ...patch,
      ...record(a, { id: id(), kind: "net", title }),
    });
    await notify(a, title);
  });
}
export function files(a) {
  const actions = {},
    rows = [];
  for (const i of a.items) {
    const d = read(i, "evidence");
    if (!d) continue;
    let html =
      line(i.name, t(d.state === "new" ? "cache" : d.state)) +
      line(d.source, d.note || d.value + " €$");
    actions[i.id] = () => i.sheet.render({ force: true });
    html += button(i.id, t("open"));
    if (d.place) {
      actions["pin" + i.id] = () =>
        feature("cpr-night-city-map")?.api?.focusPin(d.place);
      html += button("pin" + i.id, t("map"));
    }
    if (["new", "decode"].includes(d.state))
      for (const op of ["decode", "deliver", "sell", "blackmail"]) {
        html += button(op + i.id, t(op));
        actions[op + i.id] = () => resolve(a, i, op);
      }
    rows.push("<fieldset>" + html + "</fieldset>");
  }
  return menu(
    t("net"),
    (active() ? "" : "<p>" + t("requests") + "</p>") +
      (rows.join("") || t("emptyFiles")),
    actions,
  );
}
