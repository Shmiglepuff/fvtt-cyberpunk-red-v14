import { escapeHtml as e } from "../state/utils.js";
import { getNightCityMapApi, listNightCityPins } from "../state/integrations.js";
import { NIGHT_CITY_DISTRICTS as districts } from "../data/constants.js";
import { scannerData, districtName } from "../state/districts.js";
import { icon } from "./story.js";
import { art, insignia, skinOf } from "./nightnet-art.js";

const categories = { all: "Все", sites: "Сайты", jobs: "Заказы", news: "Новости", places: "Точки" };
const symbols = { jobs: "briefcase", news: "newspaper", places: "location-dot" };
const choose = (kind, id, title, active, extra = "") =>
  `<button type="button" data-scan="${kind}" data-id="${id}" aria-pressed="${active === id}" ${extra}>${title}</button>`;
function signal(r) {
  const action = r.pin
    ? `data-focus-pin="${e(r.pin)}"`
    : `data-nav-route="browser" data-nav-params="${e(JSON.stringify({ url: r.url }))}"`;
  const sign = r.site ? insignia(r.site) : icon(symbols[r.type]);
  return `<button type="button" class="scan-signal" ${action}>
 <span data-skin="${r.site ? skinOf(r.site) : r.type}">${sign}</span>
 <span><b>${e(r.name)}</b><small>${e(r.site?.domain || categories[r.type])} · ${districtName(r.zone) || "Весь город"}</small></span>${icon(r.pin ? "cube" : "chevron-right")}</button>`;
}
export function renderScanner(ctx, scan) {
  const api = getNightCityMapApi();
  const hasPins = typeof api?.getPins === "function";
  const source = scannerData(ctx.worldState, hasPins ? listNightCityPins("ru") : []);
  const { zone } = scan;
  const type = scan.type === "places" && !hasPins ? "all" : scan.type;
  const rows = source.filter(
    (r) => (zone === "all" || zone === r.zone) && (type === "all" || type === r.type),
  );
  return `<section class="nn-scan">
 <div class="scan-head">${icon("satellite-dish")} Сканер ${api ? `<button type="button" data-action="open-night-city-map">${icon("cube")} 3D-карта</button>` : ""}</div>
 <div class="scan-map">${art("radar")}<div class="scan-beam"></div>
 ${districts.map((d) => choose("zone", d.id, d.id === "city-center" ? "Центр" : d.ru, zone)).join("")}
 <span>NC / 2077</span></div>
 <div class="scan-caption">${districtName(zone) || "Весь город"} <b>${rows.length}</b> ${choose("zone", "all", "Все районы", zone)}</div>
 <nav>${Object.entries(categories)
   .filter(([key]) => key !== "places" || hasPins)
   .map(([key, title]) => choose("type", key, title, type))
   .join("")}</nav>
 <div class="scan-list" data-filter="${e(zone + "." + type)}" tabindex="0">${rows.map(signal).join("") || `<div>${icon("satellite-dish")}<p>Здесь пока нет сигналов этой категории.</p>${choose("zone", "all", "Показать весь город", zone)}</div>`}</div>
 </section>`;
}
