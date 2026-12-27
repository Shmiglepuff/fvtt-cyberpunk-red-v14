// Bind to stable starter IDs. Renamed or moved pins keep their shop and
// hidden/deleted places retain the map's usual visibility rules.
export const shops = new Map([
  ["nc-jinguji", ["JINGUJI", "#f1cd8a", "От-кутюр и коллекционные платья", "Couture & evening gowns"]],
  [
    "nc-avante-corp",
    ["AVANTE", "#b4d7ff", "Деловые костюмы и корпоративная мода", "Tailoring & executive wear"],
  ],
  ["nc-kabuki-market", ["KABUKI", "#8df0c0", "Уличная мода и находки с рынка", "Streetwear & market finds"]],
  [
    "nc-jig-jig-street",
    ["JIG-JIG", "#ff80c3", "Клубный неон, кимоно и оптика", "Neon clubwear, kimono & optics"],
  ],
  [
    "nc-dickys-twister",
    ["DICKY’S", "#ff996f", "Кожа, золото и стиль «Валентино»", "Leather, gold & Valentinos"],
  ],
  [
    "nc-time-machine",
    ["TIME MACHINE", "#ff6868", "Винтаж, рок и мерч «Самурая»", "Vintage, rock & SAMURAI merch"],
  ],
  [
    "nc-arroyo-market",
    ["ARROYO", "#ffbd58", "Рабочая одежда и промышленная защита", "Workwear & industrial protection"],
  ],
  ["nc-gim", ["GRAND IMPERIAL", "#6ce6ff", "Спортивная одежда и пляжный стиль", "Athletics & beachwear"]],
  [
    "nc-dogtown-stadium",
    [
      "EBM MARKET",
      "#d0ff72",
      "Тактическая одежда и армейская экипировка",
      "Tactical gear & military surplus",
    ],
  ],
  [
    "nc-aldecaldos-camp",
    ["ALDECALDOS", "#ffc77a", "Экипировка кочевников и мотокожа", "Nomad gear & motorcycle leathers"],
  ],
]);
export function boutiqueAt(pin) {
  return pin?.authorId === "system" ? shops.get(pin.id) : undefined;
}
export function tagline(shop, lang) {
  return shop[lang === "ru" ? 2 : 3];
}

const brandsRu = new Map([
  ["JINGUJI", "ДЗИНГУДЗИ"],
  ["AVANTE", "АВАНТЕ"],
  ["KABUKI", "КАБУКИ"],
  ["JIG-JIG", "ДЖИГ-ДЖИГ"],
  ["DICKY’S", "У ДИККИ"],
  ["TIME MACHINE", "МАШИНА ВРЕМЕНИ"],
  ["ARROYO", "АРРОЙО"],
  ["GRAND IMPERIAL", "ГРАНД ИМПЕРИАЛ"],
  ["EBM MARKET", "РЫНОК НА СТАДИОНЕ"],
  ["ALDECALDOS", "АЛЬДЕКАЛЬДО"],
]);
export function brandName(shop, lang) {
  return lang === "ru" ? brandsRu.get(shop[0]) ?? shop[0] : shop[0];
}
