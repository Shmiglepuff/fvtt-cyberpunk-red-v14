import { escapeHtml } from "../state/utils.js";

// Match only addresses in the game namespace. No external link or arbitrary HTML.
export function localLinks(text) {
  return escapeHtml(text).replace(
    /(^|[\s(«])(?:nc:\/\/)?([a-z0-9-]{1,32}\.nc|nc\.net)((?:\/[a-z0-9_%-]+)*)(?=$|[\s),!?»;:]|\.(?:\s|$))/gi,
    (_, before, host, path) => {
      const url = host.toLowerCase() + path;
      const params = escapeHtml(JSON.stringify({ url }));
      return `${before}<button type="button" class="nc-inline" data-nav-route="browser" data-nav-params="${params}">${url}</button>`;
    },
  );
}
