// Inventory types, not the four broader storefront tabs.
export const kinds = {
  weapon: "Оружие",
  ammo: "Боеприпасы",
  armor: "Броня",
  gear: "Снаряжение",
  cyberware: "Хром",
  cyberdeck: "Кибердека",
  program: "Программа",
  itemUpgrade: "Модуль",
  drug: "Препарат",
  clothing: "Одежда",
  vehicle: "Транспорт",
};
export const types = Object.keys(kinds);
export const MAX_RATE = 200;

const defaults = new Map([
  ["npc-rogue", ["Вооружение", { weapon: 80, ammo: 65, armor: 70, gear: 55, vehicle: 60 }]],
  ["npc-regina", ["Хром и оптика", { cyberware: 80, itemUpgrade: 70, gear: 55, weapon: 45, armor: 45 }]],
  ["npc-mrhands", ["Нетраннинг", { cyberdeck: 80, program: 75, itemUpgrade: 65, gear: 45 }]],
  ["npc-padre", ["Медицина", { drug: 80, cyberware: 55, gear: 60 }]],
  ["npc-wakako", ["Стиль и техника", { clothing: 80, gear: 75, vehicle: 65, program: 50 }]],
]);
const universal = ["Универсал", Object.fromEntries(types.map((type) => [type, 50]))];

export function specialty(m, id) {
  const stored = m.specialties?.find((s) => s.id === id);
  if (stored) return stored;
  const [name, rates] = defaults.get(id) ?? universal;
  return { id, name, rates: { ...rates }, revision: 0, versions: {} };
}

export const buysType = (profile, type) => Object.hasOwn(kinds, type) && Object.hasOwn(profile.rates, type);
export const takesItems = (m, id) => Object.keys(specialty(m, id).rates).length > 0;
export const marketTotal = (unit, quantity) => Math.round(unit * quantity * 100) / 100;
export function buyback(unit, quantity, rate) {
  // Price ammo and other stacks once for the whole order, including fractional units.
  if (!unit || !quantity || !rate) return 0;
  return Math.min(
    1000000,
    Math.max(1, Math.round((Math.round(unit * quantity * 100) * Math.round(rate * 100)) / 1000000)),
  );
}

export function affectedBids(rows, id, rates) {
  return rows.filter(
    (r) => r.kind === "sell" && r.fixerId === id && !r.status && r.offer.rate !== rates[r.offer.itemType],
  );
}

export function setSpecialty(m, command, rows) {
  const { id, revision, rates, closeBids } = command;
  const old = specialty(m, id);
  if (revision !== old.revision) throw new Error("Условия скупки изменились. Открой настройки заново.");
  const name = typeof command.name === "string" ? command.name.trim() : "";
  if (!name || name.length > 36) throw new Error("Укажи название специализации до 36 символов.");
  if (
    !rates ||
    typeof rates !== "object" ||
    Array.isArray(rates) ||
    Object.entries(rates).some(
      ([type, rate]) =>
        !Object.hasOwn(kinds, type) || !Number.isSafeInteger(rate) || rate < 1 || rate > MAX_RATE,
    )
  )
    throw new Error("Укажи для каждой выбранной категории целый процент от 1 до " + MAX_RATE + ".");
  const pending = affectedBids(rows, id, rates);
  if (pending.some((r) => !Array.isArray(closeBids) || !closeBids.includes(r.id)))
    throw new Error("Есть открытые заявки. Проверь их перед изменением условий.");
  const versions = { ...old.versions };
  for (const type of types) if (old.rates[type] !== rates[type]) versions[type] = (versions[type] ?? 0) + 1;
  for (const r of pending) m.results.push({ id: r.id, status: "stale" });
  m.specialties = [
    ...(m.specialties ?? []).filter((s) => s.id !== id),
    { id, name, rates: { ...rates }, revision: old.revision + 1, versions },
  ];
}
