import { SYSTEM_ID as ID, esc } from "../core/util.js";
import { registerAppAction } from "../core/app-registry.js";
import { removeNode } from "./model.js";
import { t } from "./labels.js";

import { current, saveMaps, readMaps, registerStorage } from "./store.js";
export function openRelations() {
  return import("./view.js").then((m) => m.openBoard());
}

export function registerRelations() {
  registerAppAction("openRelations", openRelations);
  registerStorage();
  game.keybindings.register(ID, "relationshipBoard", {
    name: "CPR.relations.title",
    editable: [{ key: "KeyR", modifiers: ["Shift"] }],
    onDown: () => {
      if (current()) current().close();
      else openRelations();
      return true;
    },
  });
  Hooks.on("renderActorDirectory", (_app, el) => {
    const footer = el.querySelector?.(".directory-footer");
    if (!footer || footer.querySelector(".rb-launch")) return;
    const b = document.createElement("button");
    b.className = "rb-launch";
    b.type = "button";
    b.innerHTML =
      '<i class="fa-solid fa-diagram-project"></i>' + esc(t("links"));
    b.onclick = openRelations;
    footer.prepend(b);
  });
  Hooks.on("updateActor", (_actor, changes) => {
    if (["img", "name", "ownership"].some((k) => k in changes))
      current()?.refresh();
  });
  Hooks.on("deleteActor", (actor) => {
    if (
      game.user.isGM &&
      readMaps().maps.some((m) =>
        m.nodes.some((n) => !n.picture && n.id === actor.id),
      )
    )
      saveMaps((store) => {
        for (const m of store.maps) removeNode(m, actor.id);
      }).catch((err) => ui.notifications.error(esc(err.message)));
    else current()?.refresh();
  });
  for (const hook of [
    "userConnected",
    "updateUser",
    "deleteUser",
    "createUser",
    "createActor",
  ])
    Hooks.on(hook, () => current()?.refresh());
}
