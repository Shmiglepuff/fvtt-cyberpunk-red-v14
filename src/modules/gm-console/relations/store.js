import { SYSTEM_ID as ID, serialByKey } from "../core/util.js";
import {
  emptyBoard,
  projectMap,
  asMapStore,
  validMapStore,
  personalMap,
  changePersonal,
} from "./model.js";
import { t } from "./labels.js";

const key = () => "relationshipBoard-" + game.world.id + "-" + game.user.id;
const query = ID + ".relationshipView";
const personalQuery = ID + ".personalRelationship";
const queues = new Map();
// Local invalidation only. Each open sheet requests its own authorized view.
const changes = new EventTarget();
export function onRelationsChange(refresh) {
  changes.addEventListener("change", refresh);
  const connection = Hooks.on("userConnected", (user) => {
    if (user.isGM) refresh();
  });
  return () => {
    changes.removeEventListener("change", refresh);
    Hooks.off("userConnected", connection);
  };
}
function notifyViews() {
  current()?.refresh();
  changes.dispatchEvent(new Event("change"));
}
export const appId = "cpr-relationship-board";
export const current = () => foundry.applications.instances.get(appId);

export function readMaps() {
  if (!game.user.isGM) throw Error(t("gm"));
  const data = asMapStore(game.settings.get(ID, key()), t("mainMap"));
  if (!data) throw Error(t("badFile"));
  return structuredClone(data);
}
export function saveBoard(mapId, change) {
  return saveMaps((store) => {
    const board = store.maps.find((m) => m.id === mapId);
    if (!board) throw Error(t("mapMissing"));
    return change(board);
  });
}
export function saveMaps(change) {
  return serialByKey(queues, "board", async () => {
    const data = readMaps();
    const result = change(data);
    if (result === null) return null;
    if (!validMapStore(data)) throw Error(t("invalid"));
    await game.settings.set(ID, key(), data);
    notifyViews();
    return result;
  });
}
function teamActors() {
  const crew = game.settings.get(ID, "nexusParty");
  return game.actors
    .filter(
      (a) =>
        a.type === "character" && (a.hasPlayerOwner || crew.includes(a.id)),
    )
    .map((a) => a.id);
}
function localView(user, mapId) {
  return projectMap(readMaps(), mapId, game.actors, user, teamActors());
}
export async function writePersonal(request) {
  const gm = game.users.activeGM;
  if (!gm || game.user.isGM) throw Error(t("offline"));
  const result = await gm
    .query(personalQuery, request, { timeout: 10000 })
    .catch(() => {
      throw Error(t("saveFailed"));
    });
  if (!result) throw Error(t("permission"));
  notifyViews();
  return result;
}
export async function getView(preview, mapId) {
  if (game.user.isGM)
    return localView(preview ? game.users.get(preview) : game.user, mapId);
  const gm = game.users.activeGM;
  if (!gm) return null;
  const data = await gm.query(query, { mapId }, { timeout: 7000 });
  return gm === game.users.activeGM ? data : null;
}
export function registerStorage() {
  Hooks.once("ready", () => {
    // World and user settings in 14.361 replicate to other clients.
    if (game.user.isGM)
      game.settings.register(ID, key(), {
        scope: "client",
        config: false,
        type: Object,
        default: emptyBoard(),
      });
  });
  CONFIG.queries[query] = (_request, { user } = {}) => {
    if (
      !game.user.isGM ||
      !game.users.activeGM?.isSelf ||
      !user?.active ||
      user.isGM
    )
      return null;
    return localView(user, _request?.mapId);
  };
  CONFIG.queries[personalQuery] = async (request, { user } = {}) => {
    if (
      !game.user.isGM ||
      !game.users.activeGM?.isSelf ||
      !user?.active ||
      user.isGM
    )
      return null;
    return saveMaps((store) => {
      const board = personalMap(store, request?.mapId);
      if (!board) return null;
      if (!game.users.activeGM?.isSelf || game.users.get(user.id) !== user)
        return null;
      return changePersonal(
        board,
        game.actors,
        user,
        teamActors(),
        request,
        () => foundry.utils.randomID(),
      );
    });
  };
}
