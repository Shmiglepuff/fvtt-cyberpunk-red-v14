import {
  t,
  sys,
  active,
  serial,
  prompt,
  select,
  line,
  warn,
  read,
} from "./core.js";
import { issue } from "./work.js";

function allowed(i) {
  return (
    i &&
    !i.system.core &&
    !read(i, "evidence") &&
    !i.system.isInstalled &&
    !i.system.installedItems?.list?.length &&
    [
      "gear",
      "drug",
      "weapon",
      "ammo",
      "itemUpgrade",
      "armor",
      "program",
      "cyberware",
      "vehicle",
    ].includes(i.type)
  );
}
function request(q, { user } = {}) {
  if (user !== game.users.activeGM || !game.actors.get(q.to)?.isOwner)
    return false;
  return prompt(t("transfer"), line(q.name, q.route), "consent").then(Boolean);
}
export function trade(q, { user } = {}) {
  if (!active() || !user || q.to === q.from) return false;
  const source = game.actors.get(q.from),
    dest = game.actors.get(q.to);
  if (
    source?.type !== "character" ||
    dest?.type !== "character" ||
    !source.testUserPermission(user, "OWNER")
  )
    return false;
  const item = source.items.get(q.item);
  if (!allowed(item)) return false;
  return serial("give:" + item.uuid, async () => {
    // A second destination must never inherit another recipient's consent.
    if (
      !active() ||
      source.items.get(item.id) !== item ||
      !allowed(item) ||
      !source.testUserPermission(user, "OWNER")
    )
      return false;
    const receiver =
      game.users.find(
        (u) =>
          u.active &&
          !u.isGM &&
          dest.testUserPermission(u, "OWNER") &&
          u.character?.id === dest.id,
      ) ??
      game.users.find(
        (u) => u.active && !u.isGM && dest.testUserPermission(u, "OWNER"),
      ) ??
      game.user;
    const details = {
      to: q.to,
      name: item.name + " ×" + (item.system.amount ?? 1),
      route: source.name + " → " + dest.name,
    };
    const snapshot = JSON.stringify(item.toObject());
    const ok =
      receiver === game.user
        ? user === game.user || (await request(details, { user: game.user }))
        : await receiver.query(sys + ".receive", details, { timeout: 45000 });
    if (
      ok !== true ||
      !active() ||
      !source.testUserPermission(user, "OWNER") ||
      !dest.testUserPermission(receiver, "OWNER") ||
      !source.items.has(item.id) ||
      snapshot !== JSON.stringify(item.toObject())
    )
      return false;
    const key = "give:" + item.uuid;
    const copy = await issue(dest, key, item);
    try {
      if (
        !source.items.has(item.id) ||
        snapshot !== JSON.stringify(item.toObject())
      )
        throw Error(t("stale"));
      await source.deleteEmbeddedDocuments("Item", [item.id]);
      if (source.items.has(item.id)) throw Error(t("failed"));
    } catch (error) {
      if (source.items.has(item.id) && read(copy, "issued") === key)
        await dest.deleteEmbeddedDocuments("Item", [copy.id]);
      throw error;
    }
    return true;
  });
}
export async function offer(a, i, dest) {
  if (!allowed(i) || !a.isOwner || a.isToken) return warn("complex");
  const targets = game.actors.filter(
    (x) => x.type === "character" && x !== a && x.visible && x.hasPlayerOwner,
  );
  const f = await prompt(
    t("transfer"),
    line(i.name, a.name + " → " + (dest?.name || "")) +
      (dest
        ? ""
        : select(
            "customer",
            targets.map((x) => [x.id, x.name]),
          )),
    "consent",
  );
  if (!f) return;
  const q = { from: a.id, to: dest?.id ?? f.customer, item: i.id };
  const gm = game.users.activeGM;
  if (!gm) return warn("needGM");
  const ok = active()
    ? await trade(q, { user: game.user })
    : await gm.query(sys + ".give", q, { timeout: 55000 });
  if (!ok) return warn("stale");
  ui.notifications.info(t("success"));
}
export function registerTrade() {
  CONFIG.queries[sys + ".give"] = trade;
  CONFIG.queries[sys + ".receive"] = request;
}
export { allowed };
