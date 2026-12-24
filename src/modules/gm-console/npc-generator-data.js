/**
 * Pure Foundry-free Corebook-accurate Cyberpunk RED + 2077 CEMK NPC & Squad Generator engine.
 * - Exact Corebook derived math (HP, Seriously Wounded, Walk/Run, Humanity, Bullet Dodge REF >= 8)
 * - 5 Threat Tiers (Mook, Hardened, Lieutenant, Mini-Boss, Boss/Cyberpsycho)
 * - 17 Night City Factions & 13 Tactical/Social Archetypes
 * - 12 Canonical Quick Presets & Auto-Balanced Squad Composer
 */

import { normName } from "./core/util.js";

export const NPC_STAT_KEYS = Object.freeze([
  "int",
  "ref",
  "dex",
  "tech",
  "cool",
  "will",
  "luck",
  "move",
  "body",
  "emp",
]);

export const NPC_STAT_LABELS = Object.freeze({
  int: "ИНТ",
  ref: "РЕА",
  dex: "ЛОВ",
  tech: "ТЕХ",
  cool: "ХАР",
  will: "ВОЛ",
  luck: "УДЧ",
  move: "СКР",
  body: "ТЕЛ",
  emp: "ЭМП",
});

export const NPC_THREAT_TIERS = Object.freeze([
  {
    id: "mook",
    label: "Рядовой (Mook)",
    short: "РЯДОВОЙ",
    tone: "cyan",
    combatBase: 10,
    secondaryBase: 8,
    roleRank: 0,
    statSpread: { primary: 6, secondary: 5, dump: 4 },
    ebMin: 40,
    ebMax: 150,
    weight: 1,
    sheetType: "mook",
    hardened: false,
  },
  {
    id: "hardened",
    label: "Закалённый (Hardened)",
    short: "ЗАКАЛЁННЫЙ",
    tone: "ok",
    combatBase: 12,
    secondaryBase: 10,
    roleRank: 2,
    statSpread: { primary: 7, secondary: 6, dump: 4 },
    ebMin: 120,
    ebMax: 350,
    weight: 1.6,
    sheetType: "mook",
    hardened: true,
  },
  {
    id: "lieutenant",
    label: "Лейтенант",
    short: "ЛЕЙТЕНАНТ",
    tone: "warn",
    combatBase: 14,
    secondaryBase: 11,
    roleRank: 4,
    statSpread: { primary: 8, secondary: 6, dump: 5 },
    ebMin: 250,
    ebMax: 700,
    weight: 2.5,
    sheetType: "mook",
    hardened: true,
  },
  {
    id: "miniboss",
    label: "Мини-босс",
    short: "МИНИ-БОСС",
    tone: "warn",
    combatBase: 15,
    secondaryBase: 12,
    roleRank: 6,
    statSpread: { primary: 8, secondary: 7, dump: 5 },
    ebMin: 500,
    ebMax: 1500,
    weight: 4,
    sheetType: "character",
    hardened: true,
  },
  {
    id: "boss",
    label: "Босс / Киберпсих",
    short: "БОСС",
    tone: "danger",
    combatBase: 17,
    secondaryBase: 13,
    roleRank: 7,
    statSpread: { primary: 8, secondary: 8, dump: 5 },
    ebMin: 1200,
    ebMax: 3500,
    weight: 6.5,
    sheetType: "character",
    hardened: true,
  },
]);

export const NPC_FACTIONS = Object.freeze([
  {
    id: "street",
    label: "Улица / Независимые",
    tag: "STREET",
    district: "Уотсон",
  },
  { id: "ncpd", label: "NCPD", tag: "NCPD", district: "Центр города" },
  {
    id: "maxtac",
    label: "MaxTac (Психоотряд)",
    tag: "MAXTAC",
    district: "Центр города",
  },
  {
    id: "trauma",
    label: "Trauma Team",
    tag: "TRAUMA",
    district: "Центр города",
  },
  { id: "arasaka", label: "Арасака", tag: "ARASAKA", district: "Центр города" },
  {
    id: "militech",
    label: "Милитех",
    tag: "MILITECH",
    district: "Центр города",
  },
  {
    id: "netwatch",
    label: "Сетевой Дозор",
    tag: "NETWATCH",
    district: "Центр города",
  },
  {
    id: "barghest",
    label: "БАРГЕСТ (Дог-Таун)",
    tag: "BARGHEST",
    district: "Дог-Таун",
  },
  { id: "maelstrom", label: "Мальстрём", tag: "MAELSTROM", district: "Уотсон" },
  { id: "tyger", label: "Когти Тигра", tag: "TYGERS", district: "Уэстбрук" },
  {
    id: "valentinos",
    label: "Валентино",
    tag: "VALENTINOS",
    district: "Хейвуд",
  },
  { id: "sixth", label: "6-я улица", tag: "6TH ST", district: "Санто-Доминго" },
  { id: "voodoo", label: "Вудуисты", tag: "VDB", district: "Пасифика" },
  { id: "animals", label: "Животные", tag: "ANIMALS", district: "Пасифика" },
  { id: "mox", label: "Мокс", tag: "MOX", district: "Уотсон" },
  { id: "scavs", label: "Мусорщики", tag: "SCAVS", district: "Пасифика" },
  {
    id: "nomads",
    label: "Кочевники (Альдекальдо)",
    tag: "NOMAD",
    district: "Пустоши",
  },
]);

export const NPC_SKILLS_MAP = Object.freeze({
  handgun: { stat: "ref", en: "Handgun", ru: "Пистолеты" },
  shoulderArms: {
    stat: "ref",
    en: "Shoulder Arms",
    ru: "Длинноствольное оружие",
  },
  autofire: { stat: "ref", en: "Autofire", ru: "Автоогонь" },
  heavyWeapons: { stat: "ref", en: "Heavy Weapons", ru: "Тяжёлое оружие" },
  meleeWeapon: { stat: "dex", en: "Melee Weapon", ru: "Оружие ближнего боя" },
  brawling: { stat: "dex", en: "Brawling", ru: "Рукопашный бой" },
  evasion: { stat: "dex", en: "Evasion", ru: "Уклонение" },
  athletics: { stat: "dex", en: "Athletics", ru: "Атлетика" },
  stealth: { stat: "dex", en: "Stealth", ru: "Скрытность" },
  perception: { stat: "int", en: "Perception", ru: "Внимательность" },
  tactics: { stat: "int", en: "Tactics", ru: "Тактика" },
  education: { stat: "int", en: "Education", ru: "Образование" },
  business: { stat: "int", en: "Business", ru: "Бизнес" },
  bureaucracy: { stat: "int", en: "Bureaucracy", ru: "Бюрократия" },
  tracking: { stat: "int", en: "Tracking", ru: "Выслеживание" },
  concealReveal: {
    stat: "int",
    en: "Conceal/Reveal Object",
    ru: "Сокрытие/поиск объекта",
  },
  concentration: { stat: "will", en: "Concentration", ru: "Концентрация" },
  endurance: { stat: "will", en: "Endurance", ru: "Выносливость" },
  resistTorture: {
    stat: "will",
    en: "Resist Torture/Drugs",
    ru: "Сопротивление пыткам/препаратам",
  },
  conversation: { stat: "emp", en: "Conversation", ru: "Беседа" },
  humanPerception: {
    stat: "emp",
    en: "Human Perception",
    ru: "Понимание людей",
  },
  persuasion: { stat: "cool", en: "Persuasion", ru: "Убеждение" },
  streetwise: { stat: "cool", en: "Streetwise", ru: "Знание улиц" },
  interrogation: { stat: "cool", en: "Interrogation", ru: "Допрос" },
  bribery: { stat: "cool", en: "Bribery", ru: "Подкуп" },
  trading: { stat: "cool", en: "Trading", ru: "Торговля" },
  wardrobe: { stat: "cool", en: "Wardrobe & Style", ru: "Гардероб и стиль" },
  firstAid: { stat: "tech", en: "First Aid", ru: "Первая помощь" },
  paramedic: { stat: "tech", en: "Paramedic", ru: "Парамедик" },
  cybertech: { stat: "tech", en: "Cybertech", ru: "Кибертехнологии" },
  electronics: {
    stat: "tech",
    en: "Electronics/Security Tech",
    ru: "Электроника/системы безопасности",
  },
  weaponstech: { stat: "tech", en: "Weaponstech", ru: "Оружейные технологии" },
  basicTech: { stat: "tech", en: "Basic Tech", ru: "Базовая техника" },
  demolitions: { stat: "tech", en: "Demolitions", ru: "Подрывное дело" },
  pickLock: { stat: "tech", en: "Pick Lock", ru: "Взлом замков" },
  landVehicleTech: {
    stat: "tech",
    en: "Land Vehicle Tech",
    ru: "Наземный транспорт",
  },
  driveLand: { stat: "ref", en: "Drive Land Vehicle", ru: "Вождение" },
});

export const NPC_ARCHETYPES = Object.freeze([
  {
    id: "ganger",
    label: "Уличный боевик / Гангстер",
    purpose: "combat",
    roleName: "Solo",
    primaryStats: ["ref", "dex", "body"],
    secondaryStats: ["move", "will", "cool"],
    primarySkills: ["handgun", "brawling", "meleeWeapon", "evasion"],
    secondarySkills: ["athletics", "streetwise", "perception", "stealth"],
    weaponsCore: ["Very Heavy Pistol", "Heavy SMG", "Baseball Bat"],
    weapons2077: ["Very Heavy Pistol", "Heavy SMG", "Combat Knife"],
    cyberware: ["Rippers", "Cybereye"],
    cyberwareHL: 10,
    gear: ["Agent"],
    drugs: ["Smash"],
  },
  {
    id: "trooper",
    label: "Штурмовик / Оперативник",
    purpose: "combat",
    roleName: "Solo",
    primaryStats: ["ref", "dex", "will"],
    secondaryStats: ["body", "move", "int"],
    primarySkills: ["shoulderArms", "autofire", "evasion", "handgun"],
    secondarySkills: ["tactics", "perception", "athletics", "concentration"],
    weaponsCore: ["Assault Rifle", "Heavy Pistol"],
    weapons2077: ["Assault Rifle", "Heavy Pistol"],
    cyberware: ["Kerenzikov", "Cybereye"],
    cyberwareHL: 14,
    gear: ["Agent"],
    drugs: ["Stim"],
  },
  {
    id: "sniper",
    label: "Снайпер / Ликвидатор",
    purpose: "combat",
    roleName: "Solo",
    primaryStats: ["ref", "dex", "int"],
    secondaryStats: ["cool", "will", "move"],
    primarySkills: ["shoulderArms", "stealth", "perception", "evasion"],
    secondarySkills: ["concealReveal", "athletics", "handgun", "concentration"],
    weaponsCore: ["Sniper Rifle", "Heavy Pistol"],
    weapons2077: ["Sniper Rifle", "Heavy Pistol"],
    cyberware: ["Cybereye", "Image Enhance", "Kerenzikov"],
    cyberwareHL: 17,
    gear: ["Agent"],
    drugs: [],
  },
  {
    id: "blade",
    label: "Клинок / Кибер-ниндзя",
    purpose: "combat",
    roleName: "Solo",
    primaryStats: ["dex", "ref", "move"],
    secondaryStats: ["will", "body", "cool"],
    primarySkills: ["meleeWeapon", "evasion", "stealth", "athletics"],
    secondarySkills: ["brawling", "perception", "handgun", "concentration"],
    weaponsCore: ["Heavy Melee", "Very Heavy Melee"],
    weapons2077: ["Very Heavy Melee", "Combat Knife"],
    cyberware: ["Sandevistan", "Wolvers", "Subdermal Grip"],
    cyberwareHL: 21,
    gear: ["Agent"],
    drugs: [],
  },
  {
    id: "heavy",
    label: "Тяжёлый боец / Громила",
    purpose: "combat",
    roleName: "Solo",
    primaryStats: ["body", "will", "ref"],
    secondaryStats: ["dex", "move", "cool"],
    primarySkills: ["shoulderArms", "brawling", "heavyWeapons", "athletics"],
    secondarySkills: ["endurance", "resistTorture", "perception", "evasion"],
    weaponsCore: ["Shotgun", "Heavy Melee"],
    weapons2077: ["Shotgun", "Heavy Melee"],
    cyberware: ["Grafted Muscle and Bone Lace", "Subdermal Armor"],
    cyberwareHL: 28,
    gear: ["Agent"],
    drugs: ["Black Lace"],
  },
  {
    id: "netrunner",
    label: "Нетраннер / Взломщик",
    purpose: "net",
    roleName: "Netrunner",
    primaryStats: ["int", "ref", "tech"],
    secondaryStats: ["dex", "cool", "will"],
    primarySkills: ["electronics", "handgun", "perception", "evasion"],
    secondarySkills: ["stealth", "concentration", "cybertech", "concealReveal"],
    weaponsCore: ["Heavy Pistol"],
    weapons2077: ["Heavy Pistol"],
    cyberware: ["Neural Link", "Interface Plugs", "Cybereye"],
    cyberwareHL: 14,
    gear: ["Cyberdeck", "Agent"],
    programs: ["Sword", "Armor", "Shield", "Banhammer"],
    drugs: ["Boost"],
  },
  {
    id: "fixer",
    label: "Фиксер / Посредник",
    purpose: "social",
    roleName: "Fixer",
    primaryStats: ["cool", "int", "emp"],
    secondaryStats: ["ref", "will", "dex"],
    primarySkills: ["streetwise", "trading", "persuasion", "humanPerception"],
    secondarySkills: ["bribery", "conversation", "handgun", "perception"],
    weaponsCore: ["Very Heavy Pistol"],
    weapons2077: ["Very Heavy Pistol"],
    cyberware: ["Internal Agent", "AudioVox"],
    cyberwareHL: 7,
    gear: ["Agent"],
    drugs: [],
  },
  {
    id: "ripperdoc",
    label: "Рипердок / Медтехник",
    purpose: "social",
    roleName: "Medtech",
    primaryStats: ["tech", "int", "emp"],
    secondaryStats: ["will", "dex", "cool"],
    primarySkills: ["paramedic", "cybertech", "firstAid", "humanPerception"],
    secondarySkills: ["education", "perception", "handgun", "evasion"],
    weaponsCore: ["Heavy Pistol"],
    weapons2077: ["Heavy Pistol"],
    cyberware: ["Medscanner", "Biomonitor", "Cybereye"],
    cyberwareHL: 10,
    gear: ["Airhypo", "Medscanner", "Agent"],
    drugs: ["Speedheal", "Stim"],
  },
  {
    id: "tech",
    label: "Техник / Оружейник",
    purpose: "social",
    roleName: "Tech",
    primaryStats: ["tech", "int", "ref"],
    secondaryStats: ["dex", "will", "cool"],
    primarySkills: ["basicTech", "weaponstech", "electronics", "cybertech"],
    secondarySkills: ["demolitions", "pickLock", "handgun", "perception"],
    weaponsCore: ["Heavy SMG", "Heavy Pistol"],
    weapons2077: ["Heavy SMG", "Heavy Pistol"],
    cyberware: ["Cybereye", "Image Enhance", "Subdermal Pocket"],
    cyberwareHL: 10,
    gear: ["Agent"],
    drugs: [],
  },
  {
    id: "nomad",
    label: "Кочевник / Водитель-разведчик",
    purpose: "combat",
    roleName: "Nomad",
    primaryStats: ["ref", "tech", "body"],
    secondaryStats: ["dex", "will", "move"],
    primarySkills: [
      "driveLand",
      "shoulderArms",
      "landVehicleTech",
      "perception",
    ],
    secondarySkills: ["handgun", "evasion", "athletics", "tracking"],
    weaponsCore: ["Shotgun", "Heavy Pistol"],
    weapons2077: ["Shotgun", "Heavy Pistol"],
    cyberware: ["Interface Plugs", "Neural Link"],
    cyberwareHL: 14,
    gear: ["Agent"],
    drugs: [],
  },
  {
    id: "exec",
    label: "Корпорат / Менеджер",
    purpose: "social",
    roleName: "Exec",
    primaryStats: ["cool", "int", "emp"],
    secondaryStats: ["will", "ref", "dex"],
    primarySkills: ["business", "bureaucracy", "persuasion", "humanPerception"],
    secondarySkills: ["wardrobe", "bribery", "conversation", "handgun"],
    weaponsCore: ["Medium Pistol"],
    weapons2077: ["Medium Pistol"],
    cyberware: ["Internal Agent", "Biomonitor"],
    cyberwareHL: 3,
    gear: ["Agent"],
    drugs: [],
  },
  {
    id: "bodyguard",
    label: "Телохранитель / Вышибала",
    purpose: "combat",
    roleName: "Solo",
    primaryStats: ["body", "ref", "will"],
    secondaryStats: ["dex", "int", "move"],
    primarySkills: ["brawling", "handgun", "shoulderArms", "perception"],
    secondarySkills: ["evasion", "athletics", "interrogation", "concealReveal"],
    weaponsCore: ["Shotgun", "Heavy Pistol"],
    weapons2077: ["Shotgun", "Heavy Pistol"],
    cyberware: ["Subdermal Armor", "Biomonitor"],
    cyberwareHL: 14,
    gear: ["Agent"],
    drugs: [],
  },
  {
    id: "cyberpsycho",
    label: "Киберпсих / Срыв хрома",
    purpose: "boss",
    roleName: "Solo",
    primaryStats: ["body", "ref", "dex"],
    secondaryStats: ["will", "move", "int"],
    primarySkills: ["meleeWeapon", "brawling", "shoulderArms", "evasion"],
    secondarySkills: [
      "athletics",
      "heavyWeapons",
      "resistTorture",
      "perception",
    ],
    weaponsCore: ["Assault Rifle", "Very Heavy Melee"],
    weapons2077: ["Assault Rifle", "Very Heavy Melee"],
    cyberware: [
      "Implanted Linear Frame ∑ (Sigma)",
      "Subdermal Armor",
      "Sandevistan",
      "Wolvers",
    ],
    cyberwareHL: 52,
    gear: [],
    drugs: ["Black Lace"],
  },
]);

export const NPC_QUICK_PRESETS = Object.freeze([
  {
    id: "booster",
    name: "Бустер-головорез",
    archetypeId: "ganger",
    factionId: "street",
    tierId: "mook",
    desc: "Уличный бандит с пистолетом и ножом (SP 7, База 10)",
  },
  {
    id: "ncpd-patrol",
    name: "Патрульный NCPD",
    archetypeId: "trooper",
    factionId: "ncpd",
    tierId: "hardened",
    desc: "Закалённый офицер патруля (SP 11, База 12)",
  },
  {
    id: "maxtac-hunter",
    name: "Оперативник MaxTac",
    archetypeId: "trooper",
    factionId: "maxtac",
    tierId: "boss",
    desc: "Элитный психоотряд: REF 8 уклонение, SP 13, База 17",
  },
  {
    id: "arasaka-spec",
    name: "Ликвидатор Арасаки",
    archetypeId: "blade",
    factionId: "arasaka",
    tierId: "miniboss",
    desc: "Кибер-ниндзя с Сандевистаном и катаной (REF 8, База 15)",
  },
  {
    id: "militech-grunt",
    name: "Десантник Милитеха",
    archetypeId: "trooper",
    factionId: "militech",
    tierId: "lieutenant",
    desc: "Штурмовая винтовка + тактическая подготовка (SP 11, База 14)",
  },
  {
    id: "trauma-medic",
    name: "Парамедик Trauma Team",
    archetypeId: "ripperdoc",
    factionId: "trauma",
    tierId: "lieutenant",
    desc: "Боевой медик с Speedheal и бронежилетом (SP 11)",
  },
  {
    id: "maelstrom-chrome",
    name: "Боевик Мальстрёма",
    archetypeId: "heavy",
    factionId: "maelstrom",
    tierId: "hardened",
    desc: "Перегружен хромом, дробовик и Black Lace (SP 11)",
  },
  {
    id: "tyger-blade",
    name: "Клинок Когтей Тигра",
    archetypeId: "blade",
    factionId: "tyger",
    tierId: "lieutenant",
    desc: "Быстрый ближний бой, уклонение от пуль (REF 8)",
  },
  {
    id: "voodoo-runner",
    name: "Нетраннер Вудуистов",
    archetypeId: "netrunner",
    factionId: "voodoo",
    tierId: "lieutenant",
    desc: "Интерфейс 4+, Кибердека и боевые программы",
  },
  {
    id: "street-fixer",
    name: "Уличный Фиксер",
    archetypeId: "fixer",
    factionId: "street",
    tierId: "lieutenant",
    desc: "Социальный посредник, связи и торговля (База 14)",
  },
  {
    id: "clinic-ripper",
    name: "Рипердок-подпольщик",
    archetypeId: "ripperdoc",
    factionId: "street",
    tierId: "hardened",
    desc: "Кибертехника, парамедик и медкабинет",
  },
  {
    id: "cyberpsycho-boss",
    name: "Киберпсих на срыве",
    archetypeId: "cyberpsycho",
    factionId: "street",
    tierId: "boss",
    desc: "ТЕЛ 12, РЕА 8, Сандевистан + Линейный каркас (Босс)",
  },
]);

const FIRST_NAMES = [
  "Виктор",
  "Кира",
  "Данте",
  "Ребекка",
  "Такеши",
  "Матео",
  "Нова",
  "Рэй",
  "Алина",
  "Маркус",
  "Сора",
  "Габриэль",
  "Яна",
  "Казуо",
  "Диего",
  "Лекс",
  "Вера",
  "Сайлас",
  "Кай",
  "Элена",
  "Акира",
  "Зоя",
  "Декс",
  "Мико",
  "Ирис",
];

const SURNAMES = [
  "Кросс",
  "Сато",
  "Варгас",
  "Ковальски",
  "Мёрфи",
  "Танака",
  "Дельгадо",
  "Новак",
  "Чэнь",
  "Рейес",
  "Волков",
  "Ким",
  "Морено",
  "Келлер",
  "Ватанабэ",
  "Фокс",
];

const CALLSIGNS = [
  "Глитч",
  "Бритва",
  "Спарк",
  "Шрам",
  "Вектор",
  "Пепел",
  "Хром",
  "Зеро",
  "Шип",
  "Импульс",
  "Кобра",
  "Дым",
  "Вольт",
  "Тень",
  "Клык",
  "Молот",
  "Синт",
  "Фантом",
  "Скальпель",
  "Байпас",
];

const APPEARANCES = [
  "Матовый чёрный тренч, янтарная оптика Кироси, свежий шрам у нейропорта.",
  "Протёртая куртка с неоновым воротником, хромированная левая кисть и схемы на шее.",
  "Тактический бронежилет поверх тёмного комбинезона, респиратор и стрижка «ёжик».",
  "Дорогой корп-костюм с кевларовой подкладкой и холодный взгляд визора.",
  "Яркая уличная куртка с голографическими нашивками и мигающие диоды на висках.",
  "Тяжёлая кожанка с металлическими пластинами и заметные швы подкожной брони.",
  "Белая куртка медтеха со следами антисептика, биомонитор на запястье.",
];

const QUIRKS = [
  "Постоянно крутит в пальцах старую зашифрованную щепку.",
  "Говорит отрывисто, словно диктует рапорт в голофон.",
  "Один киберглаз слегка подёргивается при стрессе.",
  "Жуёт мятный стимулятор и не терпит, когда подходят со спины.",
  "Уважает профи: при чистой работе готов пойти на сделку.",
  "Проверяет сигнал Нейропорта каждые две минуты — боится Сетевого Дозора.",
  "При тяжёлом ранении первым ищет путь к отступлению.",
];

const MOTIVATIONS = [
  "Копит 5 000 eb на замену бракованного импланта в клинике.",
  "Отрабатывает долг местному фиксеру и не может позволить себе провал.",
  "Выполняет жёсткий контракт — премия зависит от отсутствия свидетелей.",
  "Ищет украденную щепку с компроматом на главу своей же фракции.",
  "Прикрывает напарников и просто хочет дожить до конца смены.",
  "Охотится за репутацией в CitiNet и пишет стычки на брейнданс.",
];

const HOOKS = [
  "В Агенте свежее голосовое с координатами схрона в Дог-Тауне.",
  "Носит при себе чип-ключ от закрытой тех-двери на ближайшем объекте.",
  "Знает пароль от локальных камер и отдаст его за жизнь или 300 eb.",
  "На биомониторе стоит корпоративный маячок — через 10 мин. после смерти прилетит проверка.",
  "Тайно сливает информацию конкурирующей банде и боится разоблачения.",
];

const VOICES = [
  "хриплый с помехами вокодера",
  "быстрый уличный сленг",
  "ледяной корпоративный тон",
  "тихий шёпот с нервным смешком",
  "командный бас",
  "усталый и циничный",
];

const POCKET_LOOT = [
  "Зашифрованная щепка с 2D-картой ближайших камер",
  "Пачка синтетических сигарет и зажигалка Arasaka",
  "Флакон дешёвого стима (1 доза)",
  "Потрескавшийся Агент с 3 непрочитанными сообщениями",
  "Запасной магазин с бронебойными патронами (10 шт.)",
  "Ключ-карта от технического лифта",
  "Брейнданс-чип с чёрного рынка Кабуки",
];

function createRng(seed = null) {
  if (seed === null || seed === undefined || seed === "") {
    return () => Math.random();
  }
  let h = 2166136261;
  const s = String(seed);
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clampInt(val, min, max) {
  return Math.max(min, Math.min(max, Math.round(Number(val) || 0)));
}

function pickOne(arr, rng) {
  return arr[Math.floor(rng() * arr.length)];
}

function randInt(min, max, rng) {
  return Math.floor(rng() * (max - min + 1)) + min;
}

function armorForTier(tierId, archetypeId) {
  if (archetypeId === "cyberpsycho") {
    return { body: "Subdermal Armor", head: "Subdermal Armor", sp: 11 };
  }
  if (
    archetypeId === "fixer" ||
    archetypeId === "ripperdoc" ||
    archetypeId === "exec"
  ) {
    return tierId === "miniboss" || tierId === "boss"
      ? {
          body: "Light Armorjack (Body)",
          head: "Light Armorjack (Head)",
          sp: 11,
        }
      : { body: "Kevlar® (Body)", head: "Kevlar® (Head)", sp: 7 };
  }
  switch (tierId) {
    case "mook":
      return { body: "Kevlar® (Body)", head: "Kevlar® (Head)", sp: 7 };
    case "hardened":
    case "lieutenant":
      return {
        body: "Light Armorjack (Body)",
        head: "Light Armorjack (Head)",
        sp: 11,
      };
    case "miniboss":
      return {
        body: "Medium Armorjack (Body)",
        head: "Medium Armorjack (Head)",
        sp: 12,
      };
    case "boss":
      return {
        body: "Heavy Armorjack (Body)",
        head: "Heavy Armorjack (Head)",
        sp: 13,
      };
    default:
      return {
        body: "Light Armorjack (Body)",
        head: "Light Armorjack (Head)",
        sp: 11,
      };
  }
}

/**
 * Exact Cyberpunk RED Corebook derived stats calculation:
 * - HP = 10 + 5 * ceil((BODY + WILL) / 2)
 * - Seriously Wounded = ceil(HP / 2)
 * - Walk = MOVE * 2, Run = MOVE * 4
 * - Humanity = max(0, EMP_max * 10 - cyberwareHL), current EMP = floor(Humanity / 10)
 * - Bullet Dodge unlocked when REF >= 8
 */
export function computeNpcDerived(stats, cyberwareHL = 0) {
  const body = Math.max(1, Math.round(Number(stats?.body) || 5));
  const will = Math.max(1, Math.round(Number(stats?.will) || 5));
  const move = Math.max(1, Math.round(Number(stats?.move) || 5));
  const ref = Math.max(1, Math.round(Number(stats?.ref) || 5));
  const empMax = Math.max(
    1,
    Math.round(Number(stats?.empMax ?? stats?.emp) || 5),
  );
  const hl = Math.max(0, Math.round(Number(cyberwareHL) || 0));

  const hp = 10 + 5 * Math.ceil((body + will) / 2);
  const seriouslyWounded = Math.ceil(hp / 2);
  const humanityMax = empMax * 10;
  const humanity = Math.max(0, humanityMax - hl);
  const empCurrent =
    stats?.emp !== undefined && hl === 0
      ? Math.max(0, Math.round(Number(stats.emp)))
      : Math.max(0, Math.floor(humanity / 10));

  return {
    hp,
    seriouslyWounded,
    deathSave: body,
    walk: move * 2,
    run: move * 4,
    humanityMax,
    humanity,
    empMax,
    empCurrent,
    canDodgeBullets: ref >= 8,
    cyberpsychosis: humanity <= 14,
  };
}

/** Compute sorted top skill bases (`STAT + Skill Level`) for preview cards. */
export function computeTopSkillBases(stats, skills = {}, limit = 8) {
  const rows = [];
  for (const [key, level] of Object.entries(skills || {})) {
    const def = NPC_SKILLS_MAP[key];
    const lvl = Number(level);
    if (!def || !Number.isFinite(lvl) || lvl <= 0) continue;
    const statVal = Number(stats?.[def.stat] ?? 5);
    rows.push({
      key,
      stat: def.stat,
      en: def.en,
      ru: def.ru,
      level: lvl,
      base: statVal + lvl,
    });
  }
  rows.sort((a, b) => b.base - a.base || b.level - a.level);
  return rows.slice(0, limit);
}

/** Recompute derived stats, top skills, and metadata after manual edits. */
export function hydrateNpcBlueprint(raw) {
  const tier =
    NPC_THREAT_TIERS.find((t) => t.id === raw.tierId) ?? NPC_THREAT_TIERS[1];
  const faction =
    NPC_FACTIONS.find((f) => f.id === raw.factionId) ?? NPC_FACTIONS[0];
  const arch =
    NPC_ARCHETYPES.find((a) => a.id === raw.archetypeId) ?? NPC_ARCHETYPES[0];

  const derived = computeNpcDerived(raw.stats, raw.cyberwareHL || 0);
  const stats = {
    ...raw.stats,
    empMax: raw.stats?.empMax ?? derived.empMax,
  };
  const topSkills = computeTopSkillBases(stats, raw.skills, 8);

  return {
    ...raw,
    stats,
    derived,
    topSkills,
    tierMeta: tier,
    factionMeta: faction,
    archMeta: arch,
  };
}

function buildTactics(arch, tier, stats, armor, roleRank) {
  const notes = [];
  if (stats.ref >= 8) notes.push("РЕА 8 — умеет уклоняться от пуль!");
  if (stats.body >= 11)
    notes.push("ТЕЛ 12 — рукопашный удар наносит 4d6 урона.");
  if (arch.roleName === "Netrunner") {
    notes.push(`Интерфейс ${roleRank} — взламывает деки, камеры и турели.`);
  }
  if (arch.purpose === "social") {
    notes.push(
      `Социальная роль (${arch.roleName} ${roleRank}): избегает открытого боя, давит связями и охраной.`,
    );
  }
  if (arch.id === "sniper") {
    notes.push("Держит дальнюю дистанцию (50+ м) и атакует из скрытности.");
  }
  if (arch.id === "blade") {
    notes.push("Сближается рывком, рубит броню в ближнем бою (SP пополам).");
  }
  if (!notes.length) {
    notes.push(
      `Боец уровня «${tier.label}» (SP ${armor.sp}): держит укрытия и поддерживает отряд.`,
    );
  }
  return notes.join(" ");
}

/** Procedurally generate a Corebook-legal Cyberpunk RED / 2077 NPC blueprint. */
export function generateCprNpc({
  archetypeId = "trooper",
  factionId = "street",
  tierId = "hardened",
  era = "2077",
  sheetType = "auto",
  customName = "",
  location = "",
  seed = null,
} = {}) {
  const rng = createRng(seed);
  const arch =
    NPC_ARCHETYPES.find((a) => a.id === archetypeId) ?? NPC_ARCHETYPES[0];
  const tier =
    NPC_THREAT_TIERS.find((t) => t.id === tierId) ?? NPC_THREAT_TIERS[1];
  const faction =
    NPC_FACTIONS.find((f) => f.id === factionId) ?? NPC_FACTIONS[0];

  const stats = {};
  for (const k of NPC_STAT_KEYS) {
    let base = tier.statSpread.dump;
    if (arch.primaryStats.includes(k)) base = tier.statSpread.primary;
    else if (arch.secondaryStats.includes(k)) base = tier.statSpread.secondary;
    const jitter = rng() < 0.28 ? -1 : rng() > 0.72 ? 1 : 0;
    const cap =
      k === "body" &&
      (arch.id === "cyberpsycho" || (arch.id === "heavy" && tier.id === "boss"))
        ? 12
        : 8;
    stats[k] = clampInt(base + jitter, 2, cap);
  }

  if (
    tier.id === "boss" ||
    tier.id === "miniboss" ||
    arch.id === "blade" ||
    arch.id === "sniper" ||
    faction.id === "maxtac"
  ) {
    stats.ref = Math.max(stats.ref, 8);
  }
  if (
    arch.id === "cyberpsycho" ||
    (arch.id === "heavy" && (tier.id === "miniboss" || tier.id === "boss"))
  ) {
    stats.body = 12;
  }
  stats.luck =
    tier.id === "mook" || tier.id === "hardened" ? 0 : randInt(2, 6, rng);

  const cwScale =
    tier.id === "mook"
      ? 0.5
      : tier.id === "hardened"
        ? 0.8
        : tier.id === "lieutenant"
          ? 1
          : 1.3;
  const cyberware =
    tier.id === "mook"
      ? (arch.cyberware || []).slice(0, 1)
      : tier.id === "hardened"
        ? (arch.cyberware || []).slice(0, 2)
        : [...(arch.cyberware || [])];
  if (
    era === "2077" &&
    !cyberware.includes("Biomonitor") &&
    tier.id !== "mook"
  ) {
    cyberware.push("Biomonitor");
  }
  const cyberwareHL = Math.round((arch.cyberwareHL || 0) * cwScale);
  stats.empMax = clampInt(stats.emp, 3, 8);
  const preDerived = computeNpcDerived(stats, cyberwareHL);
  stats.emp = arch.id === "cyberpsycho" ? 0 : preDerived.empCurrent;

  const skills = {};
  for (const skKey of arch.primarySkills) {
    const def = NPC_SKILLS_MAP[skKey];
    if (!def) continue;
    const statVal = stats[def.stat] || 5;
    const target = tier.combatBase + (rng() > 0.7 ? 1 : 0);
    skills[skKey] = clampInt(target - statVal, 2, 10);
  }
  for (const skKey of arch.secondarySkills) {
    const def = NPC_SKILLS_MAP[skKey];
    if (!def) continue;
    const statVal = stats[def.stat] || 5;
    const target = tier.secondaryBase + (rng() > 0.7 ? 1 : 0);
    skills[skKey] = clampInt(target - statVal, 2, 8);
  }

  const baseWeapons = era === "2077" ? arch.weapons2077 : arch.weaponsCore;
  const weapons = (baseWeapons || ["Heavy Pistol"]).map((w, idx) => {
    if (idx === 0 && tier.id === "mook" && faction.id === "scavs") {
      return `${w} (Poor)`;
    }
    if (idx === 0 && (tier.id === "boss" || tier.id === "miniboss")) {
      return `${w} (Excellent)`;
    }
    return w;
  });

  const armor = armorForTier(tier.id, arch.id);
  const roleRank =
    arch.roleName === "Netrunner"
      ? Math.max(4, tier.roleRank)
      : arch.purpose === "social"
        ? Math.max(3, tier.roleRank)
        : tier.roleRank;

  const first = pickOne(FIRST_NAMES, rng);
  const last = pickOne(SURNAMES, rng);
  const callsign = pickOne(CALLSIGNS, rng);
  const name =
    String(customName || "").trim() ||
    (tier.id === "mook" || tier.id === "hardened"
      ? `${arch.label.split(" / ")[0]} «${callsign}» (${faction.tag})`
      : `${first} «${callsign}» ${last}`);

  const coins = Math.round(randInt(tier.ebMin, tier.ebMax, rng) / 10) * 10;

  return hydrateNpcBlueprint({
    id: `npc-${arch.id}-${faction.id}-${tier.id}-${Math.floor(rng() * 1e6)}`,
    name,
    archetypeId: arch.id,
    factionId: faction.id,
    tierId: tier.id,
    era,
    purpose: arch.purpose,
    sheetType: sheetType === "auto" ? tier.sheetType : sheetType,
    role: arch.roleName,
    roleRank,
    location: location || faction.district || "Найт-Сити",
    stats,
    cyberwareHL,
    armor,
    skills,
    weapons,
    cyberware,
    gear: [...(arch.gear || ["Agent"])],
    drugs: tier.id === "mook" ? [] : [...(arch.drugs || [])],
    programs: [...(arch.programs || [])],
    coins,
    pocketLoot: pickOne(POCKET_LOOT, rng),
    appearance: pickOne(APPEARANCES, rng),
    voice: pickOne(VOICES, rng),
    quirk: pickOne(QUIRKS, rng),
    motivation: pickOne(MOTIVATIONS, rng),
    hook: pickOne(HOOKS, rng),
    tactics: buildTactics(arch, tier, stats, armor, roleRank),
  });
}

/** Match fuzzy RU/EN tokens (from `/нпс ...`) to archetype, faction, and tier hints. */
export function parseNpcCommandArgs(raw) {
  const tokens = normName(raw).split(/\s+/).filter(Boolean);
  let archetypeId = null;
  let factionId = null;
  let tierId = null;

  for (const tok of tokens) {
    if (!archetypeId) {
      const a = NPC_ARCHETYPES.find(
        (x) => normName(x.id).includes(tok) || normName(x.label).includes(tok),
      );
      if (a) archetypeId = a.id;
    }
    if (!factionId) {
      const f = NPC_FACTIONS.find(
        (x) =>
          normName(x.id).includes(tok) ||
          normName(x.label).includes(tok) ||
          normName(x.tag).includes(tok),
      );
      if (f) factionId = f.id;
    }
    if (!tierId) {
      const t = NPC_THREAT_TIERS.find(
        (x) => normName(x.id).includes(tok) || normName(x.label).includes(tok),
      );
      if (t) tierId = t.id;
    }
  }
  return { archetypeId, factionId, tierId };
}

/** Compose an auto-balanced tactical squad for a faction, party size, and difficulty. */
export function buildSquadPlan({
  factionId = "maelstrom",
  partySize = 4,
  difficulty = "standard",
  era = "2077",
  seed = null,
} = {}) {
  const faction =
    NPC_FACTIONS.find((f) => f.id === factionId) ?? NPC_FACTIONS[0];
  const pSize = clampInt(partySize, 1, 8);

  const factionSpecials = {
    voodoo: { grunt: "ganger", specialist: "netrunner", leader: "netrunner" },
    tyger: { grunt: "ganger", specialist: "blade", leader: "blade" },
    maelstrom: { grunt: "ganger", specialist: "heavy", leader: "heavy" },
    animals: { grunt: "heavy", specialist: "bodyguard", leader: "heavy" },
    arasaka: { grunt: "trooper", specialist: "netrunner", leader: "blade" },
    militech: { grunt: "trooper", specialist: "heavy", leader: "trooper" },
    maxtac: { grunt: "trooper", specialist: "sniper", leader: "blade" },
    ncpd: { grunt: "trooper", specialist: "bodyguard", leader: "trooper" },
    trauma: { grunt: "trooper", specialist: "ripperdoc", leader: "ripperdoc" },
    netwatch: {
      grunt: "trooper",
      specialist: "netrunner",
      leader: "netrunner",
    },
    nomads: { grunt: "nomad", specialist: "sniper", leader: "nomad" },
  };
  const roles = factionSpecials[faction.id] ?? {
    grunt: "ganger",
    specialist: "sniper",
    leader: "trooper",
  };

  const members = [];
  const baseSeed = seed ?? Math.floor(Math.random() * 1e6);

  if (difficulty === "easy") {
    const n = Math.max(2, pSize - 1);
    members.push({
      count: n,
      bp: generateCprNpc({
        archetypeId: roles.grunt,
        factionId: faction.id,
        tierId: "mook",
        era,
        seed: `${baseSeed}-g`,
      }),
    });
  } else if (difficulty === "standard") {
    members.push({
      count: Math.max(2, pSize - 1),
      bp: generateCprNpc({
        archetypeId: roles.grunt,
        factionId: faction.id,
        tierId: "mook",
        era,
        seed: `${baseSeed}-g`,
      }),
    });
    members.push({
      count: 1,
      bp: generateCprNpc({
        archetypeId: roles.leader,
        factionId: faction.id,
        tierId: "hardened",
        era,
        seed: `${baseSeed}-l`,
      }),
    });
  } else if (difficulty === "hard") {
    members.push({
      count: Math.max(2, pSize - 1),
      bp: generateCprNpc({
        archetypeId: roles.grunt,
        factionId: faction.id,
        tierId: "hardened",
        era,
        seed: `${baseSeed}-g`,
      }),
    });
    members.push({
      count: 1,
      bp: generateCprNpc({
        archetypeId: roles.specialist,
        factionId: faction.id,
        tierId: "hardened",
        era,
        seed: `${baseSeed}-s`,
      }),
    });
    members.push({
      count: 1,
      bp: generateCprNpc({
        archetypeId: roles.leader,
        factionId: faction.id,
        tierId: "lieutenant",
        era,
        seed: `${baseSeed}-l`,
      }),
    });
  } else {
    // Deadly
    members.push({
      count: Math.max(2, pSize),
      bp: generateCprNpc({
        archetypeId: roles.grunt,
        factionId: faction.id,
        tierId: "hardened",
        era,
        seed: `${baseSeed}-g`,
      }),
    });
    members.push({
      count: 1,
      bp: generateCprNpc({
        archetypeId: roles.specialist,
        factionId: faction.id,
        tierId: "lieutenant",
        era,
        seed: `${baseSeed}-s`,
      }),
    });
    members.push({
      count: 1,
      bp: generateCprNpc({
        archetypeId: roles.leader,
        factionId: faction.id,
        tierId: faction.id === "maxtac" ? "boss" : "miniboss",
        era,
        seed: `${baseSeed}-b`,
      }),
    });
  }

  const totalCount = members.reduce((s, m) => s + m.count, 0);
  const totalWeight = members.reduce(
    (s, m) => s + m.count * (m.bp.tierMeta?.weight || 1),
    0,
  );

  return {
    faction,
    partySize: pSize,
    difficulty,
    totalCount,
    totalWeight: Math.round(totalWeight * 10) / 10,
    members,
  };
}
