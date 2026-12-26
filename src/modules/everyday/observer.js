import { send } from "../apps/netrunning/site-service.js";
import {
  sys,
  key,
  enabled,
  owns,
  read,
  escape as e,
  requireThat as guard,
} from "./rules.js";
import { adjacent, nearby } from "./engine.js";
const channel = sys + "." + key + ".trodes";
const linked = (runner, t) =>
  owns(runner, "trodes").some((i) => read(i).observer === t.uuid);
export function linkFor(actor) {
  const tokens = canvas.scene?.tokens?.contents ?? [];
  for (const src of nearby(actor)) {
    const dest = tokens.find(
      (t) =>
        t.actor?.uuid === actor.uuid &&
        adjacent(src, t) &&
        linked(src.actor, t),
    );
    if (dest) return { src: src.id, dest: dest.id, scene: dest.parent.id };
  }
  return null;
}
async function project(req, user) {
  if (!enabled() || game.users.activeGM !== game.user || !user?.active || !req)
    return null;
  const scene = game.scenes.get(req.scene);
  if (!scene || (!user.isGM && user.viewedScene !== scene.id)) return null;
  const src = scene.tokens.get(req.src),
    dest = scene.tokens.get(req.dest);
  if (
    !adjacent(src, dest) ||
    !dest.actor?.testUserPermission(user, "OWNER") ||
    !linked(src.actor, dest)
  )
    return null;
  if (!src.actor.getFlag(sys, "siteRunning")) return { off: true };
  const { connected } = await send(src.actor, "view");
  if (!connected) return { off: true };
  return {
    name: connected.name,
    nodes: connected.nodes
      .filter((n) => n.kind !== "fog")
      .map((n) => ({
        level: n.level,
        here: n.id === connected.loc,
        label: n.name || n.kind,
        ice: n.ice.map((x) => x.kind + " · " + x.rez + " REZ"),
        owned: n.owned,
      })),
  };
}
export function registerVideo() {
  CONFIG.queries[channel] = (q, { user } = {}) => project(q, user);
}
export async function video(actor) {
  const dest = game.users.activeGM,
    req = linkFor(actor);
  guard(req && dest, "Нет связи с мастером или нетраннером.");
  const view =
    dest === game.user
      ? await project(req, game.user)
      : await dest.query(channel, req);
  guard(view, "Трансляция недоступна.");
  if (view.off) return "Нетраннер ещё не вошёл в архитектуру.";
  return (
    "<strong>" +
    e(view.name) +
    "</strong>" +
    view.nodes
      .map(
        (n) =>
          '<p class="' +
          (n.here ? "ed-rule" : "") +
          '">' +
          (n.here ? "▶ " : "") +
          e(n.level) +
          " / " +
          e(n.label) +
          (n.owned ? " · под контролем" : "") +
          (n.ice.length ? "<br>" + e(n.ice.join(" · ")) : "") +
          "</p>",
      )
      .join("")
  );
}
