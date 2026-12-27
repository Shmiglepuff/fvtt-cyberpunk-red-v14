/**
 * Shared constants, IDs, themes, stickers, district labels, channels, and reaction presets
 * for Night City Agent OS (`cpr-agent-net` v2.0.0).
 */

export const MODULE_ID = "cpr-agent-net";
export const SOCKET_CHANNEL = `module.${MODULE_ID}`;
export const ASSET_VERSION = "2.16.0";
export const STARTER_PACK_VERSION = 2;
export const NIGHT_CITY_MAP_MODULE_ID = "cpr-night-city-map";

export const SETTINGS_KEYS = Object.freeze({
  WORLD_STATE: "worldState",
  STARTER_VERSION: "starterVersion",
  ALLOW_PLAYER_GROUPS: "allowPlayerGroups",
  ALLOW_PLAYER_POSTS: "allowPlayerPosts",
  ALLOW_EB_TRANSFERS: "allowEbTransfers",
  IN_WORLD_YEAR: "inWorldYear",
  SHOW_TOP_BAR_BUTTON: "showTopBarButton",
  ENABLE_SOUNDS: "enableSounds",
  SOUND_VOLUME: "soundVolume",
  DOCK_SIDE: "dockSide",
  ACTIVE_PERSONA: "activePersona",
  READ_STATE: "readState",
  THEME: "theme",
  CUSTOM_WALLPAPER: "customWallpaper",
  PHONE_SCALE: "phoneScale",
  ENABLE_FX: "enableFx",
  DND_MODE: "dndMode",
  FREE_POSITION: "freePosition",
});

export const WALLPAPER_ASSET = `systems/cyberpunk-red-core/night-city/${MODULE_ID}/assets/agent-wallpaper.webp`;

export const AGENT_THEMES = Object.freeze([
  {
    id: "crimson",
    labelRu: "Кровавый Обсидиан",
    labelEn: "Crimson Obsidian",
    accent: "#ff2844",
    secondary: "#38f6ff",
    wallpaper: `systems/cyberpunk-red-core/night-city/${MODULE_ID}/assets/agent-wallpaper.webp`,
  },
  {
    id: "nightcity",
    labelRu: "Найт-Сити 2077",
    labelEn: "Night City 2077",
    accent: "#fcee0a",
    secondary: "#24f7e4",
    wallpaper: `systems/cyberpunk-red-core/night-city/${MODULE_ID}/assets/wallpaper-nightcity.webp`,
  },
  {
    id: "arasaka",
    labelRu: "Арасака Корп",
    labelEn: "Arasaka Corp",
    accent: "#e11d38",
    secondary: "#f5b841",
    wallpaper: `systems/cyberpunk-red-core/night-city/${MODULE_ID}/assets/wallpaper-arasaka.webp`,
  },
  {
    id: "militech",
    labelRu: "Милитех",
    labelEn: "Militech",
    accent: "#ffcb59",
    secondary: "#b2e3bf",
    wallpaper: `systems/cyberpunk-red-core/night-city/${MODULE_ID}/assets/posts/post-ncpd-raid.webp`,
  },
  {
    id: "kiroshi",
    labelRu: "Кироши",
    labelEn: "Kiroshi",
    accent: "#86aaff",
    secondary: "#42ffef",
    wallpaper: `systems/cyberpunk-red-core/night-city/${MODULE_ID}/assets/wallpaper-nightcity.webp`,
  },
  {
    id: "mox",
    labelRu: "Мокс / Неон",
    labelEn: "Mox Neon",
    accent: "#ff2a85",
    secondary: "#00f0ff",
    wallpaper: `systems/cyberpunk-red-core/night-city/${MODULE_ID}/assets/wallpaper-mox.webp`,
  },
]);

export const AGENT_STICKERS = Object.freeze([
  {
    id: "afterlife",
    labelRu: "Посмертие",
    labelEn: "Afterlife",
    src: `systems/cyberpunk-red-core/night-city/${MODULE_ID}/assets/stickers/sticker-afterlife.webp`,
  },
  {
    id: "eddies",
    labelRu: "Эдди вперёд",
    labelEn: "Eddies First",
    src: `systems/cyberpunk-red-core/night-city/${MODULE_ID}/assets/stickers/sticker-eddies.webp`,
  },
  {
    id: "traumateam",
    labelRu: "Trauma Team",
    labelEn: "Trauma Team",
    src: `systems/cyberpunk-red-core/night-city/${MODULE_ID}/assets/stickers/sticker-traumateam.webp`,
  },
  {
    id: "netrun",
    labelRu: "Взлом / Нетраннер",
    labelEn: "Breach / Netrun",
    src: `systems/cyberpunk-red-core/night-city/${MODULE_ID}/assets/stickers/sticker-netrun.webp`,
  },
]);

export const NIGHT_CITY_DISTRICTS = Object.freeze([
  { id: "watson", ru: "Уотсон", en: "Watson", color: "#24f7e4" },
  { id: "city-center", ru: "Центр города", en: "City Center", color: "#38bdf8" },
  { id: "westbrook", ru: "Уэстбрук", en: "Westbrook", color: "#fcee0a" },
  { id: "heywood", ru: "Хейвуд", en: "Heywood", color: "#ff8a00" },
  { id: "santo-domingo", ru: "Санто-Доминго", en: "Santo Domingo", color: "#f97316" },
  { id: "pacifica", ru: "Пасифика", en: "Pacifica", color: "#c084fc" },
  { id: "dogtown", ru: "Дог-Таун", en: "Dogtown", color: "#ff2844" },
  { id: "morro-rock", ru: "Морро-Рок", en: "Morro Rock", color: "#60a5fa" },
  { id: "badlands", ru: "Пустоши", en: "Badlands", color: "#fbbf24" },
]);

export const N54_CHANNELS = Object.freeze([
  { id: "n54", labelRu: "N54 NEWS", labelEn: "N54 NEWS", accent: "#ff2844" },
  { id: "wns", labelRu: "WNS ЭФИР", labelEn: "WNS WIRE", accent: "#38bdf8" },
  { id: "datapool", labelRu: "СИТИНЕТ-ПУЛ", labelEn: "CITINET POOL", accent: "#24f7e4" },
  { id: "dogtown", labelRu: "СЛУХИ ДОГ-ТАУНА", labelEn: "DOGTOWN RUMORS", accent: "#fcee0a" },
]);

export const NEWS_PRIORITIES = Object.freeze({
  BREAKING: "breaking",
  CITY: "city",
  RUMOR: "rumor",
  GIG: "gig",
});

export const GIG_STATUSES = Object.freeze({
  OPEN: "open",
  ACTIVE: "active",
  COMPLETED: "completed",
  FAILED: "failed",
});

export const CHAT_REACTIONS = Object.freeze(["⚡", "🔥", "💀", "🦾", "€$", "👁"]);

export const APP_ROUTES = Object.freeze({
  HOME: "home",
  STORY: "story",
  DARKNET: "darknet",
  BROWSER:"browser",
  GALLERY:"gallery",
  SCANNER:"scanner",
  CHATS: "chats",
  CHAT_THREAD: "chat-thread",
  CITINET: "citinet",
  PROFILE: "profile",
  NEWS: "news",
  GIGS: "gigs",
  CONTACTS: "contacts",
  WALLET: "wallet",
  NOTIFICATIONS: "notifications",
  GM_DECK: "gm-deck",
});

export const FALLBACK_LOCATIONS = Object.freeze([
  { id: "nc-afterlife", nameRu: "Посмертие", nameEn: "Afterlife", district: "watson", category: "club" },
  { id: "nc-viktor-clinic", nameRu: "Клиника Виктора Вектора", nameEn: "Viktor Vektor's Clinic", district: "watson", category: "ripperdoc" },
  { id: "nc-regina-office", nameRu: "Офис Реджины Джонс", nameEn: "Regina Jones' Office", district: "watson", category: "fixer" },
  { id: "nc-lizzies", nameRu: "Бар «Лиззис»", nameEn: "Lizzie's Bar", district: "watson", category: "club" },
  { id: "nc-arasaka-tower", nameRu: "Башня Арасаки", nameEn: "Arasaka Tower", district: "city-center", category: "corp" },
  { id: "nc-corpo-plaza", nameRu: "Корпо-Плаза", nameEn: "Corpo Plaza", district: "city-center", category: "landmark" },
  { id: "nc-wakako-parlor", nameRu: "Зал Вакако Окады", nameEn: "Wakako's Pachinko Parlor", district: "westbrook", category: "fixer" },
  { id: "nc-clouds", nameRu: "Клуб «Облака» (H8)", nameEn: "Clouds (H8)", district: "westbrook", category: "club" },
  { id: "nc-el-coyote", nameRu: "Эль Койоте Кохо", nameEn: "El Coyote Cojo", district: "heywood", category: "club" },
  { id: "nc-embers", nameRu: "Клуб «Угли» (Embers)", nameEn: "Embers", district: "heywood", category: "club" },
  { id: "nc-dogtown-stadium", nameRu: "Стадион Дог-Тауна (Чёрный рынок)", nameEn: "Dogtown Stadium Black Market", district: "dogtown", category: "vendor" },
  { id: "nc-black-sapphire", nameRu: "Чёрный сапфир", nameEn: "Black Sapphire", district: "dogtown", category: "landmark" },
  { id: "nc-morro-rock", nameRu: "Космодром Морро-Рок", nameEn: "Morro Rock Spaceport", district: "morro-rock", category: "transit" },
]);
