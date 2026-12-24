/**
 * Pure Cyberpunk RED / 2077 CEMK rules tables, DV matrices, skill synonyms,
 * weather catalog, improvised Night City NPC generator blueprints, and pure
 * check-evaluation helpers for `SystemAdapter` (directly testable in Vitest).
 */

import { normName } from "./core/util.js";

/** Official Cyberpunk RED Difficulty Value (DV) scale. */
export const CPR_DIFFICULTIES = Object.freeze([
  { value: 9, label: "Простая", short: "Прост." },
  { value: 13, label: "Повседневная", short: "Повс." },
  { value: 15, label: "Профессиональная", short: "Проф." },
  { value: 17, label: "Героическая", short: "Героич." },
  { value: 21, label: "Невероятная", short: "Невер." },
  { value: 24, label: "Легендарная", short: "Легенд." },
  { value: 29, label: "Мифическая", short: "Миф." },
]);

/** Official CPR situational & combat check modifiers (clickable in GM Screen). */
export const CPR_MOD_GROUPS = Object.freeze([
  {
    title: "Бонусы",
    items: [
      {
        value: 1,
        label: "Вспом. навык +1",
        tooltip: "Успешный вспомогательный навык (+1)",
      },
      {
        value: 1,
        label: "Доп. время +1",
        tooltip: "Потрачено 4× времени (+1)",
      },
      {
        value: 1,
        label: "Смарт-линк +1",
        tooltip: "Смарт-оружие / умное наведение 2077 (+1)",
      },
    ],
  },
  {
    title: "Условия и стресс",
    items: [
      {
        value: -1,
        label: "Слабый свет −1",
        tooltip: "Плохое освещение / впервые (−1)",
      },
      {
        value: -2,
        label: "Сложная / стресс −2",
        tooltip:
          "Сложная задача, плохие инструменты, недосып, сильный стресс (−2)",
      },
      {
        value: -4,
        label: "Тьма / дым / скрытно −4",
        tooltip:
          "Густой дым, полная тьма, истощение, опьянение, скрытное действие (−4)",
      },
    ],
  },
  {
    title: "Бой и ранения",
    items: [
      {
        value: -2,
        label: "Серьёзно ранен −2",
        tooltip: "ПЗ ниже половины: −2 ко всем действиям",
      },
      {
        value: -4,
        label: "Смертельно ранен −4",
        tooltip: "ПЗ < 1: −4 ко всем действиям + спасбросок от смерти",
      },
      {
        value: -4,
        label: "Рикошет (Power) −4",
        tooltip: "2077 Power-оружие: рикошет от поверхности (−4)",
      },
      {
        value: -8,
        label: "Прицельный выстрел −8",
        tooltip: "Прицельный выстрел в голову / ногу / предмет (−8)",
      },
    ],
  },
]);

/** Official CPR Ranged Weapon Range DV Matrix (meters). */
export const CPR_RANGE_DV_BANDS = Object.freeze([
  "0–6м",
  "7–12м",
  "13–25м",
  "26–50м",
  "51–100м",
  "101–200м",
  "201–400м",
  "401–800м",
]);

export const CPR_RANGE_DV_ROWS = Object.freeze([
  { label: "Пистолет", dvs: [13, 15, 20, 25, 30, 30, null, null] },
  { label: "ПП (SMG)", dvs: [15, 13, 15, 20, 25, 25, 30, null] },
  { label: "Дробовик (пуля)", dvs: [13, 15, 20, 25, 30, 35, null, null] },
  { label: "Штурм. винтовка", dvs: [17, 16, 15, 13, 15, 20, 25, 30] },
  { label: "Снайперка", dvs: [30, 25, 25, 20, 15, 16, 17, 20] },
  { label: "Лук / Арбалет", dvs: [15, 13, 15, 17, 20, 22, null, null] },
  { label: "Гранатомёт", dvs: [16, 15, 15, 17, 20, 22, 25, null] },
  { label: "РПГ", dvs: [17, 16, 15, 15, 20, 20, 25, 30] },
]);

/** Official Night City Weather presets mapped to `dlc_weather-effects`. */
export const CPR_NIGHT_CITY_WEATHER = Object.freeze([
  {
    key: "clear",
    label: "Ясно / Неон-смог",
    icon: "fa-solid fa-moon",
    effectName: "",
  },
  {
    key: "lightRain",
    label: "Лёгкий дождь / мокрый снег",
    icon: "fa-solid fa-cloud-rain",
    effectName: "Light Rain/Sleet",
  },
  {
    key: "heavyRain",
    label: "Ливень / град",
    icon: "fa-solid fa-cloud-showers-heavy",
    effectName: "Heavy Rain/Sleet",
  },
  {
    key: "acidRain",
    label: "Кислотный дождь",
    icon: "fa-solid fa-cloud-bolt",
    effectName: "Acid Rain",
  },
  {
    key: "bloodRain",
    label: "Токсичный Кровавый дождь",
    icon: "fa-solid fa-biohazard",
    effectName: "Toxic Blood Rain",
  },
  {
    key: "inversionSmog",
    label: "Инверсионный смог",
    icon: "fa-solid fa-smog",
    effectName: "Inversion Smog",
  },
  {
    key: "ashStorm",
    label: "Пепельная буря",
    icon: "fa-solid fa-wind",
    effectName: "Ash Storm",
  },
  {
    key: "dustStorm",
    label: "Пыльная буря (Пустоши)",
    icon: "fa-solid fa-hurricane",
    effectName: "Dust Storm",
  },
  {
    key: "heatWave",
    label: "Аномальная жара",
    icon: "fa-solid fa-temperature-high",
    effectName: "Heat Wave",
  },
  {
    key: "hotWeather",
    label: "Жаркая погода",
    icon: "fa-solid fa-sun",
    effectName: "Hot Weather",
  },
  {
    key: "coldSnap",
    label: "Резкое похолодание",
    icon: "fa-solid fa-snowflake",
    effectName: "Cold Snap",
  },
]);

/** Canonical CPR stat metadata (stat key -> Russian / English label & abbr). */
export const CPR_STATS_META = Object.freeze([
  { key: "int", abbr: "ИНТ", en: "INT", ru: "Интеллект" },
  { key: "ref", abbr: "РЕА", en: "REF", ru: "Реакция" },
  { key: "dex", abbr: "ЛОВ", en: "DEX", ru: "Ловкость" },
  { key: "tech", abbr: "ТЕХ", en: "TECH", ru: "Техника" },
  { key: "cool", abbr: "ХЛД", en: "COOL", ru: "Хладнокровие" },
  { key: "will", abbr: "ВОЛ", en: "WILL", ru: "Воля" },
  { key: "luck", abbr: "УДЧ", en: "LUCK", ru: "Удача" },
  { key: "move", abbr: "СКР", en: "MOVE", ru: "Скорость" },
  { key: "body", abbr: "ТЕЛ", en: "BODY", ru: "Телосложение" },
  { key: "emp", abbr: "ЭМП", en: "EMP", ru: "Эмпатия" },
]);

/**
 * Special Cyberpunk RED / 2077 check keys beyond skills and raw stats.
 */
export const CPR_SPECIAL_CHECKS = Object.freeze([
  {
    key: "special:facedown",
    label: "Столкновение взглядов (Facedown)",
    group: "Особые",
  },
  {
    key: "special:deathsave",
    label: "Спасбросок от смерти (< BODY)",
    group: "Особые",
  },
  { key: "special:luck", label: "Проверка Удачи (< LUCK)", group: "Особые" },
  {
    key: "special:interface",
    label: "Интерфейс нетраннера (Interface)",
    group: "Особые",
  },
  {
    key: "special:comedown",
    label: "Откат Иммуноблокатора 2077 (СЛ 21)",
    group: "Особые",
  },
]);

/**
 * Core skill default STAT mapping & Russian aliases for fuzzy resolution in
 * `[[/check ...]]` enrichers and `/проверка` slash commands.
 */
export const CPR_SKILL_META = Object.freeze({
  accounting: {
    stat: "int",
    ru: "Бухгалтерия",
    en: "Accounting",
    aliases: ["бухгалтерия", "учет", "accounting"],
  },
  acting: {
    stat: "cool",
    ru: "Актёрское мастерство",
    en: "Acting",
    aliases: ["актерство", "актерское", "игра", "acting"],
  },
  airVehicleTech: {
    stat: "tech",
    ru: "Техника ави",
    en: "Air Vehicle Tech",
    aliases: ["техника ави", "ремонт ави", "air vehicle tech"],
  },
  animalHandling: {
    stat: "int",
    ru: "Обращение с животными",
    en: "Animal Handling",
    aliases: ["животные", "дрессировка", "animal handling"],
  },
  archery: {
    stat: "ref",
    ru: "Стрельба из лука",
    en: "Archery",
    aliases: ["лук", "арбалет", "стрельба из лука", "archery"],
  },
  athletics: {
    stat: "dex",
    ru: "Атлетика",
    en: "Athletics",
    aliases: ["атлетика", "паркур", "прыжки", "athletics"],
  },
  autofire: {
    stat: "ref",
    ru: "Автоогонь",
    en: "Autofire",
    aliases: ["автоогонь", "очередь", "autofire"],
  },
  basicTech: {
    stat: "tech",
    ru: "Базовая техника",
    en: "Basic Tech",
    aliases: ["базовая техника", "техника", "ремонт", "basic tech"],
  },
  brawling: {
    stat: "dex",
    ru: "Рукопашный бой",
    en: "Brawling",
    aliases: ["рукопашный", "драка", "brawling"],
  },
  bribery: {
    stat: "cool",
    ru: "Подкуп",
    en: "Bribery",
    aliases: ["подкуп", "взятка", "bribery"],
  },
  bureaucracy: {
    stat: "int",
    ru: "Бюрократия",
    en: "Bureaucracy",
    aliases: ["бюрократия", "bureaucracy"],
  },
  business: {
    stat: "int",
    ru: "Бизнес",
    en: "Business",
    aliases: ["бизнес", "корпорации", "business"],
  },
  composition: {
    stat: "int",
    ru: "Сочинительство",
    en: "Composition",
    aliases: ["сочинительство", "текст", "composition"],
  },
  concealOrRevealObject: {
    stat: "int",
    ru: "Скрыть/найти предмет",
    en: "Conceal/Reveal Object",
    aliases: ["скрыть предмет", "найти предмет", "обыск", "conceal", "reveal"],
  },
  concentration: {
    stat: "will",
    ru: "Концентрация",
    en: "Concentration",
    aliases: ["концентрация", "сосредоточенность", "concentration"],
  },
  contortionist: {
    stat: "dex",
    ru: "Акробатика / Гибкость",
    en: "Contortionist",
    aliases: ["гибкость", "выкрутиться", "contortionist"],
  },
  conversation: {
    stat: "emp",
    ru: "Беседа",
    en: "Conversation",
    aliases: ["беседа", "разговор", "выпытать", "conversation"],
  },
  criminology: {
    stat: "int",
    ru: "Криминология",
    en: "Criminology",
    aliases: ["криминология", "улики", "расследование", "criminology"],
  },
  cryptography: {
    stat: "int",
    ru: "Криптография",
    en: "Cryptography",
    aliases: [
      "криптография",
      "шифр",
      "расшифровка",
      "дешифровка",
      "cryptography",
    ],
  },
  cybertech: {
    stat: "tech",
    ru: "Кибертехника",
    en: "Cybertech",
    aliases: ["кибертехника", "кибертех", "импланты", "хром", "cybertech"],
  },
  dance: { stat: "dex", ru: "Танцы", en: "Dance", aliases: ["танцы", "dance"] },
  deduction: {
    stat: "int",
    ru: "Дедукция",
    en: "Deduction",
    aliases: ["дедукция", "логика", "анализ", "deduction"],
  },
  demolitions: {
    stat: "tech",
    ru: "Взрывотехника",
    en: "Demolitions",
    aliases: ["взрывотехника", "взрывчатка", "мины", "demolitions"],
  },
  driveLandVehicle: {
    stat: "ref",
    ru: "Вождение (назем.)",
    en: "Drive Land Vehicle",
    aliases: [
      "вождение",
      "авто",
      "машина",
      "байк",
      "drive",
      "drive land vehicle",
    ],
  },
  education: {
    stat: "int",
    ru: "Образование",
    en: "Education",
    aliases: ["образование", "знания", "education"],
  },
  electronicsAndSecurityTech: {
    stat: "tech",
    ru: "Электроника и охрана",
    en: "Electronics/Security Tech",
    aliases: [
      "электроника",
      "охрана",
      "безопасность",
      "взлом электроники",
      "камеры",
      "electronics",
      "security tech",
    ],
  },
  endurance: {
    stat: "will",
    ru: "Выносливость",
    en: "Endurance",
    aliases: ["выносливость", "стойкость", "endurance"],
  },
  evasion: {
    stat: "dex",
    ru: "Уклонение",
    en: "Evasion",
    aliases: ["уклонение", "уворот", "evasion", "dodge"],
  },
  firstAid: {
    stat: "tech",
    ru: "Первая помощь",
    en: "First Aid",
    aliases: ["первая помощь", "перевязка", "first aid"],
  },
  forgery: {
    stat: "tech",
    ru: "Подделка",
    en: "Forgery",
    aliases: ["подделка", "фальшивка", "документы", "forgery"],
  },
  gamble: {
    stat: "int",
    ru: "Азартные игры",
    en: "Gamble",
    aliases: ["азартные игры", "карты", "gamble"],
  },
  handgun: {
    stat: "ref",
    ru: "Пистолеты",
    en: "Handgun",
    aliases: ["пистолеты", "пистолет", "handgun"],
  },
  heavyWeapons: {
    stat: "ref",
    ru: "Тяжёлое оружие",
    en: "Heavy Weapons",
    aliases: ["тяжелое оружие", "гранатомет", "рпг", "heavy weapons"],
  },
  humanPerception: {
    stat: "emp",
    ru: "Понимание людей",
    en: "Human Perception",
    aliases: [
      "понимание людей",
      "проницательность",
      "ложь",
      "human perception",
      "insight",
    ],
  },
  interrogation: {
    stat: "cool",
    ru: "Допрос",
    en: "Interrogation",
    aliases: ["допрос", "запугивание", "interrogation"],
  },
  landVehicleTech: {
    stat: "tech",
    ru: "Техника назем. трансп.",
    en: "Land Vehicle Tech",
    aliases: ["техника авто", "механик", "land vehicle tech"],
  },
  librarySearch: {
    stat: "int",
    ru: "Поиск информации",
    en: "Library Search",
    aliases: [
      "поиск информации",
      "архив",
      "поиск в сети",
      "датапул",
      "library search",
    ],
  },
  lipReading: {
    stat: "int",
    ru: "Чтение по губам",
    en: "Lip Reading",
    aliases: ["чтение по губам", "губы", "lip reading"],
  },
  localExpert: {
    stat: "int",
    ru: "Знание местности",
    en: "Local Expert",
    aliases: ["знание местности", "район", "local expert"],
  },
  martialArts: {
    stat: "dex",
    ru: "Боевые искусства",
    en: "Martial Arts",
    aliases: ["боевые искусства", "martial arts"],
  },
  meleeWeapon: {
    stat: "dex",
    ru: "Холодное оружие",
    en: "Melee Weapon",
    aliases: [
      "холодное оружие",
      "ближний бой",
      "катана",
      "клинок",
      "melee weapon",
      "melee",
    ],
  },
  paintOrDrawOrSculpt: {
    stat: "tech",
    ru: "Рисование / Скульптура",
    en: "Paint/Draw/Sculpt",
    aliases: ["рисование", "живопись", "paint"],
  },
  paramedic: {
    stat: "tech",
    ru: "Парамедицина",
    en: "Paramedic",
    aliases: ["парамедицина", "медицина", "лечение", "травма", "paramedic"],
  },
  perception: {
    stat: "int",
    ru: "Внимание",
    en: "Perception",
    aliases: [
      "внимание",
      "внимательность",
      "наблюдательность",
      "заметить",
      "perception",
    ],
  },
  personalGrooming: {
    stat: "cool",
    ru: "Внешний вид",
    en: "Personal Grooming",
    aliases: ["внешний вид", "уход", "personal grooming"],
  },
  persuasion: {
    stat: "cool",
    ru: "Убеждение",
    en: "Persuasion",
    aliases: ["убеждение", "уговор", "дипломатия", "persuasion"],
  },
  photographyAndFilm: {
    stat: "tech",
    ru: "Фото и видео",
    en: "Photography/Film",
    aliases: ["фото", "видео", "съемка", "photography"],
  },
  pickLock: {
    stat: "tech",
    ru: "Взлом замков",
    en: "Pick Lock",
    aliases: ["взлом замков", "замки", "отмычка", "pick lock", "lockpick"],
  },
  pickPocket: {
    stat: "tech",
    ru: "Карманная кража",
    en: "Pick Pocket",
    aliases: ["карманная кража", "кража", "pick pocket"],
  },
  pilotAirVehicle: {
    stat: "ref",
    ru: "Пилотирование ави",
    en: "Pilot Air Vehicle",
    aliases: [
      "пилотирование",
      "ави",
      "вертолет",
      "pilot air",
      "pilot air vehicle",
    ],
  },
  pilotSeaVehicle: {
    stat: "ref",
    ru: "Управление водн. трансп.",
    en: "Pilot Sea Vehicle",
    aliases: ["катер", "лодка", "pilot sea", "pilot sea vehicle"],
  },
  resistTortureOrDrugs: {
    stat: "will",
    ru: "Сопротивление пыткам/наркотикам",
    en: "Resist Torture/Drugs",
    aliases: [
      "сопротивление",
      "пытки",
      "наркотики",
      "яды",
      "откат",
      "resist torture",
      "resist drugs",
    ],
  },
  riding: {
    stat: "ref",
    ru: "Верховая езда",
    en: "Riding",
    aliases: ["верховая езда", "riding"],
  },
  science: {
    stat: "int",
    ru: "Наука",
    en: "Science",
    aliases: ["наука", "химия", "физика", "science"],
  },
  seaVehicleTech: {
    stat: "tech",
    ru: "Техника водн. трансп.",
    en: "Sea Vehicle Tech",
    aliases: ["техника катеров", "sea vehicle tech"],
  },
  shoulderArms: {
    stat: "ref",
    ru: "Длинноствольное оружие",
    en: "Shoulder Arms",
    aliases: [
      "длинноствольное",
      "винтовка",
      "дробовик",
      "автомат",
      "shoulder arms",
    ],
  },
  stealth: {
    stat: "dex",
    ru: "Скрытность",
    en: "Stealth",
    aliases: ["скрытность", "стелс", "тихо", "прятаться", "stealth"],
  },
  streetWise: {
    stat: "cool",
    ru: "Знание улиц",
    en: "Streetwise",
    aliases: ["знание улиц", "улицы", "связи", "streetwise"],
  },
  tactics: {
    stat: "int",
    ru: "Тактика",
    en: "Tactics",
    aliases: ["тактика", "бой", "tactics"],
  },
  tracking: {
    stat: "int",
    ru: "Выслеживание",
    en: "Tracking",
    aliases: ["выслеживание", "след", "tracking"],
  },
  trading: {
    stat: "cool",
    ru: "Торговля",
    en: "Trading",
    aliases: ["торговля", "торг", "сделка", "trading"],
  },
  wardrobeAndStyle: {
    stat: "cool",
    ru: "Стиль и одежда",
    en: "Wardrobe & Style",
    aliases: ["стиль", "одежда", "мода", "wardrobe"],
  },
  weaponstech: {
    stat: "tech",
    ru: "Оружейное дело",
    en: "Weaponstech",
    aliases: ["оружейное дело", "оружейник", "ремонт оружия", "weaponstech"],
  },
  wildernessSurvival: {
    stat: "int",
    ru: "Выживание в пустошах",
    en: "Wilderness Survival",
    aliases: ["выживание", "пустоши", "wilderness survival"],
  },
});

/**
 * Pure check-key resolver from arbitrary Russian or English user input
 * (e.g. "внимание" -> "skill:perception", "реакция" -> "stat:ref",
 * "facedown" -> "special:facedown").
 */
export function resolveCprCheckKey(raw) {
  const q = normName(raw);
  if (!q) return null;
  if (
    q.startsWith("skill:") ||
    q.startsWith("stat:") ||
    q.startsWith("special:")
  ) {
    return raw.trim();
  }

  // Special checks
  if (/^(facedown|столкновение|взгляд|репутация)/i.test(q)) {
    return "special:facedown";
  }
  if (/^(death\s*save|спас|смерт)/i.test(q)) {
    return "special:deathsave";
  }
  if (/^(luck\s*roll|проверка\s*удач)/i.test(q)) {
    return "special:luck";
  }
  if (/^(interface|интерфейс|нетранн)/i.test(q)) {
    return "special:interface";
  }
  if (/^(comedown|откат|иммуно)/i.test(q)) {
    return "special:comedown";
  }

  // Exact stat match
  for (const st of CPR_STATS_META) {
    if (
      q === st.key ||
      q === normName(st.abbr) ||
      q === normName(st.en) ||
      q === normName(st.ru)
    ) {
      return `stat:${st.key}`;
    }
  }

  // Exact or substring skill alias match
  let prefixHit = null;
  let subHit = null;
  for (const [slug, meta] of Object.entries(CPR_SKILL_META)) {
    const candidates = [slug, meta.ru, meta.en, ...(meta.aliases ?? [])].map(
      normName,
    );
    if (candidates.includes(q)) return `skill:${slug}`;
    if (!prefixHit && candidates.some((c) => c.startsWith(q))) {
      prefixHit = `skill:${slug}`;
    }
    if (!subHit && candidates.some((c) => c.includes(q))) {
      subHit = `skill:${slug}`;
    }
  }
  return prefixHit ?? subHit ?? null;
}

/**
 * Pure CPR rule evaluator:
 * - Standard checks (Skill / Stat / Facedown / Interface / Comedown):
 *   strictly BEAT DV (`total > dc`).
 * - Death Save: `total < body` AND initial d10 !== 10.
 * - Luck Roll: `total < luckTarget` AND initial d10 !== 10.
 */
export function evaluateCprCheckSuccess(
  checkKey,
  total,
  dc,
  { body = 0, luckTarget = 0, initialRoll = 0 } = {},
) {
  if (!Number.isFinite(total)) return null;
  if (checkKey === "special:deathsave") {
    if (initialRoll === 10) return false;
    return total < (Number(body) || 0);
  }
  if (checkKey === "special:luck") {
    if (initialRoll === 10) return false;
    return total < (Number(luckTarget) || 0);
  }
  if (
    dc === null ||
    dc === undefined ||
    dc === "" ||
    !Number.isFinite(Number(dc))
  ) {
    return null;
  }
  return total > Number(dc);
}

/**
 * Pure server-side check verification helper (unit-testable without Foundry):
 * Recomputes the final check total from a genuine Foundry `Roll` (`1d10red` or `1d10`)
 * plus the server-trusted actor base + expected GM modifier + bounded luck spend.
 */
export function verifyCprRollTotal(
  rollObj,
  {
    serverBase,
    expectedMod = 0,
    luckSpent = 0,
    maxLuckAllowed = 0,
    checkKey = "",
    dc = null,
    body = 0,
    luckTarget = 0,
  } = {},
) {
  if (!rollObj || !Array.isArray(rollObj.dice) || rollObj.dice.length < 1) {
    return null;
  }
  const d10Term = rollObj.dice[0];
  if (Number(d10Term?.faces) !== 10 || Number(d10Term?.number) !== 1) {
    return null;
  }
  const diceTotal = Number(rollObj.total);
  if (!Number.isFinite(diceTotal)) return null;

  const firstRes = d10Term.results?.find((r) => r.active && !r.cprBonus);
  const initialRoll = Number(
    firstRes?.result ?? d10Term.results?.[0]?.result ?? 0,
  );
  if (!Number.isFinite(initialRoll) || initialRoll < 1 || initialRoll > 10) {
    return null;
  }

  const safeLuck = Math.max(
    0,
    Math.min(
      Math.floor(Number(luckSpent) || 0),
      Math.max(0, Math.floor(Number(maxLuckAllowed) || 0)),
    ),
  );
  const total =
    diceTotal +
    (Number(serverBase) || 0) +
    (Number(expectedMod) || 0) +
    safeLuck;
  const success = evaluateCprCheckSuccess(checkKey, total, dc, {
    body,
    luckTarget,
    initialRoll,
  });
  return {
    total,
    diceTotal,
    initialRoll,
    luckSpent: safeLuck,
    success,
  };
}

/* -------------------------------------------------------------------------- */
/*  Improvised Night City NPC Blueprints («⚡ Прохожий на коленке»)           */
/* -------------------------------------------------------------------------- */

export const QUICK_NPC_ROLES = Object.freeze([
  {
    key: "ganger",
    label: "Гангер",
    icon: "fa-solid fa-skull",
    faction: "Банды Найт-Сити",
    hp: 30,
    sp: 7,
    weapon: "Тяжёлый пистолет (3d6)",
    baseSkill: 11,
    stats: {
      ref: 6,
      dex: 6,
      body: 6,
      will: 5,
      cool: 5,
      int: 4,
      tech: 4,
      emp: 4,
      move: 5,
    },
  },
  {
    key: "corpo",
    label: "Корпорат",
    icon: "fa-solid fa-briefcase",
    faction: "Корпорация",
    hp: 25,
    sp: 11,
    weapon: "Средний пистолет (2d6)",
    baseSkill: 12,
    stats: {
      ref: 5,
      dex: 5,
      body: 4,
      will: 6,
      cool: 7,
      int: 7,
      tech: 5,
      emp: 5,
      move: 5,
    },
  },
  {
    key: "ncpd",
    label: "Коп NCPD",
    icon: "fa-solid fa-shield-halved",
    faction: "NCPD",
    hp: 35,
    sp: 11,
    weapon: "Тяжёлый пистолет / Дробовик (3d6/5d6)",
    baseSkill: 13,
    stats: {
      ref: 6,
      dex: 6,
      body: 6,
      will: 6,
      cool: 5,
      int: 5,
      tech: 5,
      emp: 5,
      move: 5,
    },
  },
  {
    key: "fixer",
    label: "Фиксер",
    icon: "fa-solid fa-handshake",
    faction: "Подполье / Ночной рынок",
    hp: 30,
    sp: 11,
    weapon: "Скрытый пистолет (3d6)",
    baseSkill: 13,
    stats: {
      ref: 5,
      dex: 5,
      body: 5,
      will: 6,
      cool: 8,
      int: 7,
      tech: 5,
      emp: 7,
      move: 5,
    },
  },
  {
    key: "ripperdoc",
    label: "Рипердок",
    icon: "fa-solid fa-syringe",
    faction: "Клиника / Медтех",
    hp: 30,
    sp: 7,
    weapon: "Скальпель / Лёгкий пистолет (2d6)",
    baseSkill: 14,
    stats: {
      ref: 5,
      dex: 6,
      body: 5,
      will: 6,
      cool: 5,
      int: 7,
      tech: 8,
      emp: 6,
      move: 5,
    },
  },
  {
    key: "netrunner",
    label: "Нетраннер",
    icon: "fa-solid fa-microchip",
    faction: "Сеть / Фрилансер",
    hp: 25,
    sp: 7,
    weapon: "Кибердека + Лёгкий пистолет (2d6)",
    baseSkill: 12,
    stats: {
      ref: 5,
      dex: 6,
      body: 4,
      will: 6,
      cool: 5,
      int: 8,
      tech: 7,
      emp: 5,
      move: 5,
    },
  },
  {
    key: "nomad",
    label: "Кочевник",
    icon: "fa-solid fa-motorcycle",
    faction: "Пустоши / Клан",
    hp: 35,
    sp: 11,
    weapon: "Дробовик / Штурм. винтовка (5d6)",
    baseSkill: 12,
    stats: {
      ref: 7,
      dex: 6,
      body: 7,
      will: 6,
      cool: 5,
      int: 5,
      tech: 6,
      emp: 5,
      move: 6,
    },
  },
  {
    key: "citizen",
    label: "Житель НС",
    icon: "fa-solid fa-person",
    faction: "Улицы Найт-Сити",
    hp: 20,
    sp: 4,
    weapon: "Нож / Электрошокер (1d6)",
    baseSkill: 9,
    stats: {
      ref: 4,
      dex: 5,
      body: 4,
      will: 4,
      cool: 5,
      int: 5,
      tech: 5,
      emp: 5,
      move: 5,
    },
  },
]);

const FIRST_NAMES = [
  "Виктор",
  "Матео",
  "Кай",
  "Райдер",
  "Декс",
  "Кира",
  "Нова",
  "Рэйвен",
  "Томаш",
  "Хиро",
  "Эвелин",
  "Маркус",
  "Зеро",
  "Лола",
  "Такеши",
  "Сара",
  "Брик",
  "Векс",
  "Клара",
  "Джейд",
  "Сантьяго",
  "Мико",
  "Айрис",
  "Гектор",
];

const HANDLES = [
  "«Хром»",
  "«Глитч»",
  "«Резак»",
  "«Спарк»",
  "«Тень»",
  "«Неон»",
  "«Клык»",
  "«Вольт»",
  "«Шум»",
  "«Синт»",
  "«Пуля»",
  "«Сканер»",
  "«Дрифт»",
  "«Кислота»",
  "«Призрак»",
  "«Сталь»",
  "«Кэш»",
  "«Блэкаут»",
];

const APPEARANCES = [
  "дешёвая оптика Kiroshi с битым пикселем и куртка со светящимся воротником",
  "хромированная левая рука без синтекожи и свежие шрамы от рипердока",
  "идеальный корпо-костюм, но на шее заметны следы старого нейропорта",
  "татуировка банды поверх потрёпанного кевларового жилета и тёмные линзы",
  "неоновые пряди волос, массивная гарнитура Агента и пятна моторного масла",
  "дыхательная маска от смога, кожаный плащ и пара скрытых кобур",
  "потёртая куртка с логотипом старой рок-группы и нервный тик у правого глаза",
  "безупречная синтекожа с золотыми швами и дорогой голо-браслет на запястье",
];

const VOICES = [
  "хриплый шёпот курильщика, глотает окончания",
  "быстрая уличная скороговорка со сленгом («чумба», «эдди», «нова»)",
  "холодный металлический тон через голосовой модулятор",
  "ленивый тягучий бас, говорит не торопясь",
  "нервная сбивчивая речь, постоянно оглядывается",
  "вежливая корпо-интонация с едва заметным презрением",
  "громкий смешливый голос, перебивает собеседников",
  "короткие рубленые фразы, как в рапорте",
];

const TRAITS = [
  "постоянно прокручивает в пальцах щепку данных",
  "жуёт синтетическую жвачку со вкусом мятного киббла",
  "не доверяет никому с хромом дороже своей квартиры",
  "всегда проверяет выходы и камеры при входе в комнату",
  "торгуется даже за стакан воды, но держит слово",
  "мечтает накопить на билет с Земли на Луну",
  "обожает слухи N54 и знает половину фиксеров района",
  "при малейшей угрозе сразу тянется к Агенту",
];

const MOTIVATIONS = [
  "срочно нужны 500 eb на оплату аренды и дозу иммуноблокатора",
  "ищет пропавшего родственника, которого забрали корпо-безопасники",
  "хочет сбыть «горячую» щепку данных, пока за ней не пришли",
  "отрабатывает старый долг перед местным фиксером",
  "собирает компромат на своего начальника / главаря банды",
  "пытается незаметно свалить из района до завтрашнего утра",
  "хочет заработать репутацию и попасть в настоящую команду бегущих",
  "прикрывает подпольную сделку, которая пошла не по плану",
];

const SECRETS = [
  "на самом деле стучит в службу безопасности Arasaka / Militech за мелкий прайс",
  "в кармане лежит зашифрованный шард с координатами корпо-конвоя",
  "под кожей вшит маячок, по которому его уже выслеживает группа зачистки",
  "на грани киберпсихоза — последний укол иммуноблокатора скоро перестанет действовать",
  "выдаёт себя за другого человека после смены лица у подпольного рипердока",
  "должен крупную сумму Мальстрёму и готов подставить кого угодно ради отсрочки",
  "был свидетелем громкого убийства в переулке прошлой ночью",
  "работает двойным агентом на конкурирующего фиксера",
];

function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/** Resolve Russian/English role text to one of the 8 Quick NPC role keys. */
export function resolveQuickNpcRole(raw) {
  const q = normName(raw);
  if (!q) return null;
  if (/ганг|банд|головор|мальстр|тигр|gang|boost/.test(q)) return "ganger";
  if (/корп|офис|менедж|арасак|милитех|corp|exec/.test(q)) return "corpo";
  if (/коп|полиц|охран|ncpd|maxtac|law|guard|страж/.test(q)) return "ncpd";
  if (/фикс|торгов|барыг|дельц|купец|fixer|merchant|dealer/.test(q))
    return "fixer";
  if (/рипер|врач|медик|док|хирург|ripper|med|doc/.test(q)) return "ripperdoc";
  if (/нетран|хакер|сет|netrun|hacker|deck/.test(q)) return "netrunner";
  if (/кочев|байк|водил|пустош|nomad|driver/.test(q)) return "nomad";
  if (/жител|горожан|прохож|бармен|граждан|citizen|civilian/.test(q))
    return "citizen";
  return null;
}

/** Generate a complete pure blueprint for a Night City improvised NPC. */
export function buildImprovNpcBlueprint(
  roleKey = "citizen",
  { location = "" } = {},
) {
  const role =
    QUICK_NPC_ROLES.find((r) => r.key === roleKey) ?? QUICK_NPC_ROLES[7];
  const coins =
    role.key === "corpo" || role.key === "fixer"
      ? (Math.floor(Math.random() * 8) + 3) * 50
      : role.key === "citizen"
        ? (Math.floor(Math.random() * 6) + 1) * 20
        : (Math.floor(Math.random() * 6) + 2) * 25;

  return {
    roleKey: role.key,
    roleLabel: role.label,
    name: `${pick(FIRST_NAMES)} ${pick(HANDLES)}`,
    faction: role.faction,
    location: location || "Найт-Сити",
    hpEst: role.hp,
    spEst: role.sp,
    weaponLabel: role.weapon,
    baseSkill: role.baseSkill,
    stats: { ...role.stats },
    coins,
    appearance: pick(APPEARANCES),
    voice: pick(VOICES),
    trait: pick(TRAITS),
    motivation: pick(MOTIVATIONS),
    secret: pick(SECRETS),
  };
}
