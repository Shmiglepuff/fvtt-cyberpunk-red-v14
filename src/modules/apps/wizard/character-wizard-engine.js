import { chromeSlots } from "./wizard-cyberware.js";
import { isEra2077 } from "../../system/era-2077.js";
import { createDefaultFashionPresetState } from "./character-wizard-presets.js";
import {
  CATALOG,
  HOUSING_LIST,
  LIFEPATH,
  LIFESTYLE_LIST,
  ROLES,
  ROLE_LIFEPATHS,
  ROLE_SKILL_TEMPLATES,
  ROLE_STARTER_KITS,
  ROLE_STAT_TABLES,
  SKILLS,
  STAT_KEYS,
  STAT_META,
} from "./character-wizard-data.js";

/**
 * Pure state management, Cyberpunk RED (2045) + 2077 (CEMK) derived telemetry,
 * rule validation, and Markdown dossier serialization for CPRCharacterWizard.
 */

export const BASIC_SKILL_IDS = SKILLS.filter((s) => s.basic).map((s) => s.id);

export function rollDie(sides) {
  return Math.floor(Math.random() * sides) + 1;
}

export function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function fmtEb(n) {
  return `${Number(n || 0).toLocaleString("ru-RU")} €$`;
}

export function getRoleObj(id) {
  return ROLES.find((r) => r.id === id) || ROLES[0];
}

export function findCatalogItem(type, id) {
  return (CATALOG[type] || []).find((x) => x.id === id) || null;
}

export function defaultSkills() {
  const map = {};
  for (const s of SKILLS) {
    map[s.id] = s.basic ? 2 : 0;
  }
  return map;
}

export function createDefaultWizardState(initialName = "") {
  const defaultRole = "solo";
  const era2077 = isEra2077();
  const roleAnswers = {};
  for (const q of ROLE_LIFEPATHS[defaultRole] || []) {
    roleAnswers[q.key] = q.opts[0];
  }
  return {
    step: 0,
    era2077,
    method: "complete",
    statBudget: 62,
    skillBudget: 86,
    cashBudget: 2550,
    kitBudget: 500,
    fashionBudget: 800,
    soulBudget: 1500,
    statCap: 8,
    skillCap: 6,
    roleRank: 4,
    startIP: 0,
    startRep: 0,
    name: initialName,
    notes: "",
    role: defaultRole,
    streetratRow: 0,
    edgerunnerRolls: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    stats: { ...getRoleObj(defaultRole).recStats },
    skills: defaultSkills(),
    skillSpecs: {
      local_expert_home: "Уотсон / Кабуки",
      martial_arts: "Карате",
      lang_extra: "Японский",
      science: "Химия",
      play_instrument: "Электрогитара",
    },
    lifepath: {
      cultureIdx: 0,
      nativeLang: "Английский",
      personality: LIFEPATH.personality[0],
      clothing: LIFEPATH.clothing[0],
      hairstyle: LIFEPATH.hairstyle[0],
      affectation: LIFEPATH.affectation[0],
      valueMost: LIFEPATH.valueMost[0],
      feelPeople: LIFEPATH.feelPeople[0],
      valuedPerson: LIFEPATH.valuedPerson[0],
      valuedPossession: LIFEPATH.valuedPossession[0],
      familyBg: LIFEPATH.familyBg[0],
      environment: LIFEPATH.environment[0],
      crisis: LIFEPATH.crisis[0],
      lifeGoal: LIFEPATH.lifeGoal[0],
      friends: [],
      enemies: [],
      loves: [],
      roleAnswers,
    },
    useNeuroport2077: era2077,
    sellSoul: false,
    soulPatron: "Секретная армия НСША / ФИА / Милитех",
    cartWeapons: {},
    cartArmor: {},
    cartGear: {},
    cartFashion: {},
    fashionPreset: createDefaultFashionPresetState(),
    cartChrome: {},
    housing: "container",
    lifestyle: "kibble",
    roleOptions: {
      techMaker: { field: 2, upgrade: 2, fabrication: 2, invention: 2 },
      medtechPts: { surgery: 2, pharma: 1, cryo: 1 },
      medtechRecipes: ["Спидхил"],
      execMemberRole: "Телохранитель",
      execMemberName: "Джек «Кейс»",
      nomadPicks: [
        "Компактный автомобиль (Наземный)",
        "Тяжёлое шасси / Бронирование",
        "Ускоритель НИТРО",
        "Бортовое вооружение / Отсек контрабанды",
      ],
    },
    ui: {
      skillCat: "all",
      skillSearch: "",
      gearTab: "weapons",
      gearSearch: "",
      chromeTab: "2077",
      chromeSearch: "",
      showAllSkillsSheet: false,
    },
  };
}

export function getKitCounts(state) {
  if (state.method === "complete") {
    return { weapons: {}, armor: {}, gear: {}, chrome: {} };
  }
  const k = ROLE_STARTER_KITS[state.role] || {
    weapons: [],
    armor: [],
    gear: [],
    chrome: [],
  };
  const countArr = (arr) => {
    const out = {};
    for (const id of arr || []) out[id] = (out[id] || 0) + 1;
    return out;
  };
  let chromeArr = [...(k.chrome || [])];
  const hasNeuroport = Boolean(state.era2077 && state.useNeuroport2077);
  if (!hasNeuroport) {
    // Era-aware 2045 / no-Neuroport starter kit fixes for Solo & Netrunner.
    if (state.role === "solo" && !chromeArr.includes("cn_link")) {
      chromeArr.unshift("cn_link");
    }
    if (state.role === "netrunner") {
      chromeArr = chromeArr.filter((id) => id !== "c77_deckport");
      if (!chromeArr.includes("cn_link")) chromeArr.push("cn_link");
      if (!chromeArr.includes("cn_plugs")) chromeArr.push("cn_plugs");
    }
  }
  return {
    weapons: countArr(k.weapons),
    armor: countArr(k.armor),
    gear: countArr(k.gear),
    chrome: countArr(chromeArr),
  };
}

/**
 * Remove cart items that are incompatible with the active era (`2077` vs `2045`)
 * or rendered redundant by an active 2077 Neuroport (`cn_link`).
 *
 * @param {object} state
 */
export function pruneIncompatibleCartItems(state) {
  const isItemAllowed = (type, id) => {
    const it = findCatalogItem(type, id);
    if (!it) return false;
    if (!state.era2077 && it.era === "2077") return false;
    if (state.era2077 && it.era === "2045") return false;
    if (
      state.era2077 &&
      state.useNeuroport2077 &&
      type === "cyberware" &&
      id === "cn_link"
    ) {
      return false;
    }
    return true;
  };
  for (const [cartKey, catType] of [
    ["cartWeapons", "weapons"],
    ["cartArmor", "armor"],
    ["cartGear", "gear"],
    ["cartChrome", "cyberware"],
  ]) {
    const map = state[cartKey] || {};
    for (const id of Object.keys(map)) {
      if (!isItemAllowed(catType, id)) {
        delete map[id];
      }
    }
  }
}

export function getEffStat(state, statKey, drv) {
  if (statKey === "BODY") return drv.effBody;
  if (statKey === "EMP") return drv.effEmp;
  if (statKey === "REF") return drv.effRef;
  if (statKey === "DEX") return drv.effDex;
  if (statKey === "MOVE") return drv.effMove;
  return state.stats[statKey] || 0;
}

export function applyMethodRules(
  state,
  newMethod,
  { resetEdgerunnerSkills = false } = {},
) {
  const prevMethod = state.method;
  state.method = newMethod;
  if (newMethod === "streetrat") {
    const row =
      ROLE_STAT_TABLES[state.role][state.streetratRow] ||
      ROLE_STAT_TABLES[state.role][0];
    STAT_KEYS.forEach((k, i) => {
      state.stats[k] = row[i];
    });
    state.skills = { ...ROLE_SKILL_TEMPLATES[state.role] };
  } else if (newMethod === "edgerunner") {
    const tbl = ROLE_STAT_TABLES[state.role];
    STAT_KEYS.forEach((k, i) => {
      const r = state.edgerunnerRolls[i] || 0;
      state.stats[k] = tbl[r][i];
    });
    const tpl = ROLE_SKILL_TEMPLATES[state.role];
    if (prevMethod !== "edgerunner" || resetEdgerunnerSkills) {
      state.skills = { ...tpl };
    } else {
      const next = {};
      for (const id of Object.keys(tpl)) {
        next[id] = Math.max(
          2,
          Math.min(state.skillCap, state.skills[id] || tpl[id]),
        );
      }
      state.skills = next;
    }
  } else {
    for (const id of BASIC_SKILL_IDS) {
      if ((state.skills[id] || 0) < 2) state.skills[id] = 2;
    }
  }
}

export function switchRole(state, newRole) {
  const roleChanged = state.role !== newRole;
  if (roleChanged) state.roleRank = 4;
  state.role = newRole;
  if (newRole === "exec") {
    state.housing = "corp_conapt";
    state.lifestyle = "good";
  } else if (state.housing === "corp_conapt") {
    state.housing = "container";
    state.lifestyle = "kibble";
  }
  if (state.method !== "complete") {
    applyMethodRules(state, state.method, {
      resetEdgerunnerSkills: roleChanged,
    });
  }
  const rlp = ROLE_LIFEPATHS[newRole] || [];
  state.lifepath.roleAnswers = {};
  for (const q of rlp) {
    state.lifepath.roleAnswers[q.key] = q.opts[0];
  }
}

export function computeDerived(state) {
  const kit = getKitCounts(state);
  const mergeCounts = (a, b) => {
    const res = { ...a };
    for (const [k, v] of Object.entries(b)) {
      if (v > 0) res[k] = (res[k] || 0) + v;
    }
    return res;
  };

  const allWeapons = mergeCounts(kit.weapons, state.cartWeapons);
  const allArmor = mergeCounts(kit.armor, state.cartArmor);
  const allGear = mergeCounts(kit.gear, state.cartGear);
  const allChrome = mergeCounts(kit.chrome, state.cartChrome);

  const hasNeuroport = state.era2077 && state.useNeuroport2077;
  if (hasNeuroport) {
    allChrome.c77_neuroport = 1;
    delete allChrome.cn_link;
  } else {
    delete allChrome.c77_neuroport;
  }

  let totalHL = 0;
  let totalMaxHumLoss = 0;
  let bodyFromGrafts = 0;
  let hasSigma = false;
  const frames = [];
  let graftCount = 0;
  let subdermalSp = 0;
  const hasNeuralBase = hasNeuroport || (allChrome.cn_link || 0) > 0;
  let neuralUsed = 0;
  const hosts = chromeSlots(allChrome, CATALOG.cyberware);
  const { cyberarm: arms, cyberleg: legs, eye: eyes, audio } = hosts.byType;
  const armCount = arms.count,
    legCount = legs.count,
    eyeCount = eyes.count,
    audioCount = audio.count;
  const armMax = arms.capacity,
    legMax = legs.capacity,
    eyeMax = eyes.capacity,
    audioMax = audio.capacity;
  let armSlotsUsed = 0,
    legSlotsUsed = 0,
    eyeSlotsUsed = 0,
    audioSlotsUsed = 0;
  let fashionWareUsed = 0;
  let speedwareCount = 0;
  const selfIceCount = allChrome.c77_selfice || 0;
  let nonMedicalChromeCount = 0;
  const missingPrereqs = [];

  for (const [id, qty] of Object.entries(allChrome)) {
    if (!qty) continue;
    const item = findCatalogItem("cyberware", id);
    if (!item || item.free2077) continue;

    totalHL += (item.hl || 0) * qty;
    totalMaxHumLoss += (item.maxHumLoss || 0) * qty;
    if (
      !item.fashion &&
      !item.wearable &&
      !item.en?.startsWith("Medical Grade")
    )
      nonMedicalChromeCount += qty;
    const limit =
      id === "co_eye" ? hosts.eyes : id === "cl_arm" ? hosts.arms : item.maxQty;
    if (limit && qty > limit)
      missingPrereqs.push(item.name + " — максимум " + limit + ".");
    if (item.fashion) fashionWareUsed += qty;
    if (item.bodyBonus) {
      bodyFromGrafts += item.bodyBonus * qty;
      graftCount += qty;
    }
    if (item.bodySet) {
      frames.push(item);
      if (id === "cb_sigma") hasSigma = true;
    }
    if (item.armorSp && item.armorSp > subdermalSp) subdermalSp = item.armorSp;
    if (item.speedware) speedwareCount += qty;

    if (item.req === "neural") {
      if (!hasNeuralBase) {
        missingPrereqs.push(`${item.name}: нужен Нейропорт / Нейролинк`);
      }
      neuralUsed += (item.slots || 0) * qty;
    } else if (item.req === "cyberarm") {
      if (armCount < 1) missingPrereqs.push(`${item.name}: нужна Киберрука`);
      armSlotsUsed += (item.slots || 0) * qty;
    } else if (item.req === "cyberleg") {
      if (legCount < 1) missingPrereqs.push(`${item.name}: нужна Кибернога`);
      legSlotsUsed += (item.slots || 0) * qty;
    } else if (item.req === "eye") {
      if (eyeCount < 1) missingPrereqs.push(`${item.name}: нужен Киберглаз`);
      eyeSlotsUsed += (item.slots || 0) * qty;
    } else if (item.req === "audio") {
      if (audioCount < 1) {
        missingPrereqs.push(`${item.name}: нужен Комплект Кибераудио`);
      }
      audioSlotsUsed += (item.slots || 0) * qty;
    }
    if (item.req === "borg" && !hosts.byType.borg.capacity)
      missingPrereqs.push(
        item.name + " — нужен свободный слот боргового импланта.",
      );
    if (
      item.paired &&
      !(item.req === "eye" && hosts.mono) &&
      (qty % 2 === 1 || hosts.byType[item.req]?.count < 2)
    ) {
      missingPrereqs.push(`${item.name}: парный имплант, нужна пара`);
    }
  }

  if (state.era2077 && !hasNeuroport && nonMedicalChromeCount > 0) {
    missingPrereqs.push(
      "В 2077 году любой немедицинский киберимплант требует Нейропорт!",
    );
  }

  if (hosts.usedFingers > hosts.fingers)
    missingPrereqs.push(
      "Нужна модульная киберкисть со свободными местами для пальцев.",
    );
  if (
    eyeCount + (hosts.mono ? 1 : 0) > hosts.eyes ||
    (hosts.mono && hosts.eyes > 2)
  )
    missingPrereqs.push(
      "Проверьте количество глаз и совместимость оптических модулей.",
    );
  if (armCount > hosts.arms)
    missingPrereqs.push("Для дополнительных рук нужны искусственные плечи.");
  if (legCount > 2)
    missingPrereqs.push("Можно установить не более двух киберног.");
  if (frames.length > 1)
    missingPrereqs.push("Можно установить только один линейный каркас.");
  const baseBody = state.stats.BODY;
  let effBody = Math.min(10, baseBody + bodyFromGrafts);
  for (const frame of frames) {
    if (
      (frame.id === "cb_sigma" ? baseBody : effBody) < frame.reqBody ||
      graftCount < frame.reqGraft
    )
      missingPrereqs.push(
        frame.name +
          " — требуется ТЕЛ " +
          frame.reqBody +
          " и усиление мышц и костей ×" +
          frame.reqGraft +
          ".",
      );
    else effBody = Math.max(effBody, frame.bodySet);
  }

  let bodySp = subdermalSp;
  let headSp = subdermalSp;
  let armorPen = 0;
  const hasShield = (allArmor.arm_shield || 0) > 0;
  for (const [id, qty] of Object.entries(allArmor)) {
    if (!qty) continue;
    const a = findCatalogItem("armor", id);
    if (!a) continue;
    if (a.loc === "body" || a.loc === "both") bodySp = Math.max(bodySp, a.sp);
    if (a.loc === "head" || a.loc === "both") headSp = Math.max(headSp, a.sp);
    armorPen = Math.max(armorPen, a.pen || 0);
  }

  const startHum = state.stats.EMP * 10;
  const maxHum = Math.max(0, startHum - totalMaxHumLoss);
  const curHum = startHum - totalHL;
  const effEmp = Math.max(0, Math.floor(curHum / 10));

  let psychStatus = { text: "Норма", level: "ok" };
  if (curHum < 0) {
    psychStatus = { text: "Экстрем. киберпсихоз!", level: "error" };
  } else if (effEmp === 0) {
    psychStatus = { text: "Киберпсихоз (5+ черт)", level: "error" };
  } else if (effEmp === 1) {
    psychStatus = { text: "Погранич. психоз (3 черты)", level: "warn" };
  } else if (effEmp === 2) {
    psychStatus = { text: "Диссоциация", level: "warn" };
  }

  const hp = 10 + 5 * Math.ceil((effBody + state.stats.WILL) / 2);
  const seriousWound = Math.ceil(hp / 2);
  const deathSave = effBody;
  const effRef = Math.max(0, state.stats.REF - armorPen);
  const effDex = Math.max(0, state.stats.DEX - armorPen);
  const effMove = Math.max(0, state.stats.MOVE - armorPen);

  const statSum = STAT_KEYS.reduce((s, k) => s + (state.stats[k] || 0), 0);

  let skillPts = 0;
  const missingBasics = [];
  for (const sk of SKILLS) {
    const lvl = state.skills[sk.id] || 0;
    skillPts += lvl * (sk.x2 ? 2 : 1);
    if (sk.basic && lvl < 2) missingBasics.push(sk.name);
  }

  const costOfMap = (type, map) => {
    let sum = 0;
    for (const [id, qty] of Object.entries(map)) {
      const it = findCatalogItem(type, id);
      if (!it || qty <= 0) continue;
      if (!state.era2077 && it.era === "2077") continue;
      if (state.era2077 && it.era === "2045") continue;
      sum += (it.cost || 0) * qty;
    }
    return sum;
  };

  const spentWeapons = costOfMap("weapons", state.cartWeapons);
  const spentArmor = costOfMap("armor", state.cartArmor);
  const spentGear = costOfMap("gear", state.cartGear);
  const spentFashionClothes = costOfMap("fashion", state.cartFashion);

  let spentFashionChrome = 0;
  let spentRealChrome = 0;
  for (const [id, qty] of Object.entries(state.cartChrome)) {
    const it = findCatalogItem("cyberware", id);
    if (!it || qty <= 0 || it.free2077) continue;
    if (!state.era2077 && it.era === "2077") continue;
    if (state.era2077 && it.era === "2045") continue;
    if (hasNeuroport && id === "cn_link") continue;
    if (it.fashion) spentFashionChrome += it.cost * qty;
    else spentRealChrome += it.cost * qty;
  }

  const totalFashionSpent = spentFashionClothes + spentFashionChrome;
  const fashionPool = state.method === "complete" ? state.fashionBudget : 0;
  const fashionLeft = Math.max(0, fashionPool - totalFashionSpent);
  const fashionOverflow = Math.max(0, totalFashionSpent - fashionPool);

  const soulPool = state.sellSoul ? state.soulBudget : 0;
  const soulUsed = Math.min(soulPool, spentRealChrome);
  const soulLeft = soulPool - soulUsed;
  const chromeOverflow = Math.max(0, spentRealChrome - soulPool);

  const mainPool =
    state.method === "complete" ? state.cashBudget : state.kitBudget;
  const mainSpent =
    spentWeapons + spentArmor + spentGear + chromeOverflow + fashionOverflow;
  const mainLeft = mainPool - mainSpent;

  let selfIceDv = 0;
  if (selfIceCount === 1) selfIceDv = 6;
  else if (selfIceCount === 2) selfIceDv = 8;
  else if (selfIceCount >= 3) selfIceDv = 10;

  const validations = [];
  const addV = (level, msg) => validations.push({ level, msg });

  if (!state.name.trim()) {
    addV("warn", "Укажите имя или уличный псевдоним персонажа (Этап 1).");
  }
  if (state.method === "complete") {
    if (statSum !== state.statBudget) {
      addV(
        statSum > state.statBudget ? "error" : "warn",
        `СТАТы: потрачено ${statSum} из ${state.statBudget} очков.`,
      );
    } else {
      addV(
        "ok",
        `СТАТы распределены идеально (${statSum}/${state.statBudget}).`,
      );
    }
  } else {
    addV("ok", `СТАТы по таблице роли (${statSum} очк.).`);
  }

  if (
    state.method === "complete" &&
    Object.values(state.stats).some((v) => v > state.statCap)
  ) {
    addV("warn", `Характеристика выше выбранного предела (${state.statCap}).`);
  }
  if (
    state.method !== "streetrat" &&
    Object.values(state.skills).some((v) => v > state.skillCap)
  ) {
    addV("warn", `Навык выше выбранного предела (${state.skillCap}).`);
  }
  if (missingBasics.length) {
    addV(
      "error",
      `Базовые навыки ниже 2: ${missingBasics.slice(0, 3).join(", ")}${missingBasics.length > 3 ? "…" : ""}`,
    );
  }
  if (skillPts !== state.skillBudget) {
    addV(
      skillPts > state.skillBudget ? "error" : "warn",
      `Навыки: потрачено ${skillPts} из ${state.skillBudget} очков.`,
    );
  } else if (!missingBasics.length) {
    addV(
      "ok",
      `Навыки: все ${state.skillBudget} очков распределены, базовые навыки ≥ 2.`,
    );
  }

  if (mainLeft < 0) {
    addV("error", `Перерасход основного бюджета на ${fmtEb(-mainLeft)}!`);
  } else {
    addV("ok", `Бюджет в норме (остаток ${fmtEb(mainLeft)} перейдёт в игру).`);
  }

  if (state.method === "complete" && fashionLeft > 0) {
    addV(
      "info",
      `Остаток Стиля ${fmtEb(fashionLeft)} сгорит после генерации — докупите одежду/фэшн-хром.`,
    );
  }

  if (neuralUsed > 5 && hasNeuralBase) {
    addV("error", `Превышены слоты Нейропорта: ${neuralUsed}/5.`);
  }
  if (armSlotsUsed > armMax) {
    addV("error", `Слоты Киберрук: занято ${armSlotsUsed} из ${armMax}.`);
  }
  if (legSlotsUsed > legMax) {
    addV("error", `Слоты Киберног: занято ${legSlotsUsed} из ${legMax}.`);
  }
  if (eyeSlotsUsed > eyeMax) {
    addV("error", `Слоты Киберглаз: занято ${eyeSlotsUsed} из ${eyeMax}.`);
  }
  if (audioSlotsUsed > audioMax) {
    addV("error", `Слоты Кибераудио: занято ${audioSlotsUsed} из ${audioMax}.`);
  }
  if (speedwareCount > 1) {
    addV(
      "error",
      "Можно установить только один нейроускоритель, включая модели 2077 года.",
    );
  }
  if (selfIceCount > 3) addV("error", "Максимум 3 установки Интра-ЛЁД.");
  for (const mp of missingPrereqs) addV("error", mp);

  if (curHum < 0) {
    addV(
      "error",
      "Отрицательная Человечность — персонаж сразу впадает в Киберпсихоз!",
    );
  } else if (effEmp <= 2) {
    addV("warn", `Низкая ЭМП (${effEmp}): персонаж на грани киберпсихоза.`);
  }

  if (effRef < 8) {
    addV(
      "info",
      `Совет: РЕА ${effRef} (< 8) — нет уклонения от пуль (пули летят по СЛ дистанции).`,
    );
  }
  if (bodySp < 11) {
    addV(
      "info",
      "Совет: в бою стандартом выживания считается Лёгкий бронекостюм (ОС 11, 100 €$, 0 штрафов).",
    );
  }
  if (state.role === "netrunner" && state.era2077 && !allChrome.c77_deckport) {
    addV(
      "info",
      "Совет Нетраннеру 2077: купите Порт Нейропорта для Кибердеки (100 €$) ради дальности 50 м!",
    );
  }
  if (state.role === "netrunner" && !allGear.g_deck) {
    addV(
      "warn",
      "Нетраннеру нужна Кибердека (500 €$ в Снаряжении) для взлома!",
    );
  }

  return {
    kit,
    allWeapons,
    allArmor,
    allGear,
    allChrome,
    hasNeuroport,
    hasNeuralBase,
    totalHL,
    totalMaxHumLoss,
    startHum,
    maxHum,
    curHum,
    effEmp,
    psychStatus,
    effBody,
    effRef,
    effDex,
    effMove,
    bodyFromGrafts,
    hasSigma,
    hp,
    seriousWound,
    deathSave,
    bodySp,
    headSp,
    armorPen,
    hasShield,
    statSum,
    skillPts,
    missingBasics,
    mainPool,
    mainSpent,
    mainLeft,
    fashionPool,
    totalFashionSpent,
    fashionLeft,
    fashionOverflow,
    soulPool,
    soulUsed,
    soulLeft,
    slots: {
      neuralUsed,
      neuralMax: hasNeuralBase ? 5 : 0,
      armSlotsUsed,
      armSlotsMax: armMax,
      armCount,
      legSlotsUsed,
      legSlotsMax: legMax,
      legCount,
      eyeSlotsUsed,
      eyeSlotsMax: eyeMax,
      eyeCount,
      audioSlotsUsed,
      audioSlotsMax: audioMax,
      audioCount,
      fashionWareUsed,
      armLimit: hosts.arms,
      eyeLimit: hosts.eyes,
      selfIceCount,
      selfIceDv,
    },
    validations,
  };
}

export function buildMarkdown(state, drv) {
  const roleObj = getRoleObj(state.role);
  const hObj =
    HOUSING_LIST.find((h) => h.id === state.housing) || HOUSING_LIST[1];
  const lObj =
    LIFESTYLE_LIST.find((l) => l.id === state.lifestyle) || LIFESTYLE_LIST[0];
  const lp = state.lifepath;
  const cul = LIFEPATH.cultures[lp.cultureIdx] || LIFEPATH.cultures[0];

  const lines = [];
  lines.push(
    `# ${state.name.trim() || "Безымянный Бегущий по Грани"} — ${roleObj.name} (Cyberpunk RED ${state.era2077 ? "2077" : "2045"})`,
  );
  if (state.notes.trim()) lines.push(`> ${state.notes.trim()}`);
  lines.push("");
  lines.push(
    `**Роль:** ${roleObj.name} — *${roleObj.ability}* (Ранг 4) | **Наличные:** ${fmtEb(Math.max(0, drv.mainLeft))} | **Жильё:** ${hObj.name} | **Питание:** ${lObj.name}`,
  );
  if (state.sellSoul) {
    lines.push(`**Контракт «Продал душу»:** ${state.soulPatron}`);
  }
  lines.push("");
  lines.push("## Характеристики (СТАТы)");
  lines.push(`| ${STAT_KEYS.map((k) => STAT_META[k].label).join(" | ")} |`);
  lines.push(`| ${STAT_KEYS.map(() => ":---:").join(" | ")} |`);
  lines.push(
    `| ${STAT_KEYS.map((k) => {
      const r = state.stats[k];
      const e = getEffStat(state, k, drv);
      return e !== r ? `**${e}** (${r})` : `**${e}**`;
    }).join(" | ")} |`,
  );
  lines.push("");
  lines.push(
    `- **ПЗ:** ${drv.hp} | **Тяжёлое ранение (-2):** ${drv.seriousWound} | **Спасбросок от смерти:** < ${drv.deathSave}`,
  );
  lines.push(
    `- **Человечность:** ${drv.curHum} / ${drv.maxHum} (Эфф. ЭМП ${drv.effEmp} — ${drv.psychStatus.text})`,
  );
  lines.push(
    `- **Броня:** Тело ${drv.bodySp} ОС / Голова ${drv.headSp} ОС${drv.armorPen ? ` (штраф -${drv.armorPen})` : ""} | **Движение:** ${drv.effMove * 2}м | **Уклонение от пуль:** ${drv.effRef >= 8 ? "ДА" : "НЕТ"}`,
  );
  lines.push("");
  lines.push("## Прокачанные навыки");
  lines.push(
    `- **Язык (${lp.nativeLang}, родной):** ур. 4 → **Сумма ${state.stats.INT + 4}**`,
  );
  for (const sk of SKILLS) {
    const lvl = state.skills[sk.id] || 0;
    if (lvl <= 0) continue;
    const spec =
      sk.specPlaceholder && state.skillSpecs[sk.id]
        ? ` (${state.skillSpecs[sk.id]})`
        : "";
    lines.push(
      `- **${sk.name}${spec}** (${STAT_META[sk.stat].label}): ур. ${lvl} → **Сумма ${getEffStat(state, sk.stat, drv) + lvl}**`,
    );
  }
  lines.push("");
  lines.push("## Киберимпланты");
  for (const [id, qty] of Object.entries(drv.allChrome)) {
    if (!qty) continue;
    const it = findCatalogItem("cyberware", id);
    if (it) {
      lines.push(
        `- **${it.name}**${qty > 1 ? ` ×${qty}` : ""} (ПЧ ${it.hl * qty}) — ${it.note}`,
      );
    }
  }
  lines.push("");
  lines.push("## Оружие, Броня и Снаряжение");
  for (const [id, qty] of Object.entries(drv.allWeapons)) {
    const it = findCatalogItem("weapons", id);
    if (it && qty > 0) {
      lines.push(
        `- **${it.name}**${qty > 1 ? ` ×${qty}` : ""} (${it.dmg}, СКА ${it.rof}) — ${it.note}`,
      );
    }
  }
  for (const [id, qty] of Object.entries(drv.allArmor)) {
    const it = findCatalogItem("armor", id);
    if (it && qty > 0) {
      lines.push(`- **${it.name}**${qty > 1 ? ` ×${qty}` : ""} (ОС ${it.sp})`);
    }
  }
  for (const [id, qty] of Object.entries(drv.allGear)) {
    const it = findCatalogItem("gear", id);
    if (it && qty > 0) {
      lines.push(`- ${it.name}${qty > 1 ? ` ×${qty}` : ""}`);
    }
  }
  for (const [id, qty] of Object.entries(state.cartFashion)) {
    const it = findCatalogItem("fashion", id);
    if (it && qty > 0) {
      lines.push(`- [Стиль] ${it.name}${qty > 1 ? ` ×${qty}` : ""}`);
    }
  }
  lines.push("");
  lines.push("## Жизненный путь");
  lines.push(
    `- **Происхождение:** ${cul.region} (${lp.nativeLang}) | **Личность:** ${lp.personality}`,
  );
  lines.push(`- **Стиль:** ${lp.clothing}, ${lp.hairstyle}, ${lp.affectation}`);
  lines.push(
    `- **Семья и кризис:** ${lp.familyBg}; ${lp.environment}; ${lp.crisis}`,
  );
  lines.push(`- **Цель жизни:** ${lp.lifeGoal}`);
  if (lp.friends.length) lines.push(`- **Друзья:** ${lp.friends.join("; ")}`);
  if (lp.enemies.length) {
    lines.push(
      `- **Враги:** ${lp.enemies.map((e) => `${e.who} (${e.cause} → ${e.revenge})`).join("; ")}`,
    );
  }
  if (lp.loves.length) {
    lines.push(`- **Трагические романы:** ${lp.loves.join("; ")}`);
  }
  return lines.join("\n");
}
