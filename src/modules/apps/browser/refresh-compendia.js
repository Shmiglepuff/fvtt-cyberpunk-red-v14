import CPRBrowserIndex from "./cpr-browser-index.js";
import CPRDocumentBrowser from "./cpr-document-browser.js";
import CPRBrowserCompendiaSettings from "../settings/cpr-browser-compendia-settings.js";

export function refreshCompendia({ rulesChanged = false } = {}) {
  CPRBrowserIndex.rebuild();
  if (!game.ready) return;
  // SidebarTab.render forwards the same update to an open popout.
  ui.compendium?.render({ force: false, parts: ["directory"] });
  for (const app of foundry.applications.instances.values()) {
    if (!app.rendered) continue;
    if (app instanceof CPRDocumentBrowser) {
      app.render({ parts: ["sidebar", "results"] });
    } else if (rulesChanged && app instanceof CPRBrowserCompendiaSettings) {
      app.refreshAvailablePacks();
    }
  }
}
