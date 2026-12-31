// Paths shipped by the retired packages. Match exact filenames only. A GM's
// own uploads, external URLs and resources owned by active modules stay intact.
const files = {
  "cpr-agent-net/assets/":
    "agent-wallpaper.webp wallpaper-arasaka.webp wallpaper-mox.webp wallpaper-nightcity.webp",
  "cpr-agent-net/assets/audio/": "holocall-ringtone.mp3",
  "cpr-agent-net/assets/avatars/":
    "npc-mrhands.webp npc-padre.webp npc-regina.webp npc-rogue.webp npc-viktor.webp npc-wakako.webp",
  "cpr-agent-net/assets/nightnet/":
    "bazaar.svg club.svg field.svg lens.svg radar.svg rescue.svg sky.svg tower.svg",
  "cpr-agent-net/assets/posts/":
    "post-afterlife.webp post-dogtown-market.webp post-ncpd-raid.webp",
  "cpr-agent-net/assets/stickers/":
    "sticker-afterlife.webp sticker-eddies.webp sticker-netrun.webp sticker-traumateam.webp",
  "cpr-battlemaps/assets/":
    "asphalt.svg bar.svg bike.svg booth.svg camera.svg car.svg carbon.svg club.webp concrete.svg crate.svg divider.svg door.svg entry.svg glass.svg palm.svg rack.svg red.svg smoke.svg stairs.svg steel.svg table.svg terminal.svg trash.svg turret.svg van.svg vending.svg vip.webp wall.svg wood.svg",
  "cpr-battlemaps/assets/rooms/":
    "arroyo-small.webp arroyo.webp bench.webp carpet.webp crown-small.webp crown.webp fl000.webp fl001.webp fl002.webp fl003.webp fl004.webp fl005.webp fl006.webp fl009.webp fl010.webp fl011.webp fl012.webp fl014.webp fl015.webp fl016.webp fl018.webp fl020.webp fl021.webp fl023.webp fl024.webp fl025.webp fl026.webp fl027.webp fl028.webp fl029.webp fl030.webp fl031.webp fl032.webp fl033.webp fl034.webp fl035.webp fl036.webp fl056.webp fl057.webp fl058.webp fl059.webp fl060.webp fl062.webp fl063.webp fl064.webp fl065.webp fl066.webp fl067.webp fl069.webp fl070.webp fl071.webp fl072.webp fl073.webp fl074.webp fl076.webp fl078.webp fl079.webp fl080.webp fl081.webp fl082.webp fl083.webp fl084.webp fl092.webp fl093.webp fl094.webp fl095.webp fl097.webp fl099.webp fl100.webp fl101.webp fl102.webp fl103.webp fl105.webp fl108.webp fl110.webp fl112.webp fl113.webp fl114.webp fl115.webp fl116.webp fo006.webp fo007.webp fo008.webp fo009.webp fo014.webp fo015.webp fo035.webp fo038.webp fo043.webp fo048.webp glen-small.webp glen.webp in004.webp in005.webp in007.webp in011.webp in012.webp in017.webp in018.webp in020.webp in021.webp in025.webp in029.webp in030.webp in034.webp in038.webp in039.webp in041.webp in042.webp in043.webp in044.webp in048.webp in049.webp in050.webp in052.webp in055.webp in070.webp in084.webp in086.webp in087.webp island.webp kabuki-small.webp kabuki.webp lounger.webp lowtable.webp mixer.webp motor.webp neon-small.webp neon.webp piano.webp royal.webp si001.webp si002.webp si003.webp si004.webp si012.webp si015.webp si017.webp si019.webp si020.webp si021.webp si024.webp si027.webp si028.webp si029.webp si030.webp si031.webp si032.webp si033.webp si034.webp si037.webp si039.webp si044.webp si054.webp si058.webp si066.webp si071.webp si074.webp si076.webp si078.webp sofa.webp spa.webp speaker.webp st004.webp st006.webp st015.webp st068.webp st070.webp st071.webp st073.webp st085.webp st128.webp st136.webp st139.webp st141.webp st153.webp st181.webp st182.webp st183.webp st197.webp st203.webp st208.webp tree.webp",
  "cpr-night-city-map/assets/":
    "agenda-city.svg night-city-map-tactical.jpg night-city-map.jpg overview.webp",
  "cpr-night-city-map/assets/combat/":
    "blade.ogg blast.ogg burst.ogg heavy.ogg metal.ogg pistol.ogg punch.ogg rifle.ogg tech.ogg",
  "cpr-night-city-map/assets/icons/":
    "club.svg corp.svg fixer.svg gang.svg gig.svg landmark.svg note.svg ripperdoc.svg safehouse.svg transit.svg vendor.svg",
};

const resources = new Set(
  Object.entries(files).flatMap(([base, names]) =>
    names.split(" ").map((name) => base + name),
  ),
);
export function bundledPath(value) {
  if (typeof value !== "string" || !/^\/?modules\/cpr-/.test(value))
    return value;
  const path = value.replace(/^\/?modules\//, "");
  if (!resources.has(path.split(/[?#]/, 1)[0])) return value;
  if (globalThis.game?.modules?.get?.(path.split("/", 1)[0])?.active)
    return value;
  return "systems/cyberpunk-red-core/night-city/" + path;
}
const mediaKeys = new Set([
  "src",
  "art",
  "image",
  "avatar",
  "callAvatar",
  "socialAvatar",
  "cover",
  "wallpaper",
  "icon",
  "photo",
  "portrait",
  "background",
  "thumbnail",
  "sound",
  "sticker",
  "banner",
  "img",
  "texture",
  "audio",
]);
// Copy only changed branches of saved JSON. Never rewrite chat text, notes,
// third-party files or the source setting while rendering a phone or plan.
export function resolveMedia(data) {
  if (!data || typeof data !== "object") return data;
  let result = data;
  for (const key of Object.keys(data)) {
    const value = data[key];
    const resolved =
      typeof value === "object"
        ? resolveMedia(value)
        : mediaKeys.has(key)
          ? bundledPath(value)
          : value;
    if (resolved === value) continue;
    if (result === data)
      result = Array.isArray(data) ? data.slice() : { ...data };
    result[key] = resolved;
  }
  return result;
}

function resolveTexture(record) {
  if (!record?.src) return;
  const path = bundledPath(record.src);
  if (path !== record.src) record.src = path;
}
function prepare(doc) {
  resolveTexture(doc.texture);
  if (doc.documentName === "Level") {
    resolveTexture(doc.background);
    resolveTexture(doc.foreground);
    resolveTexture(doc.fog);
  }
}
export function registerLegacyAssets() {
  // v14 resets the entire scene on embedded updates (including token movement).
  // Apply on every prepare, even for preloading, without touching _source or flags.
  const BaseScene = CONFIG.Scene.documentClass;
  CONFIG.Scene.documentClass = class CPRScene extends BaseScene {
    prepareDerivedData() {
      super.prepareDerivedData();
      this.levels.forEach(prepare);
      this.tiles.forEach(prepare);
      this.tokens.forEach(prepare);
    }
  };
}
