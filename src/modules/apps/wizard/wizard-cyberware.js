import { cyberwareIndex } from "./cyberware-index.js";

// Keep the original cart IDs, including the ones used by role kits and saved characters.
// The document ID disambiguates translations, renamed items and duplicate pack names.
const special = {
  "Experimental Sandevistan (Apogee)": {
    id: "c77_apogee",
    aliases: "сандевистан сандэвистан милитех militech",
    direct: true,
    maxQty: 1,
    note: "Военный нейроускоритель. +5 к инициативе. Борговая система, требует нейропорт.",
  },
  "Militech Falcon Sandevistan": {
    id: "c77_falcon",
    aliases: "фалькон фалкон милитех сандэвистан",
    maxQty: 1,
    note: "Активация за действие. +4 к инициативе на минуту. Перезарядка один час.",
  },
  "Kiroshi Optics Mk.3": {
    id: "c77_kiroshi",
    aliases: "кироши mk3 мк3 киберглаз",
    maxQty: 2,
    note: "Заменяет киберглаз. Три слота для оптики, интеграция с нейропортом.",
  },
  "Subdermal Smartlink (2077)": {
    id: "c77_smartlink",
    aliases: "смарт линк умное оружие",
    direct: true,
    maxQty: 2,
    note: "Беспроводная связь с умным оружием. Можно установить в обычную ладонь.",
  },
  "Synaptic Accelerator (2077)": {
    id: "c77_synaptic",
    aliases: "синаптический нейроускоритель",
    maxQty: 1,
    note: "Постоянный бонус +2 к инициативе. Занимает один слот нейропорта.",
  },
};
const categories = {
  neuralWare: ["Нейроимпланты", "neural", "Нужен нейропорт или нейролинк."],
  cyberEye: ["Кибероптика", "eye", "Устанавливается в киберглаз."],
  cyberAudioSuite: ["Кибераудио", "audio", "Нужен комплект кибераудио."],
  cyberArm: ["Киберконечности", "cyberarm", "Устанавливается в киберруку."],
  cyberLeg: ["Киберконечности", "cyberleg", "Устанавливается в киберногу."],
  borgware: ["Боргирование", null, "Борговая модификация."],
  fashionware: ["Стилевые (0 ПЧ)", null, "Стилевой имплант."],
  cyberwareInternal: ["Внутренние", null, "Внутренний имплант."],
  cyberwareExternal: ["Внешние", null, "Внешний имплант."],
};
const sources = {
  core: "База RED",
  "black-chrome": "Чёрный хром",
  dlc: "Дополнения",
  cp2077: "2077",
};
const directOptions = new Set([
  "Wolvers",
  "Tool Hand",
  "Subdermal Grip",
  "Big Knucks",
  "Modular Finger Cyberhand",
  "Rippers",
  "Scratchers",
  "Slice 'N Dice",
]);
const frame = /^Implanted .*Linear Frame/;
export function buildCyberwareCatalog(original, lookups) {
  const index = new Map(
    cyberwareIndex.map((row) => [row[0] + "/" + row[2], row]),
  );
  const reserved = new Set();
  const create = (row, old) => {
    const [pack, docId, en, ru, type, cost, hl, size, capacity, traits] = row;
    const [cat, base, hint] = categories[type];
    const source = sources[pack.split("_")[0]];
    const wearable =
      pack.endsWith("_gear") || /Smart Glove|Smart Lens/.test(en);
    const borg = traits.includes("borg");
    const isFrame = frame.test(en);
    const omega = en.includes("Ω");
    const pairKit = ["Skydrivers", "Romanova Cyberlegs"].includes(en);
    const direct =
      !!special[en]?.direct ||
      directOptions.has(en) ||
      traits.includes("organic");
    const isBase = capacity !== null;
    const req = isBase || direct ? null : base;
    const paired = traits.includes("paired");
    const note = isFrame
      ? "Линейный каркас."
      : pairKit
        ? "Одна покупка даёт пару ног. Потеря человечности учитывается один раз."
        : isBase
          ? "Базовый модуль. Вместимость " + capacity + " сл."
          : direct
            ? "Установка возможна без киберконечности."
            : hint;
    const it = {
      id: "cw_" + docId,
      era: pack === "cp2077_cyberware" ? "2077" : "all",
      cat,
      name: ru,
      cost,
      hl,
      maxHumLoss: hl ? (omega ? 8 : borg ? 4 : 2) : 0,
      slots: isBase || direct ? 0 : size,
      req,
      isBase: isBase ? base : null,
      fashion: type === "fashionware",
      borg,
      paired,
      speedware: traits.includes("speedware"),
      note: note + (paired ? " Нужна пара." : ""),
      ...(isFrame
        ? {
            bodySet: omega ? 16 : en.includes("β") ? 14 : 12,
            reqBody: omega ? 10 : 8,
            reqGraft: omega ? 3 : 2,
            maxQty: 1,
          }
        : {}),
      ...(pairKit ? { copies: 2, maxQty: 1 } : {}),
      ...(special[en] ?? {}),
      ...old,
      pack,
      docId,
      en,
      ru,
      type,
      capacity,
      source,
      direct,
      wearable,
    };
    if (direct) {
      it.req = null;
      it.slots = 0;
    }
    if (it.bodySet)
      it.note =
        "ТЕЛ " +
        it.bodySet +
        ". Нужно ТЕЛ " +
        it.reqBody +
        " и усиление мышц и костей ×" +
        it.reqGraft +
        ".";
    if (en === "Grafted Muscle and Bone Lace") it.maxQty = 3;
    if (en === "Subdermal Grip") it.name = "Подкожный захват (смартлинк)";
    if (en === "Realskinn Covering (Cyber Arm)")
      it.name = "Покрытие «Реалскин» для киберруки";
    if (en === "Spider Cyberchair") it.name = "Киберкресло «Паук»";
    if (en === "MultiOptic Mount") it.extraEyes = 5;
    if (en === "Artificial Shoulder Mount") it.extraArms = 2;
    if (en === "MonoVision") it.mono = true;
    if (/Cyberfinger/.test(en)) it.finger = true;
    if (/Modular Finger .*hand/i.test(en))
      it.fingerSlots = en.startsWith("Dynalar") ? 8 : 5;
    if (it.finger) {
      it.req = null;
      it.note = "Нужна модульная киберкисть.";
    }
    if (en === "Hardened Shielding (Borgware)") it.req = "borg";
    return it;
  };
  const items = original.map((old) => {
    const link = lookups[old.id];
    const row = index.get(link.pack + "/" + link.name);
    if (!row) return old;
    reserved.add(row[1]);
    return create(row, old);
  });
  for (const row of cyberwareIndex)
    if (!reserved.has(row[1])) items.push(create(row));
  return items;
}

const fold = (value) =>
  String(value ?? "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/[^a-zа-я0-9]+/g, " ")
    .trim();
export function matchesChrome(it, query) {
  const haystack = fold(
    [
      it.name,
      it.ru,
      it.en,
      it.aliases,
      it.cat,
      it.note,
      it.source,
      it.pack,
    ].join(" "),
  );
  return fold(query)
    .split(/\s+/)
    .every((word) => haystack.includes(word));
}

export function chromeSlots(cart, catalog) {
  const byType = Object.fromEntries(
    ["eye", "audio", "cyberarm", "cyberleg", "neural", "borg"].map((key) => [
      key,
      { count: 0, capacity: 0 },
    ]),
  );
  const out = {
    byType,
    eyes: 2,
    arms: 2,
    mono: false,
    fingers: 0,
    usedFingers: 0,
  };
  for (const item of catalog) {
    const qty = cart[item.id] || 0;
    if (!qty) continue;
    const count = qty * (item.copies ?? 1);
    if (item.extraArms) out.arms += item.extraArms;
    if (item.extraEyes) out.eyes += item.extraEyes;
    if (item.mono) out.mono = true;
    if (item.fingerSlots) out.fingers += item.fingerSlots * qty;
    if (item.finger) out.usedFingers += item.slots * qty;
    const key =
      item.isBase ||
      (item.type === "borgware" && item.capacity !== null ? "borg" : null);
    if (!key || !byType[key]) continue;
    byType[key].count += count;
    byType[key].capacity += item.capacity * count;
  }
  return out;
}

export async function resolveChromeDocument(item, sysId) {
  const pack = globalThis.game?.packs?.get?.(sysId + "." + item.pack);
  if (!pack && !globalThis.game?.ready) return null;
  const doc = await pack?.getDocument(item.docId);
  if (doc?.type !== "cyberware" || doc.id !== item.docId)
    throw Error(
      "Не удалось получить имплант из сборника — " +
        item.name +
        ". Проверьте доступ к " +
        item.source +
        ".",
    );
  return doc;
}
