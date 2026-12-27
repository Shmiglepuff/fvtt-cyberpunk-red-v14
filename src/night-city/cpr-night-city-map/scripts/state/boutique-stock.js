// Generic CPR styles include military helmets in highFashion and worn
// streetwear in businesswear. Prefer actual brands, factions and cuts.
const couture = "nc-jinguji",
  office = "nc-avante-corp",
  street = "nc-kabuki-market",
  neon = "nc-jig-jig-street",
  barrio = "nc-dickys-twister",
  rock = "nc-time-machine",
  work = "nc-arroyo-market",
  coast = "nc-gim",
  combat = "nc-dogtown-stadium",
  dust = "nc-aldecaldos-camp";

// Do not reassign garments when the player changes interface language.
// Earlier system versions only expose the original title.
const catalogTitle = (item) => item.catalogTitle ?? item.title;
export function collectionOf(item) {
  const { archetype: a, style } = item;
  const title = catalogTitle(item);
  if (/jinguji/i.test(title)) return couture;
  if (/avante|arasaka|kang tao|corpo(?:rate|rat)?\b|counterintel|executive/i.test(title)) return office;
  if (/valentino|heywood|padre\b|santo padre|el coyote|muertos|cholo|santa muerte|matador/i.test(title))
    return barrio;
  if (
    /samurai\b|silverhand|johnny|kerry|eurodyne|rocker|rock.?n.?roll|metalhead|vintage|retro\b|punk\b|second conflict|black dog|music|band tee/i.test(
      title,
    )
  )
    return rock;
  if (
    /aldecaldo|nomad|wraith|raffen|badlands|panam|cowboy|western|desert|outback|biker\b|motorcycle/i.test(
      title,
    )
  )
    return dust;
  if (
    /t[yi]ger claw|japan.?town|kabuki dragon|mox\b|geisha|netrunn|kitsch|neon|braindance|kabuto|jig.jig/i.test(
      title,
    )
  )
    return neon;
  if (
    /dogtown|barghest|militech|military|tactical|ncpd|combat|ballistic|police|6th street|nusa|max.?tac|army|soldier|spec.?ops|swat|mercenary/i.test(
      title,
    )
  )
    return combat;
  if (
    /pacifica|animals\b|voodoo|surf|sport|athlet|swim|beach|wetsuit|running|jogging|basketball|sneaker|diving|boxing/i.test(
      title,
    )
  )
    return coast;
  if (
    /arroyo|welder|industrial|work(?:er|wear|ing| boots)|cargo|construction|factory|engineer|mechanic|firefight|hazmat|technician|petrochem|maelstrom|safety/i.test(
      title,
    )
  )
    return work;
  if (/damaged|worn.out|torn|ragged|dirty|\bold\b|faded|tattered|stained|ripped/i.test(title)) return street;
  if (/special-corpo|outer-blazer|feet-formal|legs-formal/.test(a)) return office;
  if (/dress|feet-heels/.test(a)) return couture;
  if (/special-(hazmat|trauma|hospital)|face-gasmask|legs-cargo|head-helmet|outer-jumpsuit/.test(a))
    return work;
  if (/head-balaclava|face-ballisticmask|outer-harness|special-(prison|police)/.test(a)) return combat;
  if (/motohelmet|feet-cowboy|bikervest/.test(a) || style === "nomadLeathers") return dust;
  if (/kimono|netrunner|bdwreath|platform|ocuset|face-tech/.test(a) || style === "urbanFlash") return neon;
  if (/joggers|sneakers|shorts|diving/.test(a) || style === "leisurewear") return coast;
  if (
    /gold(?:en)?|suede|leather|denim|rose\b|embroidered|floral|studded/i.test(title) ||
    style === "gangColors"
  )
    return barrio;
  if (/outer-pozer|inner-tshirt/.test(a)) return rock;
  if (style === "businesswear") return office;
  if (style === "highFashion") return couture;
  return street;
}

// Index silhouettes by their everyday Russian names as well as item titles.
const names = {
  helmet: "Шлем",
  motohelmet: "Мотошлем",
  cap: "Кепка",
  beanie: "Шапка бини",
  hat: "Шляпа",
  ushanka: "Ушанка",
  bucket: "Панама",
  fedora: "Шляпа федора",
  scarf: "Бандана",
  hijab: "Хиджаб",
  balaclava: "Балаклава",
  tech: "Визор",
  bdwreath: "Венец брейнданса",
  ocuset: "Окусет",
  mask: "Маска",
  gasmask: "Противогаз",
  ballisticmask: "Баллистическая маска",
  glasses: "Очки авиаторы",
  squareglasses: "Квадратные очки",
  visor: "Визор",
  coat: "Пальто",
  vest: "Жилет",
  bikervest: "Байкерский жилет",
  blazer: "Пиджак",
  dress: "Короткое платье",
  longdress: "Длинное платье",
  jacket: "Куртка",
  pozer: "Позер-куртка",
  bolero: "Болеро",
  hoodie: "Худи",
  harness: "Портупея",
  jumpsuit: "Комбинезон",
  kimono: "Кимоно",
  shirt: "Рубашка",
  croptop: "Кроп-топ",
  vestshirt: "Рубашка с жилетом",
  tshirt: "Футболка",
  netrunner: "Костюм нетраннера",
  tank: "Майка",
  unitard: "Комбинезон",
  cargo: "Брюки карго",
  formal: "Брюки",
  skirt: "Мини-юбка",
  kneeskirt: "Юбка-карандаш",
  jeans: "Джинсы",
  joggers: "Джоггеры",
  shorts: "Шорты",
  platform: "Обувь на платформе",
  cowboy: "Казаки",
  boots: "Ботинки",
  sneakers: "Кроссовки",
  heels: "Туфли на каблуках",
  hazmat: "Костюм химзащиты",
  corpo: "Корпоративный костюм",
  hospital: "Больничная одежда",
  diving: "Гидрокостюм",
  police: "Полицейская форма",
  prison: "Тюремная роба",
  trauma: "Форма «Травма Тим»",
};
export function garmentName(item) {
  if (item.archetype === "feet-formal") return "Туфли";
  return names[item.archetype.split("-")[1]] ?? "";
}

// Lead with signatures, then alternate silhouettes so the first page
// isn't a wall of colour variants sorted by internal catalogue ID.
const signatures = new Map([
  [couture, /jinguji/i],
  [office, /executive|corporate|suit|arasaka/i],
  [neon, /kimono|neon|mox\b|tyger claw/i],
  [rock, /samurai|johnny|silverhand/i],
  [barrio, /valentino|heywood/i],
  [work, /industrial|work|technician/i],
  [combat, /barghest|dogtown|militech/i],
  [coast, /pacifica|sport|beach/i],
  [dust, /aldecaldo|nomad/i],
  [street, /kabuki|street|urban/i],
]);
export function stockFor(id, items) {
  const signature = signatures.get(id);
  if (!signature) return [];
  const order = ["outerTorso", "innerTorso", "legs", "feet", "face", "head", "special"];
  const counts = new Map();
  return items
    .filter((it) => collectionOf(it) === id)
    .sort(
      (a, b) =>
        Number(signature.test(catalogTitle(b))) - Number(signature.test(catalogTitle(a))) ||
        order.indexOf(a.slot) - order.indexOf(b.slot),
    )
    .map((it) => {
      const rank = counts.get(it.archetype) || 0;
      counts.set(it.archetype, rank + 1);
      return { it, rank };
    })
    .sort((a, b) => a.rank - b.rank)
    .map((x) => x.it);
}
