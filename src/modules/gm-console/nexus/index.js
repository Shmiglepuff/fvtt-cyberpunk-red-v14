import { SYSTEM_ID as ID, esc } from "../core/util.js";
import { registerAppAction } from "../core/app-registry.js";
import { registerGMHandler } from "../core/sockets.js";
import { executeTransfer } from "./travel.js";
import {
  t,
  showTransit,
  showError,
  record,
  writeRecord,
  registerNotebook,
} from "./store.js";

export function openNexus(mode = "map") {
  return import("./view.js").then((m) => m.openWindow(mode)).catch(showError);
}

export function registerNexus() {
  Hooks.once("ready", registerNotebook);
  game.settings.register(ID, "nexusParty", {
    scope: "world",
    config: false,
    type: Array,
    default: [],
  });
  registerAppAction("openNightNexus", openNexus);
  registerGMHandler("nightNexusMove", executeTransfer, {
    auth: "active",
    serialKey: () => "move",
  });
  game.keybindings.register(ID, "nightNexus", {
    name: "CPR.nexus.title",
    editable: [{ key: "KeyN", modifiers: ["Shift"] }],
    onDown: () => {
      const win = foundry.applications.instances.get("cpr-night-nexus");
      if (win) win.close();
      else openNexus();
      return true;
    },
  });
  Hooks.on("getSceneControlButtons", (controls) => {
    const tools = controls.tokens?.tools;
    if (!tools) return;
    tools.nightNexus = {
      name: "nightNexus",
      title: t("title") + " (Shift+N)",
      icon: "fa-solid fa-route",
      order: 97,
      button: true,
      visible: true,
      onChange: () => openNexus(),
    };
  });
  Hooks.on("renderSceneDirectory", (_app, el) => {
    const footer = el.querySelector?.(".directory-footer");
    if (!footer || footer.querySelector(".nx-launch")) return;
    const b = document.createElement("button");
    b.className = "nx-launch";
    b.type = "button";
    b.innerHTML = '<i class="fa-solid fa-route"></i>' + esc(t("title"));
    b.onclick = () => openNexus();
    footer.prepend(b);
  });
  let last;
  Hooks.on("canvasReady", () => {
    if (last && canvas.scene?.id !== last) showTransit(canvas.scene);
    last = canvas.scene?.id;
  });
  Hooks.on("deleteScene", (s) => {
    if (game.user.isGM && Object.keys(record(s)).length)
      writeRecord(s, {}).catch(showError);
  });
}
