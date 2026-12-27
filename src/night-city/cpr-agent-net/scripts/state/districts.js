import { NIGHT_CITY_DISTRICTS as districts } from "../data/constants.js";
import { sitesOf } from "./nightnet.js";

const fold = (v) =>
  String(v || "")
    .toLowerCase()
    .replace(/[-— –_]/g, "");
const aliases = [
  ...districts.flatMap((d) => [d.id, d.ru, d.en].map((name) => [fold(name), d.id])),
  ["ситицентр", "city-center"],
  ["деловойцентр", "city-center"],
  ["центр", "city-center"],
  ["corpoplaza", "city-center"],
  ["корпоплаза", "city-center"],
  ["kabuki", "watson"],
  ["кабуки", "watson"],
  ["вестбрук", "westbrook"],
];
export function normalizeDistrict(value) {
  const key = fold(value);
  return aliases.find(([name]) => key.includes(name))?.[1] || "";
}
export const districtName = (id) => districts.find((d) => d.id === normalizeDistrict(id))?.ru || "";
const locations = new Map([
  ["city-kiroshi", "watson"],
  ["city-afterlife", "watson"],
  ["city-kabuki", "watson"],
  ["city-arasaka", "city-center"],
  ["city-militech", "city-center"],
  ["city-trauma", "city-center"],
]);
export function scannerData(world, pins = []) {
  const zones = new Map(pins.map((p) => [p.id, normalizeDistrict(p.district)]));
  const locate = (item) =>
    normalizeDistrict(item.district) ||
    normalizeDistrict(item.mapPin?.district) ||
    zones.get(item.mapPin?.id) ||
    "";
  return [
    ...sitesOf(world).map((s) => {
      const pin = s.pages.flatMap((p) => p.blocks).find((b) => b.type === "pin" && zones.get(b.target));
      return {
        site: s,
        zone: normalizeDistrict(s.district) || zones.get(pin?.target) || locations.get(s.id) || "",
        type: "sites",
        name: s.name,
        url: s.domain,
      };
    }),
    ...(world.gigs || [])
      .filter((g) => ["active", "open"].includes(g.status))
      .map((g) => ({
        type: "jobs",
        zone: locate(g),
        name: g.title,
        url: "fixers.nc/" + encodeURIComponent(g.id),
      })),
    ...(world.news || []).map((n) => ({
      type: "news",
      zone: locate(n),
      name: n.headline,
      url: "n54.nc/" + encodeURIComponent(n.id),
    })),
    ...pins.map((p) => ({ type: "places", zone: zones.get(p.id), name: p.name, pin: p.id })),
  ];
}
