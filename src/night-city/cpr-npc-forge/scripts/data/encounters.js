/**
 * 10 Ready-Made Cyberpunk RED / 2077 Encounter Scenarios + Party-Size & Difficulty Balancer.
 */

import { COREBOOK_AND_CORP_PREGENS } from "./pregens-corebook.js";
import { STREET_AND_STORY_PREGENS } from "./pregens-street.js";

export const ALL_PREGENS = Object.freeze([
  ...COREBOOK_AND_CORP_PREGENS,
  ...STREET_AND_STORY_PREGENS,
]);

export const PREGEN_MAP = Object.freeze(Object.fromEntries(ALL_PREGENS.map((p) => [p.id, p])));

export const ENCOUNTER_PRESETS = Object.freeze([
  {
    id: "enc-maelstrom-ambush",
    nameRu: "Засада Мальстрёма в Уотсоне",
    nameEn: "Maelstrom Alley Ambush",
    faction: "maelstrom",
    districtRu: "Уотсон / Нортсайд",
    summaryRu: "Кибер-фанатики перекрыли переулок у старого склада. Один лидер и стая хромированных бустеров.",
    baseUnits: [
      { pregenId: "gang-maelstrom", count: 2 },
      { pregenId: "core-boosterganger", count: 2 },
    ],
    heavyUnit: "core-pyro",
    eliteUnit: "core-cyberpsycho",
  },
  {
    id: "enc-ncpd-raid",
    nameRu: "Рейд NCPD и тактической группы",
    nameEn: "NCPD Patrol & Tactical Response",
    faction: "ncpd",
    districtRu: "Центр города / Хейвуд",
    summaryRu: "Сигнализация сработала — патрульные держат периметр, пока тактический офицер заходит с фланга.",
    baseUnits: [
      { pregenId: "ncpd-tac", count: 1 },
      { pregenId: "ncpd-patrol", count: 3 },
    ],
    heavyUnit: "ncpd-tac",
    eliteUnit: "maxtac-operator",
  },
  {
    id: "enc-arasaka-cleanup",
    nameRu: "Зачистка Арасаки",
    nameEn: "Arasaka Black-Ops Cleanup",
    faction: "arasaka",
    districtRu: "Корпо-Плаза",
    summaryRu: "Служба безопасности корпорации пришла забрать украденную щепку и не оставлять свидетелей.",
    baseUnits: [
      { pregenId: "arasaka-guard", count: 3 },
      { pregenId: "core-netrunner", count: 1 },
    ],
    heavyUnit: "arasaka-ninja",
    eliteUnit: "arasaka-ninja",
  },
  {
    id: "enc-dogtown-barghest",
    nameRu: "Стычка за дроп в Дог-Тауне (БАРГЕСТ)",
    nameEn: "Dogtown BARGHEST Drop-Zone Clash",
    faction: "barghest",
    districtRu: "Дог-Таун",
    summaryRu: "Контейнер Милитеха упал посреди руин. Штурмовики БАРГЕСТ уже оцепили периметр.",
    baseUnits: [
      { pregenId: "barghest-trooper", count: 3 },
      { pregenId: "core-security-officer", count: 1 },
    ],
    heavyUnit: "militech-commando",
    eliteUnit: "core-outrider",
  },
  {
    id: "enc-tyger-showdown",
    nameRu: "Разборка с Когтями Тигра в Джапантауне",
    nameEn: "Tyger Claws Japantown Showdown",
    faction: "tyger",
    districtRu: "Уэстбрук / Джапантаун",
    summaryRu: "Быстрые клинки, ПП и уклонение от пуль под неоновым дождём.",
    baseUnits: [
      { pregenId: "gang-tyger-claws", count: 3 },
      { pregenId: "core-road-ganger", count: 1 },
    ],
    heavyUnit: "arasaka-ninja",
    eliteUnit: "core-outrider",
  },
  {
    id: "enc-voodoo-net",
    nameRu: "Сетевая ловушка Вудуистов (Пасифика)",
    nameEn: "Voodoo Boys Pacifica Net-Trap",
    faction: "voodoo",
    districtRu: "Пасифика",
    summaryRu: "Смертельный нетраннер прикрыт местными стрелками и турелями.",
    baseUnits: [
      { pregenId: "gang-voodoo-netrunner", count: 1 },
      { pregenId: "gang-scav-butcher", count: 3 },
    ],
    heavyUnit: "gang-animals-alpha",
    eliteUnit: "netwatch-agent",
  },
  {
    id: "enc-fixer-meet",
    nameRu: "Напряжённая встреча с Фиксером",
    nameEn: "Tense Fixer Negotiation",
    faction: "street",
    districtRu: "Посмертие / Кабуки",
    summaryRu: "Социальная сцена, которая может в любой момент перерасти в перестрелку.",
    baseUnits: [
      { pregenId: "story-fixer", count: 1 },
      { pregenId: "core-bodyguard", count: 2 },
      { pregenId: "core-netrunner", count: 1 },
    ],
    heavyUnit: "core-security-officer",
    eliteUnit: "core-outrider",
  },
  {
    id: "enc-trauma-extraction",
    nameRu: "Эвакуация Trauma Team под огнём",
    nameEn: "Trauma Team Hot Extraction",
    faction: "trauma",
    districtRu: "Любой район Найт-Сити",
    summaryRu: "У цели сработал платиновый биомонитор — АВИ Trauma Team уже снижается!",
    baseUnits: [
      { pregenId: "story-corp-exec", count: 1 },
      { pregenId: "trauma-medic", count: 2 },
      { pregenId: "core-security-op", count: 2 },
    ],
    heavyUnit: "trauma-medic",
    eliteUnit: "militech-commando",
  },
  {
    id: "enc-scav-den",
    nameRu: "Логово Мусорщиков (Спасение заложника)",
    nameEn: "Scavenger Chop-Shop Raid",
    faction: "scavs",
    districtRu: "Пасифика / Уотсон",
    summaryRu: "Ванная со льдом, подпольный рипер и толпа мусорщиков, охраняющих добычу.",
    baseUnits: [
      { pregenId: "gang-scav-butcher", count: 4 },
      { pregenId: "story-ripperdoc", count: 1 },
    ],
    heavyUnit: "gang-animals-alpha",
    eliteUnit: "core-cyberpsycho",
  },
  {
    id: "enc-cyberpsycho-boss",
    nameRu: "Охота на Киберпсиха (Босс-сцена)",
    nameEn: "Cyberpsycho Sighting (Boss Fight)",
    faction: "maxtac",
    districtRu: "Доки Нортсайда / Санто-Доминго",
    summaryRu: "Один сорвавшийся монстр в хромовом остове — и отсчёт до прилёта MaxTac.",
    baseUnits: [
      { pregenId: "core-cyberpsycho", count: 1 },
    ],
    heavyUnit: "core-boosterganger",
    eliteUnit: "maxtac-operator",
  },
]);

/**
 * Dynamically scale an encounter preset to match Party Size (2–6) and Difficulty
 * ("easy" | "standard" | "hard" | "deadly") following Cyberpunk RED combat pacing.
 */
export function buildScaledEncounter(presetId, { partySize = 4, difficulty = "standard" } = {}) {
  const preset = ENCOUNTER_PRESETS.find((e) => e.id === presetId) || ENCOUNTER_PRESETS[0];
  const players = Math.max(1, Math.min(8, Math.round(Number(partySize) || 4)));

  const units = preset.baseUnits.map((u) => ({ ...u }));

  // Adjust minion counts relative to 4-player baseline
  const delta = players - 4;
  const minionIdx = units.length - 1;
  if (minionIdx >= 0 && units[minionIdx].count >= 2) {
    units[minionIdx].count = Math.max(1, units[minionIdx].count + delta);
  } else if (delta > 0 && preset.heavyUnit) {
    units.push({ pregenId: preset.heavyUnit, count: Math.min(2, delta) });
  }

  if (difficulty === "easy") {
    for (const u of units) {
      if (u.count > 1) u.count = Math.max(1, u.count - 1);
    }
  } else if (difficulty === "hard" && preset.heavyUnit) {
    const existing = units.find((u) => u.pregenId === preset.heavyUnit);
    if (existing) existing.count += 1;
    else units.push({ pregenId: preset.heavyUnit, count: 1 });
  } else if (difficulty === "deadly") {
    if (preset.heavyUnit) {
      const existing = units.find((u) => u.pregenId === preset.heavyUnit);
      if (existing) existing.count += 1;
      else units.push({ pregenId: preset.heavyUnit, count: 1 });
    }
    if (preset.eliteUnit && !units.some((u) => u.pregenId === preset.eliteUnit)) {
      units.push({ pregenId: preset.eliteUnit, count: 1 });
    }
  }

  const expanded = units
    .map((u) => ({
      pregen: PREGEN_MAP[u.pregenId],
      count: Math.max(1, Math.min(8, u.count)),
    }))
    .filter((u) => Boolean(u.pregen));

  const totalCount = expanded.reduce((sum, u) => sum + u.count, 0);
  return {
    preset,
    partySize: players,
    difficulty,
    units: expanded,
    totalCount,
  };
}
