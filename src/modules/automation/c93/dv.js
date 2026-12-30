import { corgoDistances } from "../../system/corgo/distances.js";
import { CPR_RANGE_DV_ROWS as tables } from "../../gm-console/cpr-adapter-data.js";

const rows = [
  "DV Pistol",
  "DV SMG",
  "DV Shotgun (Slug)",
  "DV Assault Rifle",
  "DV Sniper Rifle",
  "DV Bows & Crossbows",
  "DV Grenade Launcher",
  "DV Rocket Launcher",
];
export function threshold(table, d) {
  if (!Number.isFinite(d) || d < 0) return null;
  const n = [6, 12, 25, 50, 100, 200, 400, 800].findIndex(
    (x) => d <= x + 0.001,
  );
  if (table === "DV Long-Barrel Pistol")
    return [14, 13, 14, 20, 25, 28, 30][n] ?? null;
  const match = corgoDistances.find((t) => t.name === table);
  const val = Number(
    match?.results[n]?.description ?? tables[rows.indexOf(table)]?.dvs[n],
  );
  return val > 0 ? val : null;
}
