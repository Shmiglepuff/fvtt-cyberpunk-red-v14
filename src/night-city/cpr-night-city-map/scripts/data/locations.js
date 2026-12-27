import { ANCHORS } from "./anchors.js";
/**
 * 101 starter Night City locations (Cyberpunk 2077, Phantom Liberty & Cyberpunk RED)
 * and 9 district titles calibrated to `assets/night-city-map.jpg` (2688x1512).
 */

export const STARTER_PINS_VERSION = 3;

export const DISTRICT_LABELS = Object.freeze([
  { id: "morro-rock", x: 520, y: 440, width: 320, fontSize: 28, color: "#38bdf8", en: "MORRO ROCK", ru: "МОРРО-РОК" },
  { id: "watson", x: 1185, y: 165, width: 340, fontSize: 34, color: "#fcee0a", en: "WATSON", ru: "УОТСОН" },
  { id: "city-center", x: 1170, y: 675, width: 340, fontSize: 32, color: "#00f0ff", en: "CITY CENTER", ru: "ЦЕНТР ГОРОДА" },
  { id: "westbrook", x: 1620, y: 465, width: 360, fontSize: 34, color: "#ff2a85", en: "WESTBROOK", ru: "УЭСТБРУК" },
  { id: "heywood", x: 1180, y: 970, width: 340, fontSize: 32, color: "#ff8c1a", en: "HEYWOOD", ru: "ХЕЙВУД" },
  { id: "santo-domingo", x: 1640, y: 1090, width: 420, fontSize: 30, color: "#c084fc", en: "SANTO DOMINGO", ru: "САНТО-ДОМИНГО" },
  { id: "pacifica", x: 925, y: 1215, width: 320, fontSize: 32, color: "#00ff9d", en: "PACIFICA", ru: "ПАСИФИКА" },
  { id: "dogtown", x: 1265, y: 1135, width: 280, fontSize: 28, color: "#ff003c", en: "DOGTOWN", ru: "ДОГ-ТАУН" },
  { id: "badlands", x: 2140, y: 345, width: 380, fontSize: 36, color: "#f59e0b", en: "BADLANDS", ru: "ПУСТОШИ" },
]);

const original = [
  // ==================== WATSON (14) ====================
  {
    id: "nc-afterlife",
    x: 1349,
    y: 491,
    category: "fixer",
    name: { en: "Afterlife", ru: "Посмертие (Afterlife)" },
    district: { en: "Watson — Little China", ru: "Уотсон — Маленький Китай" },
    notes: {
      en: "Legendary merc bar run by Rogue Amendiares. Fixer booths, top-tier contracts, and signature drinks named after fallen legends.",
      ru: "Легендарный бар наёмников под управлением Бестии Амендиарес. Кабинки фиксеров, смертельные заказы и коктейли в честь павших легенд.",
    },
  },
  {
    id: "nc-viks-clinic",
    x: 1258,
    y: 416,
    category: "ripperdoc",
    name: { en: "Viktor's Clinic & Misty's Esoterica", ru: "Клиника Виктора Вектора" },
    district: { en: "Watson — Little China", ru: "Уотсон — Маленький Китай" },
    notes: {
      en: "Trusted ripperdoc clinic tucked behind Misty's Esoterica. Clean Kiroshi optics and cyberware installs with zero corporate telemetry.",
      ru: "Надёжная клиника рипердока за эзотерической лавкой Мисти. Чистая установка оптики «Кироси» и хрома без корпоративной слежки.",
    },
  },
  {
    id: "nc-v-megabuilding-h10",
    x: 1305,
    y: 442,
    category: "safehouse",
    name: { en: "Megabuilding H10 (V's Apartment)", ru: "Мегабашня H10 (Квартира Ви)" },
    district: { en: "Watson — Little China", ru: "Уотсон — Маленький Китай" },
    notes: {
      en: "Colossal residential arcology housing armory stashes, weapon shop 2nd Amendment, and quick NCART metro access.",
      ru: "Гигантская жилая мегабашня с арсеналом, оружейным магазином «2-я поправка» и прямым выходом на станцию NCART.",
    },
  },
  {
    id: "nc-lizzies-bar",
    x: 1554,
    y: 386,
    category: "club",
    name: { en: "Lizzie's Bar (The Mox HQ)", ru: "Бар «Лиззис» (Штаб Шельм)" },
    district: { en: "Watson — Kabuki", ru: "Уотсон — Кабуки" },
    notes: {
      en: "Neon braindance club operated by The Mox. Neutral sanctuary with elite BD editing suites in the basement.",
      ru: "Неоновый брейнданс-клуб «Шельм». Безопасная нейтральная территория с подпольной студией монтажа брейндансов в подвале.",
    },
  },
  {
    id: "nc-regina-office",
    x: 1438,
    y: 355,
    category: "fixer",
    name: { en: "Regina Jones — Fixer Tower", ru: "Реджина Джонс — Офис фиксера" },
    district: { en: "Watson — Kabuki", ru: "Уотсон — Кабуки" },
    notes: {
      en: "Ex-media turned Watson fixer overseeing cyberpsycho containment, corporate leaks, and street investigations.",
      ru: "Бывшая журналистка, ставшая главным фиксером Уотсона. Контракты на киберпсихов, корпоративные утечки и уличные дела.",
    },
  },
  {
    id: "nc-kabuki-market",
    x: 1482,
    y: 418,
    category: "vendor",
    name: { en: "Kabuki Roundabout Market", ru: "Рынок Кабуки" },
    district: { en: "Watson — Kabuki", ru: "Уотсон — Кабуки" },
    notes: {
      en: "Labyrinthine multi-tier bazaar packed with netrunner quickhacks, black-market optics, melee blades, and XBD dealers.",
      ru: "Многоуровневый лабиринт-базар с нетраннерскими скриптами, подпольным хромом, клинками и торговцами XBD.",
    },
  },
  {
    id: "nc-judy-apt",
    x: 1512,
    y: 340,
    category: "safehouse",
    name: { en: "Judy Alvarez's Apartment", ru: "Квартира Джуди Альварес" },
    district: { en: "Watson — Kabuki", ru: "Уотсон — Кабуки" },
    notes: {
      en: "Top-floor techie & braindance virtuoso loft filled with diving rigs, custom neural decks, and Mox contacts.",
      ru: "Квартира виртуозного техника брейндансов с кастомными деками, водолазным снаряжением и связями среди «Шельм».",
    },
  },
  {
    id: "nc-cassius-ripper",
    x: 1355,
    y: 225,
    category: "ripperdoc",
    name: { en: "Cassius Ryder — Ripperdoc", ru: "Рипердок Кассиус Райдер" },
    district: { en: "Watson — Northside", ru: "Уотсон — Нортсайд" },
    notes: {
      en: "Veteran Northside ripperdoc specializing in smart-link tattoos, dermal plating, and patched-up mercs.",
      ru: "Опытный рипердок Нортсайда — смарт-линк татуировки, подкожная броня и экстренная штопка наёмников.",
    },
  },
  {
    id: "nc-robert-rainwater",
    x: 1425,
    y: 445,
    category: "ripperdoc",
    name: { en: "Dr. Chrome — Kabuki Clinic", ru: "Клиника «Доктор Хром»" },
    district: { en: "Watson — Kabuki", ru: "Уотсон — Кабуки" },
    notes: {
      en: "Busy Kabuki alley clinic stocked with reflex boosters, cyberdecks, and street-grade operating systems.",
      ru: "Оживлённая клиника в переулках Кабуки с бустерами рефлексов, кибердеками и боевыми ОС.",
    },
  },
  {
    id: "nc-totentanz",
    x: 1384,
    y: 129,
    category: "gang",
    name: { en: "Totentanz Club", ru: "Клуб «Тотентанц»" },
    district: { en: "Watson — Northside", ru: "Уотсон — Нортсайд" },
    notes: {
      en: "Maelstrom industrial rock stronghold in an abandoned factory. Heavy chrome, ear-splitting bass, zero NCPD presence.",
      ru: "Промзонная цитадель «Мальстрёма» в заброшенном цеху. Тяжёлый хром, оглушительный индастриал и полное отсутствие NCPD.",
    },
  },
  {
    id: "nc-all-foods",
    x: 1262,
    y: 168,
    category: "gang",
    name: { en: "All Foods Plant (Maelstrom)", ru: "Завод All Foods (База Мальстрёма)" },
    district: { en: "Watson — Northside", ru: "Уотсон — Нортсайд" },
    notes: {
      en: "Fortified synth-meat processing complex seized by Maelstrom. Stolen Militech drones, laser tripmines, and heavy turrets.",
      ru: "Укреплённый завод синтетического мяса под контролем «Мальстрёма». Украденные дроны Милитеха, мины и турели.",
    },
  },
  {
    id: "nc-konpeki-plaza",
    x: 1089,
    y: 249,
    category: "corp",
    name: { en: "Konpeki Plaza & Arasaka Waterfront", ru: "Компэки Плаза и доки Арасаки" },
    district: { en: "Watson — Arasaka Waterfront", ru: "Уотсон — Набережная Арасаки" },
    notes: {
      en: "Ultra-luxury Arasaka hotel and restricted shipping piers. Biometric checkpoints, AV security, and lethal Black ICE.",
      ru: "Роскошный отель и закрытые причалы Арасаки. Биометрия, патрули дронов, ави охраны и смертельный Чёрный Лёд.",
    },
  },
  {
    id: "nc-northside-apt",
    x: 1318,
    y: 195,
    category: "safehouse",
    name: { en: "Northside Motel Safehouse", ru: "Мотель «Нортсайд» (Убежище)" },
    district: { en: "Watson — Northside", ru: "Уотсон — Нортсайд" },
    notes: {
      en: "Low-profile concrete motel room off the industrial highway. Ideal for laying low after a loud Watson gig.",
      ru: "Неприметный номер в промзонном мотеле — идеальное место, чтобы залечь на дно после шумного дела в Уотсоне.",
    },
  },
  {
    id: "nc-toms-diner",
    x: 1222,
    y: 465,
    category: "club",
    name: { en: "Tom's Diner", ru: "Закусочная Тома (Tom's Diner)" },
    district: { en: "Watson — Little China", ru: "Уотсон — Маленький Китай" },
    notes: {
      en: "24/7 neon synth-coffee diner overlooking Megabuilding H10. Quiet booths favored for discreet handoffs.",
      ru: "Круглосуточная закусочная с синтетическим кофе у Мегабашни H10. Тихие столики для конспиративных встреч.",
    },
  },

  // ==================== CITY CENTER (10) ====================
  {
    id: "nc-arasaka-tower",
    x: 1333,
    y: 779,
    category: "corp",
    name: { en: "Arasaka Tower", ru: "Башня Арасаки" },
    district: { en: "City Center — Corpo Plaza", ru: "Центр города — Корпо-Плаза" },
    notes: {
      en: "Monolithic Arasaka megacorp citadel dominating Corpo Plaza. Restricted airspace, elite counter-intel, and Mikoshi vaults below.",
      ru: "Монолитная цитадель Арасаки в сердце Корпо-Плаза. Закрытое небо, элитная контрразведка и подземные серверы Микоси.",
    },
  },
  {
    id: "nc-memorial-park",
    x: 1315,
    y: 742,
    category: "landmark",
    name: { en: "Corpo Plaza Memorial Park", ru: "Мемориальный парк Корпо-Плаза" },
    district: { en: "City Center — Corpo Plaza", ru: "Центр города — Корпо-Плаза" },
    notes: {
      en: "Holographic koi pond and glass memorial honoring the 2023 AHQ bombing at the center of the corporate ring.",
      ru: "Голографические карпы и стеклянный мемориал трагедии 2023 года в центре транспортного кольца Корпо-Плаза.",
    },
  },
  {
    id: "nc-night-corp",
    x: 1204,
    y: 688,
    category: "corp",
    name: { en: "Militech & Night Corp Plaza", ru: "Штаб Милитех и Найт Корп" },
    district: { en: "City Center — Downtown", ru: "Центр города — Даунтаун" },
    notes: {
      en: "Fortified glass towers housing Militech North America command, Night Corp AI divisions, and municipal executives.",
      ru: "Небоскрёбы командования Милитеха и Найт Корп — центр корпоративного шпионажа и городских контрактов.",
    },
  },
  {
    id: "nc-kang-tao",
    x: 1268,
    y: 648,
    category: "corp",
    name: { en: "Kang Tao Regional HQ", ru: "Офис корпорации Kang Tao" },
    district: { en: "City Center — Downtown", ru: "Центр города — Даунтаун" },
    notes: {
      en: "Smart-weapons arms manufacturer tower guarded by autonomous hunter-killer drones and precision tactical teams.",
      ru: "Башня производителя умного оружия под охраной боевых дронов и элитных тактических групп.",
    },
  },
  {
    id: "nc-trauma-hub",
    x: 1446,
    y: 733,
    category: "ripperdoc",
    name: { en: "Trauma Team International Hub", ru: "Центр Trauma Team International" },
    district: { en: "City Center", ru: "Центр города" },
    notes: {
      en: "Armored AV-4 medevac rooftop pads and Platinum-tier emergency trauma surgery bay.",
      ru: "Площадки быстрого взлёта бронированных ави AV-4 и экстренная хирургия для владельцев платинового полиса.",
    },
  },
  {
    id: "nc-dino-dinovic",
    x: 1175,
    y: 765,
    category: "fixer",
    name: { en: "Electric Orgasm (Fixer Dino Dinovic)", ru: "Бар Дино Диновича (Фиксер)" },
    district: { en: "City Center — Downtown", ru: "Центр города — Даунтаун" },
    notes: {
      en: "Downtown rockerboy bar where fixer Dino Dinovic brokers corporate sabotage, data heists, and executive extractions.",
      ru: "Рок-бар в Даунтауне, где фиксер Дино Динович раздаёт заказы на корпоративный саботаж и кражу данных.",
    },
  },
  {
    id: "nc-jinguji",
    x: 1240,
    y: 815,
    category: "vendor",
    name: { en: "Jinguji Luxury Boutique", ru: "Бутик Jinguji (Люкс)" },
    district: { en: "City Center — Downtown", ru: "Центр города — Даунтаун" },
    notes: {
      en: "High-fashion executive armorweave boutique favored by Night City's corporate elite (and occasional MaxTac raids).",
      ru: "Элитный бутик бронированной дизайнерской одежды для корпоративной верхушки (и частая цель выездов Макс-Так).",
    },
  },
  {
    id: "nc-corp-plaza-apt",
    x: 1376,
    y: 718,
    category: "safehouse",
    name: { en: "Corpo Plaza Executive Apartment", ru: "Апартаменты на Корпо-Плаза" },
    district: { en: "City Center — Corpo Plaza", ru: "Центр города — Корпо-Плаза" },
    notes: {
      en: "High-rise glass suite with espresso bar, biometric security door, and panoramic views of Arasaka Tower.",
      ru: "Элитная высотная квартира с биометрическим замком и панорамным видом на небоскрёбы Корпо-Плаза.",
    },
  },
  {
    id: "nc-nina-kraviz",
    x: 1150,
    y: 712,
    category: "ripperdoc",
    name: { en: "Downtown Cyberware Clinic", ru: "Клиника хрома Даунтауна" },
    district: { en: "City Center — Downtown", ru: "Центр города — Даунтаун" },
    notes: {
      en: "High-end Downtown ripperdoc offering military-grade Sandevistan, optical camo, and executive neuralware.",
      ru: "Премиальный рипердок Даунтауна: военные Сандевистаны, оптический камуфляж и элитные нейропроцессоры.",
    },
  },
  {
    id: "nc-riot-club",
    x: 1410,
    y: 642,
    category: "club",
    name: { en: "Club Riot", ru: "Ночной клуб «Riot»" },
    district: { en: "City Center — Downtown", ru: "Центр города — Даунтаун" },
    notes: {
      en: "Pulsing electronic nightclub packed with rockerboys, media fixers, and off-duty corpo thrill-seekers.",
      ru: "Громкий электронный клуб, где отдыхают рокербои, медиа-агенты и скучающие корпо.",
    },
  },

  // ==================== WESTBROOK (10) ====================
  {
    id: "nc-clouds",
    x: 1591,
    y: 597,
    category: "club",
    name: { en: "Clouds (Megabuilding H8)", ru: "Клуб «Облака» (Мегабашня H8)" },
    district: { en: "Westbrook — Japantown", ru: "Уэстбрук — Джапан-таун" },
    notes: {
      en: "Tyger Claws behavioral-chip dollhouse towering above Japantown's glowing neon markets.",
      ru: "Кукольный дом «Когтей Тигра» на верхних этажах Мегабашни H8 над неоновыми кварталами Джапан-тауна.",
    },
  },
  {
    id: "nc-wakako-parlor",
    x: 1546,
    y: 723,
    category: "fixer",
    name: { en: "Wakako's Pachinko Parlor", ru: "Зал патинко Вакако Окады" },
    district: { en: "Westbrook — Jig-Jig Street", ru: "Уэстбрук — Джиг-Джиг стрит" },
    notes: {
      en: "Headquarters of veteran Westbrook fixer Wakako Okada with deep ties to the Tyger Claws.",
      ru: "Штаб-квартира влиятельного фиксера Вакако Окады у входа на Джиг-Джиг стрит — прямая связь с «Когтями Тигра».",
    },
  },
  {
    id: "nc-jig-jig-street",
    x: 1576,
    y: 684,
    category: "ripperdoc",
    name: { en: "Jig-Jig Street & Fingers' Clinic", ru: "Джиг-Джиг стрит и клиника Фингерса" },
    district: { en: "Westbrook — Japantown", ru: "Уотсон / Джапан-таун" },
    notes: {
      en: "Neon-drenched pleasure alley filled with black-market joytoys, shady ripperdocs, and rare cyberware.",
      ru: "Залитый неоном переулок развлечений, подпольного хрома и сомнительной клиники рипердока Фингерса.",
    },
  },
  {
    id: "nc-japantown-apt",
    x: 1628,
    y: 650,
    category: "safehouse",
    name: { en: "Japantown Apartment", ru: "Квартира в Джапан-тауне" },
    district: { en: "Westbrook — Japantown", ru: "Уэстбрук — Джапан-таун" },
    notes: {
      en: "Cozy vinyl-and-neon apartment nestled above Cherry Blossom Market with acoustic guitar and incense.",
      ru: "Уютная квартира с винилом и видом на неоновый рынок Сакуры — тихая база в центре Джапан-тауна.",
    },
  },
  {
    id: "nc-japantown-shrine",
    x: 1665,
    y: 578,
    category: "landmark",
    name: { en: "Japantown Shinto Shrine", ru: "Синтоистский храм Джапан-тауна" },
    district: { en: "Westbrook — Japantown", ru: "Уэстбрук — Джапан-таун" },
    notes: {
      en: "Tranquil hillside torii gates overlooking the megacity haze — frequent neutral ground for yakuza-style parleys.",
      ru: "Тихие ворота тории на склоне холма над смогом мегаполиса — место закрытых переговоров и встреч.",
    },
  },
  {
    id: "nc-dark-matter",
    x: 1640,
    y: 735,
    category: "club",
    name: { en: "Dark Matter Club", ru: "Клуб «Тёмная материя»" },
    district: { en: "Westbrook — Japantown", ru: "Уэстбрук — Джапан-таун" },
    notes: {
      en: "Sky-high VIP lounge and rooftop concert venue frequented by Us Cracks, Kerry Eurodyne, and record execs.",
      ru: "Высотный VIP-лаунж и концертная площадка, где собираются поп-звёзды, продюсеры и богатая публика.",
    },
  },
  {
    id: "nc-charter-hill-ripper",
    x: 1718,
    y: 768,
    category: "ripperdoc",
    name: { en: "Charter Hill Luxury Clinic", ru: "Элитная клиника Чартер-Хилл" },
    district: { en: "Westbrook — Charter Hill", ru: "Уэстбрук — Чартер-Хилл" },
    notes: {
      en: "Sterile white-marble ripperdoc suite stocking high-end neural implants and custom cosmetic chrome.",
      ru: "Стерильная клиника высокого класса: элитные нейроимпланты, эстетический хром и передовая биотехника.",
    },
  },
  {
    id: "nc-north-oak",
    x: 1849,
    y: 537,
    category: "landmark",
    name: { en: "North Oak Estates", ru: "Особняки Норт-Оук" },
    district: { en: "Westbrook — North Oak", ru: "Уэстбрук — Норт-Оук" },
    notes: {
      en: "Gated hillside mansions guarded by private drones for Night City's wealthiest execs and celebrities.",
      ru: "Охраняемые виллы на зелёных холмах для самых богатых корпоратов и знаменитостей Найт-Сити.",
    },
  },
  {
    id: "nc-kerry-villa",
    x: 1892,
    y: 488,
    category: "landmark",
    name: { en: "Kerry Eurodyne's Villa", ru: "Вилла Керри Евродина" },
    district: { en: "Westbrook — North Oak", ru: "Уэстбрук — Норт-Оук" },
    notes: {
      en: "Clifftop rockstar mansion with infinity pool, recording studio, and Samurai memorabilia.",
      ru: "Особняк легенды группы Samurai на вершине холма с бассейном, студией звукозаписи и шикарным видом на город.",
    },
  },
  {
    id: "nc-columbarium",
    x: 1792,
    y: 622,
    category: "landmark",
    name: { en: "Night City Columbarium", ru: "Колумбарий Найт-Сити" },
    district: { en: "Westbrook — North Oak", ru: "Уэстбрук — Норт-Оук" },
    notes: {
      en: "Monumental marble memorial walls holding the niches of Night City's fallen legends and edgerunners.",
      ru: "Монументальный мраморный мемориал с нишами павших легенд и бегущих по краю Найт-Сити.",
    },
  },

  // ==================== HEYWOOD (9) ====================
  {
    id: "nc-el-coyote",
    x: 1277,
    y: 960,
    category: "club",
    name: { en: "El Coyote Cojo", ru: "Бар «Эль Койоте Кохо»" },
    district: { en: "Heywood — The Glen", ru: "Хейвуд — Глен" },
    notes: {
      en: "Beloved neighborhood bar run by Mama Welles. Respected by the Valentinos, serving strong tequila and street rumors.",
      ru: "Душевный бар Мамы Уэллс в Глене, уважаемый «Валентино». Крепкая текила, верные друзья и новости улиц.",
    },
  },
  {
    id: "nc-embers",
    x: 1430,
    y: 945,
    category: "landmark",
    name: { en: "Embers Restaurant", ru: "Ресторан «Угли» (Embers)" },
    district: { en: "Heywood — Vista Del Rey", ru: "Хейвуд — Виста-дель-Рей" },
    notes: {
      en: "Exclusive candlelit tower restaurant favored for clandestine high-stakes corporate negotiations.",
      ru: "Закрытый элитный ресторан с живым роялем — излюбленное место тайных переговоров корпоративной верхушки.",
    },
  },
  {
    id: "nc-delamain-hq",
    x: 1511,
    y: 1036,
    category: "transit",
    name: { en: "Delamain HQ", ru: "Штаб-квартира «Деламейн»" },
    district: { en: "Heywood — Vista Del Rey", ru: "Хейвуд — Виста-дель-Рей" },
    notes: {
      en: "Automated armored combat-cab dispatch depot and self-maintaining AI server core.",
      ru: "Автоматизированный гараж бронированных боевых такси и защищённое серверное ядро ИИ Деламейн.",
    },
  },
  {
    id: "nc-padre-church",
    x: 1222,
    y: 1018,
    category: "fixer",
    name: { en: "Sebastian 'Padre' Ibarra", ru: "Падре — Фиксер Хейвуда" },
    district: { en: "Heywood — The Glen", ru: "Хейвуд — Глен" },
    notes: {
      en: "Quiet street sanctuary of Heywood's most respected fixer. Deep roots across Valentinos turf and NCPD corruption.",
      ru: "Тихое пристанище самого уважаемого фиксера Хейвуда. Знает всё о делах «Валентино» и грязных секретах района.",
    },
  },
  {
    id: "nc-glen-apt",
    x: 1328,
    y: 1005,
    category: "safehouse",
    name: { en: "The Glen Loft Apartment", ru: "Лофт в Глене" },
    district: { en: "Heywood — The Glen", ru: "Хейвуд — Глен" },
    notes: {
      en: "Spacious two-story brick-and-glass loft featuring a private pool table, library wall, and secure elevator.",
      ru: "Просторный двухэтажный лофт с бильярдом, библиотекой и отдельным защищённым лифтом.",
    },
  },
  {
    id: "nc-reconciliation-park",
    x: 1365,
    y: 922,
    category: "landmark",
    name: { en: "Reconciliation Park", ru: "Парк Примирения" },
    district: { en: "Heywood — The Glen", ru: "Хейвуд — Глен" },
    notes: {
      en: "Rare patch of real green trees and ponds squeezed beneath towering corporate billboards.",
      ru: "Редкий островок живых деревьев и прудов среди бетона и гигантских рекламных экранов.",
    },
  },
  {
    id: "nc-wellsprings-ripper",
    x: 1148,
    y: 978,
    category: "ripperdoc",
    name: { en: "Wellsprings Ripperdoc", ru: "Рипердок Уэллспрингс" },
    district: { en: "Heywood — Wellsprings", ru: "Хейвуд — Уэллспрингс" },
    notes: {
      en: "Waterfront clinic specializing in cyberarms, Gorilla Arms hydraulics, and reinforced skeletal frames.",
      ru: "Прибрежная клиника, специализирующаяся на боевых киберруках, руках гориллы и усилении скелета.",
    },
  },
  {
    id: "nc-dickys-twister",
    x: 1202,
    y: 928,
    category: "gang",
    name: { en: "Dicky Twister (Valentinos)", ru: "Клуб «Дики Твистер» (Валентино)" },
    district: { en: "Heywood — The Glen", ru: "Хейвуд — Глен" },
    notes: {
      en: "Flashy gold-and-neon club patrolled by armed Valentinos enforcers. Back offices hold lucrative ledger servers.",
      ru: "Яркий неоновый клуб под охраной «Валентино» — в подсобках хранятся ценные данные и чёрная бухгалтерия.",
    },
  },
  {
    id: "nc-ncpd-heywood",
    x: 1385,
    y: 1048,
    category: "corp",
    name: { en: "City Hall & NCPD Precinct", ru: "Мэрия и участок NCPD" },
    district: { en: "Heywood — The Glen", ru: "Хейвуд — Глен" },
    notes: {
      en: "Heavily armored municipal complex, NCPD dispatch center, and detention holding cells.",
      ru: "Бронированный комплекс городских властей, центральный диспетчерский пункт NCPD и камеры содержания.",
    },
  },

  // ==================== SANTO DOMINGO (6) ====================
  {
    id: "nc-arroyo-market",
    x: 1788,
    y: 1021,
    category: "vendor",
    name: { en: "Arroyo Industrial Night Market", ru: "Ночной рынок Арройо" },
    district: { en: "Santo Domingo — Arroyo", ru: "Санто-Доминго — Арройо" },
    notes: {
      en: "Gritty factory-district market for heavy weapons, armored vehicles, surplus ammo, and tech mods.",
      ru: "Промзонный ночной рынок тяжёлого вооружения, бронированных тачек, боеприпасов и оружейных модулей.",
    },
  },
  {
    id: "nc-el-capitan",
    x: 1910,
    y: 985,
    category: "fixer",
    name: { en: "Muamar 'El Capitan' Reyes", ru: "Эль Капитан — Фиксер Санто-Доминго" },
    district: { en: "Santo Domingo — Dam Overlook", ru: "Санто-Доминго — Смотровая дамбы" },
    notes: {
      en: "Roadside perch of fixer El Capitan overlooking the dam. Best source in Night City for hot rides and industrial heists.",
      ru: "Смотровая у дамбы, где работает фиксер Муамар Рейес. Лучшие контракты на угон авто и налёты на заводы.",
    },
  },
  {
    id: "nc-red-dirt",
    x: 1648,
    y: 1068,
    category: "club",
    name: { en: "Red Dirt Bar", ru: "Бар «Красная пыль» (Red Dirt)" },
    district: { en: "Santo Domingo — Arroyo", ru: "Санто-Доминго — Арройо" },
    notes: {
      en: "Historic punk-rock dive bar where Johnny Silverhand and Samurai played early underground gigs.",
      ru: "Легендарный панк-рок бар, в котором в молодости выступали Джонни Сильверхенд и группа Samurai.",
    },
  },
  {
    id: "nc-petrochem-plant",
    x: 1695,
    y: 1135,
    category: "corp",
    name: { en: "Petrochem Power & CHOOH2 Plant", ru: "Завод Petrochem (CHOOH2)" },
    district: { en: "Santo Domingo — Arroyo", ru: "Санто-Доминго — Арройо" },
    notes: {
      en: "Massive CHOOH2 fuel refinery and power substation guarded by corporate patrols and automated turrets.",
      ru: "Огромный завод топлива CHOOH2 и электростанция под охраной корпоративных патрулей и автоматических турелей.",
    },
  },
  {
    id: "nc-6th-street-hq",
    x: 1835,
    y: 1185,
    category: "gang",
    name: { en: "6th Street Stronghold", ru: "Штаб банды «6-я улица»" },
    district: { en: "Santo Domingo — Rancho Coronado", ru: "Санто-Доминго — Ранчо Коронадо" },
    notes: {
      en: "Suburban militia compound controlled by armed 6th Street veterans. Rooftop shooting ranges and stockpiled rifles.",
      ru: "Укреплённый квартал милитаристской банды «6-я улица». Тиры на крышах, патрули и склады стрелкового оружия.",
    },
  },
  {
    id: "nc-rancho-ripper",
    x: 1760,
    y: 1245,
    category: "ripperdoc",
    name: { en: "Octavio's Clinic (Rancho Coronado)", ru: "Клиника Октавио (Ранчо Коронадо)" },
    district: { en: "Santo Domingo — Rancho Coronado", ru: "Санто-Доминго — Ранчо Коронадо" },
    notes: {
      en: "No-questions-asked suburban ripperdoc carrying heavy subdermal armor and combat boosters.",
      ru: "Рипердок без лишних вопросов: тяжёлая подкожная броня, боевые стимуляторы и ремонт имплантов.",
    },
  },

  // ==================== PACIFICA (4) ====================
  {
    id: "nc-gim",
    x: 1134,
    y: 1293,
    category: "gang",
    name: { en: "Grand Imperial Mall (GIM)", ru: "ТЦ «Гранд Империал»" },
    district: { en: "Pacifica — Coastview", ru: "Пасифика — Берег" },
    notes: {
      en: "Abandoned seaside megamall contested by the Animals muscle gang, NetWatch vans, and Voodoo Boys netrunners.",
      ru: "Заброшенный мегамолл у океана — арена столкновений «Животных», агентов Сетевого Дозора и «Вудуистов».",
    },
  },
  {
    id: "nc-batty-hotel",
    x: 1072,
    y: 1345,
    category: "gang",
    name: { en: "Batty's Hotel (Voodoo Boys)", ru: "Отель «Бэттис» (Вудуисты)" },
    district: { en: "Pacifica — Coastview", ru: "Пасифика — Берег" },
    notes: {
      en: "Crumbling seaside hotel housing Voodoo Boys netrunning rigs and direct ice-bath links toward the Blackwall.",
      ru: "Полуразрушенный отель с нетраннерскими креслами «Вудуистов» и серверами на границе Чёрного заслона.",
    },
  },
  {
    id: "nc-pacifica-chapel",
    x: 1182,
    y: 1358,
    category: "landmark",
    name: { en: "Pacifica Chapel", ru: "Часовня Пасифики" },
    district: { en: "Pacifica — Coastview", ru: "Пасифика — Берег" },
    notes: {
      en: "Candlelit community chapel hiding a subterranean Voodoo Boys subnet crypt beneath its floor.",
      ru: "Общинная часовня со свечами, под полом которой скрыта подземная серверная крипта нетраннеров.",
    },
  },
  {
    id: "nc-pacifica-pier",
    x: 995,
    y: 1278,
    category: "landmark",
    name: { en: "Pacifica Pier & Rollercoaster", ru: "Пирс и аттракционы Пасифики" },
    district: { en: "Pacifica — West Wind Estate", ru: "Пасифика — Уэст-Уинд" },
    notes: {
      en: "Rusted oceanside rollercoaster and abandoned resort piers overlooking Del Coronado Bay.",
      ru: "Ржавые американские горки и заброшенные курортные причалы над волнами залива Дель-Коронадо.",
    },
  },

  // ==================== DOGTOWN (5) ====================
  {
    id: "nc-dogtown-stadium",
    x: 1398,
    y: 1228,
    category: "vendor",
    name: { en: "EBM Petrochem Stadium Market", ru: "Стадион EBM — Чёрный рынок" },
    district: { en: "Dogtown Combat Zone", ru: "Дог-Таун — Боевая зона" },
    notes: {
      en: "Underground black-chrome bazaar inside the ruined stadium. Rare iconic weapons, illegal cyberware, and Militech relics.",
      ru: "Крупнейший подпольный рынок хрома внутри разрушенного стадиона: редкие прототипы, боевой хром и трофеи Милитеха.",
    },
  },
  {
    id: "nc-black-sapphire",
    x: 1332,
    y: 1255,
    category: "gig",
    name: { en: "Black Sapphire Tower (Barghest)", ru: "Башня «Чёрный сапфир»" },
    district: { en: "Dogtown Combat Zone", ru: "Дог-Таун — Боевая зона" },
    notes: {
      en: "Kurt Hansen's fortified high-roller skyscraper casino & Barghest command spire towering over Dogtown.",
      ru: "Укреплённая башня-казино Курта Хансена и командный шпиль военизированной группировки «Баргест».",
    },
  },
  {
    id: "nc-heavy-hearts",
    x: 1445,
    y: 1285,
    category: "fixer",
    name: { en: "Heavy Hearts Club (Mr. Hands)", ru: "Клуб «Тяжёлые сердца» (Мистер Хэндс)" },
    district: { en: "Dogtown Combat Zone", ru: "Дог-Таун — Боевая зона" },
    notes: {
      en: "Glass-pyramid VIP lounge housing the private parlor of Dogtown's shadowy kingmaker fixer, Mr. Hands.",
      ru: "Стеклянная пирамида VIP-клуба, где в закрытой ложе ведёт свои политические игры фиксер Мистер Хэндс.",
    },
  },
  {
    id: "nc-moth-bar",
    x: 1365,
    y: 1320,
    category: "safehouse",
    name: { en: "The Moth Bar (FIA Safehouse)", ru: "Бар «Мотылёк» (Убежище ФРУ)" },
    district: { en: "Dogtown Combat Zone", ru: "Дог-Таун — Боевая зона" },
    notes: {
      en: "Quiet back-alley bar run by Alex with a hidden encrypted FIA surveillance & briefing room downstairs.",
      ru: "Тихий бар Алекс со скрытой зашифрованной штаб-квартирой разведчиков ФРУ и Соломона Рида.",
    },
  },
  {
    id: "nc-dogtown-gate",
    x: 1318,
    y: 1175,
    category: "gang",
    name: { en: "Dogtown Security Checkpoint", ru: "КПП и стена Дог-Тауна" },
    district: { en: "Dogtown Border", ru: "Граница Дог-Тауна" },
    notes: {
      en: "Armored concrete blast walls, heavy Barghest mechs, scanners, and smuggling tunnels into the Combat Zone.",
      ru: "Бетонная стена, тяжёлые мехи «Баргеста», сканеры на КПП и тайные туннели контрабандистов.",
    },
  },

  // ==================== MORRO ROCK (2) ====================
  {
    id: "nc-morro-spaceport",
    x: 659,
    y: 635,
    category: "transit",
    name: { en: "NCX — Morro Rock Spaceport", ru: "Космопорт Морро-Рок (NCX)" },
    district: { en: "Morro Rock Island", ru: "Остров Морро-Рок" },
    notes: {
      en: "Orbital Air island launchpad serving Crystal Palace & Tycho lunar shuttles. Extreme customs & NUSA black-ops risk.",
      ru: "Островной космопорт Orbital Air с рейсами на Хрустальный дворец и Луну. Жёсткий контроль и риск спецопераций.",
    },
  },
  {
    id: "nc-morro-bridge",
    x: 955,
    y: 685,
    category: "transit",
    name: { en: "Morro Rock Suspension Bridge", ru: "Вантовый мост Морро-Рок" },
    district: { en: "Del Coronado Bay", ru: "Залив Дель-Коронадо" },
    notes: {
      en: "Single fortified highway & maglev causeway linking Night City Center to the orbital launch island.",
      ru: "Единственная укреплённая магистраль и монорельс, соединяющие Центр города с островом космопорта.",
    },
  },

  // ==================== BADLANDS (5) ====================
  {
    id: "nc-sunset-motel",
    x: 2298,
    y: 930,
    category: "safehouse",
    name: { en: "Sunset Motel", ru: "Мотель «Сансет»" },
    district: { en: "Eastern Badlands", ru: "Восточные Пустоши" },
    notes: {
      en: "Neon desert roadside motel & mechanic stop favored by nomads, smugglers, and off-grid extractions.",
      ru: "Придорожный неоновый мотель в пустыне — точка встреч кочевников, контрабандистов и эвакуации за город.",
    },
  },
  {
    id: "nc-dakota-garage",
    x: 2185,
    y: 815,
    category: "fixer",
    name: { en: "Dakota Smith's Garage", ru: "Гараж Дакоты Смит (Фиксер)" },
    district: { en: "Badlands — Rocky Ridge", ru: "Пустоши — Роки-Ридж" },
    notes: {
      en: "Nomad fixer Dakota Smith's fortified desert repair shop brokering convoy escorts, Militech ambushes, and border runs.",
      ru: "Укреплённая мастерская фиксера Пустошей Дакоты Смит: сопровождение конвоев, рейды и прорывы через границу.",
    },
  },
  {
    id: "nc-aldecaldos-camp",
    x: 2385,
    y: 765,
    category: "safehouse",
    name: { en: "Aldecaldos Nomad Camp", ru: "Лагерь клана Альдекальдо" },
    district: { en: "Eastern Badlands", ru: "Восточные Пустоши" },
    notes: {
      en: "Mobile nomad encampment equipped with Basilisk panzer tech, ripperdoc trailer, and loyal family scouts.",
      ru: "Кочевой лагерь «Альдекальдо» с бронетехникой, полевым рипердоком, техниками и верными разведчиками.",
    },
  },
  {
    id: "nc-oil-fields",
    x: 1695,
    y: 195,
    category: "landmark",
    name: { en: "Northern Oil Fields", ru: "Нефтяные поля (Север)" },
    district: { en: "Northern Badlands", ru: "Северные Пустоши" },
    notes: {
      en: "Toxic black-sludge wasteland dotted with rusting pumpjacks and unmarked shallow graves outside NCPD jurisdiction.",
      ru: "Токсичная пустошь с ржавыми нефтекачками и безымянными могилами вне зоны досягаемости NCPD.",
    },
  },
  {
    id: "nc-biotechnica-flats",
    x: 1580,
    y: 1425,
    category: "corp",
    name: { en: "Biotechnica Protein Flats", ru: "Фермы Биотехники" },
    district: { en: "Southern Badlands", ru: "Южные Пустоши" },
    notes: {
      en: "Miles of glowing CHOOH2 grain & synthetic protein greenhouses patrolled by corporate security drones.",
      ru: "Бескрайние подсвеченные теплицы синтетического протеина и зерна CHOOH2 под охраной дронов Биотехники.",
    },
  },

  // ==================== CANONICAL GIGS & QUESTS (+11) ====================
  {
    id: "nc-gig-dorsett",
    x: 1505,
    y: 515,
    category: "gig",
    name: { en: "Sandra Dorsett Rescue (Scav Haunt)", ru: "Спасение Сандры Дорсетт (Логово мусорщиков)" },
    district: { en: "Watson — Kabuki Border", ru: "Уотсон — Кабуки" },
    notes: {
      en: "Notorious Scavenger ice-bath chop-shop apartment where Trauma Team Platinum clients vanish without a signal.",
      ru: "Известная квартира-разделочная мусорщиков с ледяными ваннами, где пропадают клиенты с платиновым полисом «Травма Тим».",
    },
  },
  {
    id: "nc-gig-ebunike",
    x: 1065,
    y: 175,
    category: "gig",
    name: { en: "Ebunike Cargo Ship Docks", ru: "Доки сухогруза «Эбунике»" },
    district: { en: "Watson — Northside", ru: "Уотсон — Нортсайд" },
    notes: {
      en: "Heavily guarded Maelstrom & Arasaka freighter berth tied to Adam Smasher, Jeremiah Grayson, and hidden cyber-cargo.",
      ru: "Охраняемый причал сухогруза, связанный с Адамом Смэшером, Джеремайей Грейсоном и контрабандой Арасаки.",
    },
  },
  {
    id: "nc-gig-no-tell-motel",
    x: 1498,
    y: 282,
    category: "gig",
    name: { en: "No-Tell Motel (Heist Debrief)", ru: "Мотель «No-Tell» (Точка сделки)" },
    district: { en: "Watson — Kabuki", ru: "Уотсон — Кабуки" },
    notes: {
      en: "Cash-only hourly motel where Dex DeShawn, corporate turncoats, and burned edgerunners hold clandestine meets.",
      ru: "Анонимный мотель без камер, где Декстер ДеШон, беглые корпы и наёмники проводят тайные встречи после дел.",
    },
  },
  {
    id: "nc-gig-jotaro",
    x: 1455,
    y: 392,
    category: "gig",
    name: { en: "Ho-Oh Club (Gig: Monster Hunt)", ru: "Клуб «Хо-О» (Заказ: Джотаро Шобо)" },
    district: { en: "Watson — Kabuki", ru: "Уотсон — Кабуки" },
    notes: {
      en: "Tyger Claws VIP den and illegal XBD recording lounge guarded by elite street samurai.",
      ru: "VIP-притон «Тигриных когтей» и подпольная студия XBD под охраной элитных уличных самураев.",
    },
  },
  {
    id: "nc-gig-arasaka-industrial",
    x: 1665,
    y: 965,
    category: "gig",
    name: { en: "Arasaka Industrial Park", ru: "Промпарк Арасаки (Платформы парада)" },
    district: { en: "Santo Domingo — Arroyo", ru: "Санто-Доминго — Арройо" },
    notes: {
      en: "Fortified corporate warehouse complex housing holographic parade floats, mechs, and strict perimeter security.",
      ru: "Укреплённый складской комплекс Арасаки с голографическими платформами парада, мехами и усиленной охраной.",
    },
  },
  {
    id: "nc-gig-paralez",
    x: 1698,
    y: 705,
    category: "gig",
    name: { en: "Peralez Penthouse (Dream On)", ru: "Пентхаус Пералесов (Дело «Сны наяву»)" },
    district: { en: "Westbrook — Charter Hill", ru: "Уэстбрук — Чартер-Хилл" },
    notes: {
      en: "High-security luxury residence wired with hidden neural-conditioning transmitters and covert SSI surveillance.",
      ru: "Охраняемый пентхаус кандидата в мэры со скрытыми ретрансляторами нейро-коррекции и тайной слежкой.",
    },
  },
  {
    id: "nc-gig-sinnerman",
    x: 1682,
    y: 822,
    category: "gig",
    name: { en: "Fourth Wall Studios (Sinnerman)", ru: "Студия «Четвёртая стена» (Квест «Страсти»)" },
    district: { en: "Westbrook — Charter Hill", ru: "Уэстбрук — Чартер-Хилл" },
    notes: {
      en: "Premier Night City braindance production studio filming controversial high-budget sensory scrolls.",
      ru: "Крупнейшая студия брейндансов Найт-Сити, снимающая скандальные высокобюджетные сенсорные записи.",
    },
  },
  {
    id: "nc-gig-landfill",
    x: 2060,
    y: 1085,
    category: "gig",
    name: { en: "Night City Landfill (Bartmoss Freezer)", ru: "Свалка Найт-Сити (Тайник Бартмосса)" },
    district: { en: "Badlands — Junkyard", ru: "Пустоши — Свалка" },
    notes: {
      en: "Endless mountains of e-waste hiding Rache Bartmoss's cryo-fridge, old Net cyberdecks, and unmarked bodies.",
      ru: "Горы электронного мусора, среди которых скрыты криокамера Рэйче Бартмосса, старые деки и следы предательств.",
    },
  },
  {
    id: "nc-gig-space-force-one",
    x: 1352,
    y: 1218,
    category: "gig",
    name: { en: "Space Force One Crash Site", ru: "Крушение «Борта №1» (Дог-Таун)" },
    district: { en: "Dogtown Combat Zone", ru: "Дог-Таун — Боевая зона" },
    notes: {
      en: "Smoldering wreckage of President Myers's orbital shuttle surrounded by Barghest patrols and scavengers.",
      ru: "Обломки орбитального шаттла президента НСША Майерс в окружении патрулей «Баргеста» и мародёров.",
    },
  },
  {
    id: "nc-gig-cynosure",
    x: 1468,
    y: 1345,
    category: "gig",
    name: { en: "Militech Cynosure Bunker", ru: "Подземный комплекс «Циносура»" },
    district: { en: "Dogtown Combat Zone", ru: "Дог-Таун — Боевая зона" },
    notes: {
      en: "Pre-DataKrash subterranean Militech AI research vault locked behind Blackwall-corrupted Cerberus security.",
      ru: "Заброшенный подземный бункер ИИ «Милитеха» времён до ДатаКраша с обезумевшими системами безопасности за Чёрным заслоном.",
    },
  },
  {
    id: "nc-gig-drive-in",
    x: 1932,
    y: 628,
    category: "gig",
    name: { en: "Silver Pixel Cloud Drive-In", ru: "Автокинотеатр «Серебряный пиксель»" },
    district: { en: "Westbrook — North Oak", ru: "Уэстбрук — Норт-Оук" },
    notes: {
      en: "Abandoned retro hillside drive-in theater overlooking Night City — classic quiet meeting ground for edgerunners.",
      ru: "Заброшенный ретро-кинотеатр на холмах с видом на город — культовое тихое место для встреч наёмников.",
    },
  },
  {
    id: "nc-gig-edgewood",
    x: 2340,
    y: 1110,
    category: "gig",
    name: { en: "Edgewood Farm (The Hunt)", ru: "Ферма Эджвуд (Дело Ривера)" },
    district: { en: "Eastern Badlands", ru: "Восточные Пустоши" },
    notes: {
      en: "Isolated desert barn ringed with automated turrets and landmines — site of NCPD detective River Ward's investigation.",
      ru: "Уединённая пустынная ферма с турелями и минным полем — финал расследования детектива Ривера Уорда.",
    },
  },

  // ==================== CANONICAL BARS & CLUBS (+6) ====================
  {
    id: "nc-atlantis",
    x: 1568,
    y: 632,
    category: "club",
    name: { en: "The Atlantis Club (2020s Legend)", ru: "Клуб «Атлантида» (Легенда 2020-х)" },
    district: { en: "Westbrook — Japantown", ru: "Уэстбрук — Джапантаун" },
    notes: {
      en: "Historic 2020s merc bar frequented by Johnny Silverhand, Rogue, and Santiago — now an atmospheric backstreet haunt.",
      ru: "Исторический бар наёмников 2020-х, где собирались Джонни Сильверхэнд, Бестия и Сантьяго.",
    },
  },
  {
    id: "nc-forlorn-hope",
    x: 1278,
    y: 355,
    category: "club",
    name: { en: "Forlorn Hope Bar (Cyberpunk RED)", ru: "Бар «Последняя надежда» (CPR)" },
    district: { en: "Watson — Little China", ru: "Уотсон — Маленький Китай" },
    notes: {
      en: "Classic Cyberpunk RED solo & veteran tavern run by Marianne — no corp politics, strong synth-liquor, loyal regulars.",
      ru: "Легендарная таверна ветеранов и соло из Cyberpunk RED: без корпоративных интриг, крепкий синт-алкоголь и надёжные контакты.",
    },
  },
  {
    id: "nc-empathy-club",
    x: 1128,
    y: 792,
    category: "club",
    name: { en: "Empathy Nightclub", ru: "Ночной клуб «Эмпатия»" },
    district: { en: "City Center — Downtown", ru: "Центр города — Даунтаун" },
    notes: {
      en: "Upscale Downtown cyber-lounge and VIP netrunner hub packed with corporate execs, fixers, and private data-booths.",
      ru: "Элитный клуб Даунтауна с VIP-залами, корпоративными клерками и скрытыми серверами для нетраннеров.",
    },
  },
  {
    id: "nc-7th-hell",
    x: 1192,
    y: 615,
    category: "club",
    name: { en: "7th Hell Nightclub", ru: "Клуб «Седьмой круг ада» (7th Hell)" },
    district: { en: "City Center — Downtown", ru: "Центр города — Даунтаун" },
    notes: {
      en: "High-energy merc & bounty-hunter club owned by former solo Jack Mausser with back-room VIP booths.",
      ru: "Шумный клуб наёмников и охотников за головами, принадлежащий бывшему соло Джеку Мауссеру.",
    },
  },
  {
    id: "nc-golden-pacific",
    x: 1422,
    y: 1252,
    category: "club",
    name: { en: "Golden Pacific Bar", ru: "Бар «Золотой Тихий»" },
    district: { en: "Dogtown Combat Zone", ru: "Дог-Таун — Боевая зона" },
    notes: {
      en: "Smoky Barghest off-duty watering hole near the EBM Stadium where black-market deals change hands over cheap whiskey.",
      ru: "Прокуренный бар у стадиона Дог-Тауна, где бойцы «Баргеста» и контрабандисты делят чёрный товар.",
    },
  },
  {
    id: "nc-capitan-caliente",
    x: 1462,
    y: 992,
    category: "club",
    name: { en: "Capitán Caliente Diner", ru: "Кафе «Капитан Кальенте»" },
    district: { en: "Heywood — Vista del Rey", ru: "Хейвуд — Виста-дель-Рей" },
    notes: {
      en: "Iconic neon fast-food diner & 6th Street / Valentinos neutral hangout on the Heywood–Santo Domingo border.",
      ru: "Культовая неоновая закусочная на стыке Хейвуда и Санто-Доминго — популярное место для тихих уличных встреч.",
    },
  },

  // ==================== CANONICAL RIPPERDOCS (+4) ====================
  {
    id: "nc-fingers-clinic",
    x: 1548,
    y: 668,
    category: "ripperdoc",
    name: { en: "Fingers M.D. Clinic", ru: "Клиника Пальца (Fingers M.D.)" },
    district: { en: "Westbrook — Japantown", ru: "Уэстбрук — Джапантаун" },
    notes: {
      en: "Notorious back-alley Jig-Jig Street ripperdoc dealing in secondhand doll implants and rare illegal cyberware.",
      ru: "Скандально известная клиника на Джиг-Джиг Стрит: подержанные импланты кукол и редкий подпольный хром.",
    },
  },
  {
    id: "nc-charles-bucks",
    x: 1402,
    y: 325,
    category: "ripperdoc",
    name: { en: "Charles Bucks — Ripperdoc", ru: "Рипердок Чарльз Бакс" },
    district: { en: "Watson — Kabuki", ru: "Уотсон — Кабуки" },
    notes: {
      en: "Shady Kabuki basement ripperdoc rumored to buy fresh chrome straight from local Scavenger crews.",
      ru: "Подозрительный подвальный рипердок Кабуки со скрытой связью с местными мусорщиками.",
    },
  },
  {
    id: "nc-dogtown-farida",
    x: 1382,
    y: 1282,
    category: "ripperdoc",
    name: { en: "Farida Niaz — Dogtown Ripperdoc", ru: "Клиника Фариды Ниази (Рипердок)" },
    district: { en: "Dogtown Combat Zone", ru: "Дог-Таун — Боевая зона" },
    notes: {
      en: "Top-tier black-market Dogtown surgeon installing experimental military-grade faceplates and iconic cyberware.",
      ru: "Первоклассный хирург чёрного рынка Дог-Тауна: экспериментальные боевые импланты и поведенческие чипы.",
    },
  },
  {
    id: "nc-octavio-ripper",
    x: 1715,
    y: 1085,
    category: "ripperdoc",
    name: { en: "Octavio's Ripperdoc Clinic", ru: "Клиника рипердока Октавио" },
    district: { en: "Santo Domingo — Arroyo", ru: "Санто-Доминго — Арройо" },
    notes: {
      en: "Reliable Arroyo ripperdoc stocking heavy gorilla-arms plating, shock absorbers, and industrial cyber-limbs.",
      ru: "Надёжный рипердок Арройо: тяжёлая броня, амортизаторы и промышленные боевые киберконечности.",
    },
  },

  // ==================== CANONICAL VENDORS & SHOPS (+6) ====================
  {
    id: "nc-2nd-amendment",
    x: 1295,
    y: 456,
    category: "vendor",
    name: { en: "2nd Amendment (Wilson's Gun Shop)", ru: "Оружейная Уилсона «Вторая поправка»" },
    district: { en: "Watson — Little China", ru: "Уотсон — Маленький Китай" },
    notes: {
      en: "Robert Wilson's neighborhood gun shop & indoor shooting range inside Megabuilding H10.",
      ru: "Оружейный магазин и тир Роберта Уилсона в мегабашне H10: пистолеты, обвесы и боеприпасы.",
    },
  },
  {
    id: "nc-yoko-netrunner",
    x: 1495,
    y: 438,
    category: "vendor",
    name: { en: "Yoko Tsuru — Netrunner Shop", ru: "Лавка нетраннера Йоко Цуру" },
    district: { en: "Watson — Kabuki", ru: "Уотсон — Кабуки" },
    notes: {
      en: "Elite Kabuki netrunner vendor trading high-tier quickhacks, ICE breakers, and Militech Paraline cyberdecks.",
      ru: "Топовый торговец-нетраннер в Кабуки: редкие скрипты, взломщики ЛЬДА и боевые кибердеки.",
    },
  },
  {
    id: "nc-avante-corp",
    x: 1288,
    y: 795,
    category: "vendor",
    name: { en: "Avante Luxury Boutique", ru: "Бутик «Аванте» (Люкс)" },
    district: { en: "City Center — Corpo Plaza", ru: "Центр города — Корпо-Плаза" },
    notes: {
      en: "High-fashion armored neo-militarist executive suits and designer cyber-optics right on Corpo Plaza.",
      ru: "Бронированные костюмы неомилитаризма и элитная корпоративная мода на Корпо-Плазе.",
    },
  },
  {
    id: "nc-coach-fred",
    x: 1322,
    y: 430,
    category: "vendor",
    name: { en: "Coach Fred's Melee & Gym", ru: "Зал Тренера Фреда (Ближний бой)" },
    district: { en: "Watson — Little China", ru: "Уотсон — Маленький Китай" },
    notes: {
      en: "Underground boxing & melee ring running the Beat on the Brat fight circuit and selling custom blunt weapons.",
      ru: "Ринг и лавка ближнего боя Тренера Фреда — центр подпольных кулачных боёв Найт-Сити.",
    },
  },
  {
    id: "nc-herold-arms",
    x: 1432,
    y: 1320,
    category: "vendor",
    name: { en: "Herold Lowe — Black Market Arms", ru: "Оружейник Херольд Лоу (Чёрный рынок)" },
    district: { en: "Dogtown Combat Zone", ru: "Дог-Таун — Боевая зона" },
    notes: {
      en: "Dogtown Stadium weapons dealer smuggling iconic prototypes, tech sniper rifles, and banned Barghest hardware.",
      ru: "Торговец редким оружием на стадионе Дог-Тауна: прототипы, умные винтовки и запрещённый арсенал «Баргеста».",
    },
  },
  {
    id: "nc-time-machine",
    x: 1292,
    y: 995,
    category: "vendor",
    name: { en: "Time Machine Records & Tech", ru: "Лавка «Машина времени»" },
    district: { en: "Heywood — The Glen", ru: "Хейвуд — Глен" },
    notes: {
      en: "Cult analog vinyl, Samurai bootlegs, and vintage pre-Crash electronics shop beloved by rockerboys.",
      ru: "Культовая лавка винила, редких записей «Самурая» и винтажной электроники для рокербоев.",
    },
  },

  // ==================== CANONICAL CORPS, NCART METRO & LANDMARKS (+8) ====================
  {
    id: "nc-militech-hq",
    x: 1238,
    y: 738,
    category: "corp",
    name: { en: "Militech Tower HQ", ru: "Штаб-квартира «Милитех»" },
    district: { en: "City Center — Corpo Plaza", ru: "Центр города — Корпо-Плаза" },
    notes: {
      en: "Armored NUSA defense megacorp fortress staring straight across Corpo Plaza at Arasaka Tower.",
      ru: "Бронированный небоскрёб оружейного гиганта НСША, стоящий напротив Башни Арасаки.",
    },
  },
  {
    id: "nc-petrochem-hq",
    x: 1395,
    y: 678,
    category: "corp",
    name: { en: "Petrochem Corporate Tower", ru: "Башня «Петрохим»" },
    district: { en: "City Center — Corpo Plaza", ru: "Центр города — Корпо-Плаза" },
    notes: {
      en: "CHOOH2 fuel monopoly headquarters controlling agribusiness syndicates and armed convoy routes.",
      ru: "Штаб-квартира топливного монополиста CHOOH2, контролирующего агрокомплексы и вооружённые конвои.",
    },
  },
  {
    id: "nc-netwatch-node",
    x: 1138,
    y: 668,
    category: "corp",
    name: { en: "NetWatch Regional Node", ru: "Узел Сетевого Дозора (NetWatch)" },
    district: { en: "City Center — Downtown", ru: "Центр города — Даунтаун" },
    notes: {
      en: "Blackwall monitoring fortress hunting rogue AIs, Voodoo Boys runners, and unlicensed deep-Net breaches.",
      ru: "Укреплённый центр мониторинга Чёрного заслона — охота на дикие ИИ и нелегальных нетраннеров.",
    },
  },
  {
    id: "nc-ncart-corpo",
    x: 1348,
    y: 822,
    category: "transit",
    name: { en: "NCART Metro: Corpo Plaza", ru: "Метро NCART — Корпо-Плаза" },
    district: { en: "City Center — Corpo Plaza", ru: "Центр города — Корпо-Плаза" },
    notes: {
      en: "Central elevated maglev interchange connecting every district line across Night City.",
      ru: "Центральная пересадочная станция монорельса NCART, связывающая все линии Найт-Сити.",
    },
  },
  {
    id: "nc-ncart-watson",
    x: 1228,
    y: 378,
    category: "transit",
    name: { en: "NCART Metro: Med Center", ru: "Метро NCART — Медцентр" },
    district: { en: "Watson — Little China", ru: "Уотсон — Маленький Китай" },
    notes: {
      en: "Major northern maglev terminal serving Little China, Kabuki, and Watson Medical Center.",
      ru: "Крупный северный терминал метро NCART, обслуживающий Маленький Китай и Кабуки.",
    },
  },
  {
    id: "nc-ncart-japantown",
    x: 1612,
    y: 695,
    category: "transit",
    name: { en: "NCART Metro: Japantown South", ru: "Метро NCART — Джапантаун" },
    district: { en: "Westbrook — Japantown", ru: "Уэстбрук — Джапантаун" },
    notes: {
      en: "Neon-drenched Westbrook metro station right beside Jig-Jig Street and Wakako's territory.",
      ru: "Неоновая станция метро Уэстбрука рядом с Джиг-Джиг Стрит и владениями Вакако.",
    },
  },
  {
    id: "nc-ncart-glen",
    x: 1308,
    y: 932,
    category: "transit",
    name: { en: "NCART Metro: Glen North", ru: "Метро NCART — Глен" },
    district: { en: "Heywood — The Glen", ru: "Хейвуд — Глен" },
    notes: {
      en: "Elevated Heywood maglev hub minutes from El Coyote Cojo, City Hall, and Reconciliation Park.",
      ru: "Станция монорельса в Глене рядом с «Эль Койоте Кохо», мэрией и Парком Примирения.",
    },
  },
  {
    id: "nc-megabuilding-h8",
    x: 1598,
    y: 565,
    category: "landmark",
    name: { en: "Megabuilding H8 (Westbrook)", ru: "Мегабашня H8 (Уэстбрук)" },
    district: { en: "Westbrook — Japantown", ru: "Уэстбрук — Джапантаун" },
    notes: {
      en: "Towering Tyger Claws-controlled residential arcology housing Clouds, illegal gambling floors, and sky-markets.",
      ru: "Гигантская мегабашня под контролем «Тигриных когтей», внутри которой находятся «Облака» и подпольные рынки.",
    },
  },
];

// Keep the 4.2.2 defaults for field-by-field comparison in existing worlds.
export const ORIGINAL_LOCATIONS = new Map(original.map(p=>[p.id,p]));
export const NIGHT_CITY_LOCATIONS=Object.freeze(original.map(p=>{
 if(p.id==="nc-jig-jig-street")p={...p,district:{...p.district,ru:"Уэстбрук — Джапан-таун"}};
 const anchor=ANCHORS[p.id];
 if(!anchor)return p;
 const [x,y]=anchor;
 const next={...p,x,y};
 if(p.id==="nc-riot-club")next.district={en:"Watson — Little China",ru:"Уотсон — Маленький Китай"};
 if(p.id==="nc-capitan-caliente"){
   next.district={en:"Dogtown Combat Zone",ru:"Дог-Таун — Боевая зона"};
   next.notes={en:"Abandoned restaurant in Dogtown. Look for an old landline inside.",ru:"Заброшенный ресторан в Дог-Тауне. Внутри сохранился старый проводной телефон."};
 }
 return next;
}));
