import { feature } from "../../night-city/registry.js";
import { SYSTEM_ID as ID, esc, safeImg, serialByKey } from "../core/util.js";
import SystemUtils from "../../utils/cpr-systemUtils.js";

export const t = (key) => SystemUtils.Localize("CPR.nexus." + key);
export const route = (s) => s?.getFlag(ID, "nightNexus") ?? {};
export const agents = () =>
  feature("cpr-agent-net")?.active
    ? feature("cpr-agent-net").api
    : null;
export const art = (s) =>
  safeImg(
    route(s).art || s?.thumb || s?.initialLevel?.background?.src,
    "systems/" + ID + "/images/wizard/nc-map.jpg",
  );
export const title = (s) =>
  route(s).alias || s?.navName || s?.name || t("none");
export const image = (path) => esc(safeImg(path, "icons/svg/mystery-man.svg"));
// Do not replicate drafts to other clients. The browser setting is explicitly
// partitioned by world and GM, even when one client hosts several campaigns.
const storageKey = () => "nightCityDeck-" + game.world.id + "-" + game.user.id;
export function registerNotebook() {
  if (game.user.isGM)
    game.settings.register(ID, storageKey(), {
      scope: "client",
      config: false,
      type: Object,
      default: {},
    });
}
const jobs = new Map();
export function record(scene) {
  if (!game.user?.isGM || !scene) return {};
  return game.settings.get(ID, storageKey())?.[scene.id] ?? {};
}

export function writeRecord(scene, update) {
  if (!game.user.isGM || !scene) throw Error(t("gm"));
  const key = storageKey();
  return serialByKey(jobs, key, async () => {
    const book = { ...game.settings.get(ID, key) };
    for (const id of Object.keys(book))
      if (!game.scenes.has(id)) delete book[id];
    if (game.scenes.has(scene.id))
      book[scene.id] = { ...book[scene.id], ...update };
    await game.settings.set(ID, key, book);
    return book[scene.id];
  });
}

export function showTransit(scene) {
  if (!scene) return;
  document.querySelector(".nx-transit")?.remove();
  const banner = document.createElement("div");
  banner.className = "nx-transit";
  banner.innerHTML =
    "<i></i><div><small>" +
    esc(t("signal")) +
    "</small><b>" +
    esc(title(scene)) +
    "</b><span></span></div>";
  document.body.append(banner);
  setTimeout(() => banner.remove(), 1650);
}

export function showError(err) {
  console.error("Night City Nexus", err);
  ui.notifications.error(
    t("error") + " · " + esc(String(err?.message || err).slice(0, 164)),
  );
}
