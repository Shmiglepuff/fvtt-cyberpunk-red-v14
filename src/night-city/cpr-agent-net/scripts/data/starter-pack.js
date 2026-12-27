/**
 * Starter Pack 2077 (v2): Iconic Night City NPCs, initial CitiNet posts,
 * N54 / Dogtown news bulletins, Fixer Gigs, GM starter drafts, and default group channel.
 */

import { MODULE_ID, NEWS_PRIORITIES } from "./constants.js";
import { buildStarterGigs } from "../state/gigs-store.js";

const AVATAR_BASE = `systems/cyberpunk-red-core/night-city/${MODULE_ID}/assets/avatars`;
const POST_BASE = `systems/cyberpunk-red-core/night-city/${MODULE_ID}/assets/posts`;

export function buildStarterNpcs(lang = "ru") {
  const isRu = lang === "ru";
  return [
    {
      id: "npc-viktor",
      kind: "npc",
      name: isRu ? "Виктор Вектор" : "Viktor Vektor",
      handle: "@vik_ripperdoc",
      role: isRu ? "Рипердок" : "Ripperdoc",
      faction: isRu ? "Клиника Литл-Чайны" : "Little China Clinic",
      district: "watson",
      avatar: `${AVATAR_BASE}/npc-viktor.webp`,
      verified: true,
      online: true,
      statusText: isRu ? "Принимаю в подвале за лавкой Мисти" : "Clinic open behind Misty's Esoterica",
      bio: isRu
        ? "Старый рипердок из Уотсона. Без корп-прошивок, без лишних вопросов. Кредит только проверенным."
        : "Old-school Watson ripperdoc. Clean chrome, no corp telemetry, no stupid questions.",
      defaultSubscribed: true,
      mapPinId: "nc-viktor-clinic",
      baseFollowers: 1420,
    },
    {
      id: "npc-rogue",
      kind: "npc",
      name: isRu ? "Бестия Амендиарес" : "Rogue Amendiares",
      handle: "@rogue_afterlife",
      role: isRu ? "Королева фиксеров" : "Queen of Fixers",
      faction: isRu ? "Посмертие" : "Afterlife",
      district: "watson",
      avatar: `${AVATAR_BASE}/npc-rogue.webp`,
      verified: true,
      online: true,
      statusText: isRu ? "В «Посмертии». Только серьёзные заказы." : "At the Afterlife. Serious biz only.",
      bio: isRu
        ? "Хозяйка «Посмертия». Если ты ищешь работу высшего класса — сначала докажи, что не сдохнешь на пороге."
        : "Owner of the Afterlife. Top-shelf gigs only—prove you can survive the lobby first.",
      defaultSubscribed: true,
      mapPinId: "nc-afterlife",
      baseFollowers: 28900,
    },
    {
      id: "npc-regina",
      kind: "npc",
      name: isRu ? "Реджина Джонс" : "Regina Jones",
      handle: "@regina_watson",
      role: isRu ? "Фиксер / Экс-Медиа" : "Fixer / Ex-Media",
      faction: isRu ? "Сеть Уотсона" : "Watson Net",
      district: "watson",
      avatar: `${AVATAR_BASE}/npc-regina.webp`,
      verified: true,
      online: true,
      statusText: isRu ? "Отслеживаю киберпсихоз по Уотсону" : "Tracking cyberpsycho sightings in Watson",
      bio: isRu
        ? "Бывшая журналистка, теперь держу руку на пульсе Уотсона. Нужны данные, тихие руки и живые свидетели."
        : "Former media keeping Watson breathing. Paying well for clean intel and live recoveries.",
      defaultSubscribed: true,
      mapPinId: "nc-regina-office",
      baseFollowers: 9640,
    },
    {
      id: "npc-wakako",
      kind: "npc",
      name: isRu ? "Вакако Окада" : "Wakako Okada",
      handle: "@wakako_okada",
      role: isRu ? "Фиксер Джапантауна" : "Japantown Fixer",
      faction: isRu ? "Уэстбрук / Тигриные Когти" : "Westbrook / Tyger Claws",
      district: "westbrook",
      avatar: `${AVATAR_BASE}/npc-wakako.webp`,
      verified: true,
      online: false,
      statusText: isRu ? "Зал патинко на Джиг-Джиг стрит" : "Pachinko parlor on Jig-Jig St.",
      bio: isRu
        ? "Деликатные поручения в Уэстбруке. Уважайте традиции, выполняйте условия — и эдди придут вовремя."
        : "Delicate contracts in Westbrook. Respect custom, deliver cleanly, get paid on time.",
      defaultSubscribed: false,
      mapPinId: "nc-wakako-parlor",
      baseFollowers: 15300,
    },
    {
      id: "npc-padre",
      kind: "npc",
      name: isRu ? "Себастьян «Падре» Ибарра" : "Sebastian 'Padre' Ibarra",
      handle: "@padre_heywood",
      role: isRu ? "Фиксер Хейвуда" : "Heywood Fixer",
      faction: isRu ? "Хейвуд / Валентино" : "Heywood / Valentinos",
      district: "heywood",
      avatar: `${AVATAR_BASE}/npc-padre.webp`,
      verified: true,
      online: false,
      statusText: isRu ? "В Хейвуде всё слышно" : "Heywood hears everything",
      bio: isRu
        ? "Бог прощает. Хейвуд — реже. Если пересёк мою улицу с уважением, найдётся честный контракт."
        : "God forgives. Heywood seldom does. Walk my streets with respect and there's honest work.",
      defaultSubscribed: false,
      mapPinId: "nc-el-coyote",
      baseFollowers: 11850,
    },
    {
      id: "npc-mrhands",
      kind: "npc",
      name: isRu ? "Мистер Хэндс" : "Mr. Hands",
      handle: "@mr_hands_dt",
      role: isRu ? "Фиксер Дог-Тауна" : "Dogtown Fixer",
      faction: isRu ? "Дог-Таун / Пасифика" : "Dogtown / Pacifica",
      district: "dogtown",
      avatar: `${AVATAR_BASE}/npc-mrhands.webp`,
      verified: true,
      online: true,
      statusText: isRu ? "Конфиденциальный канал // Дог-Таун" : "Encrypted relay // Dogtown",
      bio: isRu
        ? "Единственный человек, через которого в Дог-Тауне можно войти, заработать и выйти живым."
        : "The only voice in Dogtown that opens doors—and keeps them open long enough to leave.",
      defaultSubscribed: false,
      mapPinId: "nc-dogtown-stadium",
      baseFollowers: 7420,
    },
  ];
}

export function buildStarterChats(lang = "ru", now = Date.now()) {
  const isRu = lang === "ru";
  return [
    {
      id: "chat-afterlife-lobby",
      kind: "group",
      isPublic: true,
      title: isRu ? "ПОСМЕРТИЕ // ОБЩИЙ КАНАЛ" : "AFTERLIFE // MERC LOUNGE",
      subtitle: isRu ? "Контракты, слухи и открытая связь Найт-Сити" : "Contracts, rumors & open Night City channel",
      avatar: `${POST_BASE}/post-afterlife.webp`,
      memberIds: ["npc-rogue", "npc-viktor", "npc-regina"],
      pinnedMessageId: "msg-seed-1",
      readBy: {},
      createdBy: "npc-rogue",
      createdAt: now - 3_600_000 * 6,
      updatedAt: now - 300_000,
      messages: [
        {
          id: "msg-seed-1",
          senderId: "npc-rogue",
          text: isRu
            ? "Добро пожаловать в защищённый канал «Посмертия». Новичкам — меньше болтовни в открытой сети, больше дела. Если нужен срочный заказ или чистый рипер — пишите здесь или в ЛС."
            : "Welcome to the Afterlife encrypted channel. Rookies: keep chatter clean and jobs cleaner. Need a gig or a reliable ripper—drop a line here or DM.",
          timestamp: now - 3_600_000 * 2,
          mapPin: {
            id: "nc-afterlife",
            name: isRu ? "Посмертие" : "Afterlife",
            district: "watson",
            category: "club",
          },
          reactions: { "⚡": ["npc-viktor", "npc-regina"] },
        },
        {
          id: "msg-seed-2",
          senderId: "npc-viktor",
          text: isRu
            ? "Если кому-то прилетел новый Нейропорт или нужно вычистить битый Интра-ЛЁД после смены — заезжайте в Литл-Чайну. Иммуноблокаторы свежие завезли."
            : "Anyone needing a Neuroport tune-up or scorched Intra-ICE cleared after a run—swing by Little China. Fresh immunoblockers in stock.",
          timestamp: now - 900_000,
          mapPin: {
            id: "nc-viktor-clinic",
            name: isRu ? "Клиника Виктора Вектора" : "Viktor Vektor's Clinic",
            district: "watson",
            category: "ripperdoc",
          },
          reactions: { "🦾": ["npc-rogue"] },
        },
      ],
    },
  ];
}

export function buildStarterPosts(lang = "ru", now = Date.now()) {
  const isRu = lang === "ru";
  return [
    {
      id: "post-seed-rogue-1",
      authorId: "npc-rogue",
      text: isRu
        ? "Дождь в Уотсоне снова смыл половину камер NCPD, а у входа в «Посмертие» уже тесно от свежих команд. Ищу пару надёжных голов на ночной выезд в сторону Корпо-Плазы. Оплата сразу на счёт через Агент."
        : "Watson rain washed out half of NCPD's street optics again, and the Afterlife alley is packed with fresh crews. Looking for two steady heads for a midnight Corpo Plaza run. Instant eb wire via Agent.",
      image: `${POST_BASE}/post-afterlife.webp`,
      hashtags: isRu ? ["#Посмертие", "#Заказ2077", "#Уотсон"] : ["#Afterlife", "#Gig2077", "#Watson"],
      mapPin: {
        id: "nc-afterlife",
        name: isRu ? "Посмертие" : "Afterlife",
        district: "watson",
        category: "club",
      },
      likes: ["npc-viktor", "npc-regina", "npc-mrhands"],
      comments: [
        {
          id: "cmt-seed-1",
          authorId: "npc-viktor",
          text: isRu
            ? "Только предупреди ребят, чтобы сначала проверяли броню, а потом лезли к Арасаке."
            : "Tell them to check their armor before poking Arasaka this time.",
          timestamp: now - 1_500_000,
        },
      ],
      timestamp: now - 2_400_000,
    },
    {
      id: "post-seed-viktor-1",
      authorId: "npc-viktor",
      text: isRu
        ? "Ребята, хватит ставить палёный хром с развалов Кабуки. За последнюю ночь вытащил три перегретых порта кибердеки и один дешёвый Сандевистан, который чуть не сжёг хозяину синапсы. Берегите Человечность — заходите на калибровку."
        : "Kids, stop slotting bootleg chrome from Kabuki stalls. Pulled three melted deck ports and a knockoff Sandevistan overnight. Guard your Humanity—come in for a clean tune-up.",
      image: "",
      hashtags: isRu ? ["#Рипердок", "#Нейропорт", "#Хром"] : ["#Ripperdoc", "#Neuroport", "#Chrome"],
      mapPin: {
        id: "nc-viktor-clinic",
        name: isRu ? "Клиника Виктора Вектора" : "Viktor Vektor's Clinic",
        district: "watson",
        category: "ripperdoc",
      },
      likes: ["npc-regina", "npc-padre"],
      comments: [],
      timestamp: now - 5_400_000,
    },
    {
      id: "post-seed-mrhands-1",
      authorId: "npc-mrhands",
      text: isRu
        ? "На стадионе Дог-Тауна открылась закрытая партия электромагнитных модулей и чистых щепок без маркировки БАРГЕСТ. Доступ строго по моему коду — заинтересованные знают, куда звонить."
        : "A quiet shipment of tech-rail rebuilds and unmarked shards just hit Dogtown Stadium. Access strictly via my clearance code—interested parties know how to ring.",
      image: `${POST_BASE}/post-dogtown-market.webp`,
      hashtags: isRu ? ["#ДогТаун", "#ЧёрныйРынок", "#Хром2077"] : ["#Dogtown", "#BlackMarket", "#Chrome2077"],
      mapPin: {
        id: "nc-dogtown-stadium",
        name: isRu ? "Стадион Дог-Тауна (Чёрный рынок)" : "Dogtown Stadium Black Market",
        district: "dogtown",
        category: "vendor",
      },
      likes: ["npc-wakako"],
      comments: [],
      timestamp: now - 8_200_000,
    },
  ];
}

export function buildStarterNews(lang = "ru", now = Date.now()) {
  const isRu = lang === "ru";
  return [
    {
      id: "news-seed-1",
      channelId: "n54",
      priority: NEWS_PRIORITIES.BREAKING,
      headline: isRu
        ? "ЭКСТРЕННО: РЕЙД MAXTAC И NCPD В ДЕЛОВОМ ЦЕНТРЕ"
        : "BREAKING: MAXTAC & NCPD AERIAL LOCKDOWN IN CITY CENTER",
      body: isRu
        ? "Два тяжёлых ави NCPD перекрыли воздушный коридор у Корпо-Плазы после сигнала о прорыве Заслона в коммерческом дата-центре. Сетевой Дозор подтвердил изоляцию локальной подсети; гражданским рекомендовано отключить автоприём СитиНет в радиусе трёх кварталов."
        : "Two heavy NCPD tactical AVs sealed the airspace near Corpo Plaza following a reported subnet breach. NetWatch confirmed localized firewall containment; civilians are advised to mute open CitiNet relays within three blocks.",
      image: `${POST_BASE}/post-ncpd-raid.webp`,
      district: "city-center",
      mapPin: {
        id: "nc-corpo-plaza",
        name: isRu ? "Корпо-Плаза" : "Corpo Plaza",
        district: "city-center",
        category: "landmark",
      },
      authorLabel: isRu ? "N54 NEWS // ЭФИР" : "N54 NEWS // LIVE",
      timestamp: now - 1_200_000,
    },
    {
      id: "news-seed-2",
      channelId: "dogtown",
      priority: NEWS_PRIORITIES.RUMOR,
      headline: isRu
        ? "СЛУХИ ДОГ-ТАУНА: НОЧНОЙ КОНВОЙ БАРГЕСТ ПОТЕРЯЛ ГРУЗ"
        : "DOGTOWN WIRE: BARGHEST NIGHT CONVOY DROPPED A CRATE",
      body: isRu
        ? "Говорят, на подъезде к Чёрному сапфиру перевернулся бронетранспортёр с немаркированным прототипом Милитеха. Фиксеры уже скупают записи с уличных камер по 500 eb за кадр."
        : "Word on the perimeter says an armored hauler clipped a barrier near the Black Sapphire and lost an unmarked Militech crate. Fixers are paying 500 eb for clean street-cam dumps.",
      image: "",
      district: "dogtown",
      mapPin: {
        id: "nc-black-sapphire",
        name: isRu ? "Чёрный сапфир" : "Black Sapphire",
        district: "dogtown",
        category: "landmark",
      },
      authorLabel: isRu ? "СЛУХИ ДОГ-ТАУНА" : "DOGTOWN RUMORS",
      timestamp: now - 4_800_000,
    },
  ];
}

export function buildStarterGmDrafts(lang = "ru", now = Date.now()) {
  const isRu = lang === "ru";
  return [
    {
      id: "draft-seed-ambush",
      kind: "breach",
      label: isRu ? "Анонимное предупреждение (0x4F9C)" : "Anonymous Warning (0x4F9C)",
      senderId: "npc-mrhands",
      chatId: "chat-afterlife-lobby",
      headline: "",
      text: isRu
        ? "ВЫ ПОД КОЛПАКОМ СЕТЕВОГО ДОЗОРА. УХОДИТЕ ИЗ СЕКТОРА ЧЕРЕЗ 90 СЕКУНД ИЛИ ВАШИ НЕЙРОПОРТЫ СГОРЯТ."
        : "NETWATCH LOCKED YOUR RELAY. EVACUATE SECTOR IN 90 SECONDS OR YOUR NEUROPORTS FRY.",
      image: "",
      priority: "breaking",
      channelId: "n54",
      district: "watson",
      createdAt: now - 10_000,
    },
    {
      id: "draft-seed-regina-post",
      kind: "post",
      label: isRu ? "Пост Реджины о киберпсихе" : "Regina Cyberpsycho Alert",
      senderId: "npc-regina",
      chatId: "chat-afterlife-lobby",
      headline: "",
      text: isRu
        ? "Срочная наводка по Уотсону: у доков Нортсайда замечен боец с перегруженным хром-пакетом. Нужен живым — плачу сверху. #Уотсон #Киберпсихоз #Заказ"
        : "Urgent Watson lead: chromed-out merc spotted losing it near Northside docks. Need them alive—bonus eddies guaranteed. #Watson #Cyberpsycho #Gig",
      image: "",
      priority: "city",
      channelId: "n54",
      district: "watson",
      createdAt: now - 5_000,
    },
  ];
}

export function buildEmptyWorldState(lang = "ru", now = Date.now()) {
  return {
    version: 2,
    customContacts: buildStarterNpcs(lang),
    chats: buildStarterChats(lang, now),
    posts: buildStarterPosts(lang, now),
    citiPages: [],
    news: buildStarterNews(lang, now),
    gigs: buildStarterGigs(lang, now),
    gmDrafts: buildStarterGmDrafts(lang, now),
    jammer: { allJammed: false, jammedIds: [], reason: "" },
    subscriptions: {},
    transfers: [],
    notifications: [],
  };
}

/**
 * Non-destructively upgrade v1 worldState -> v2 without losing existing chats, posts, or NPCs.
 */
export function upgradeWorldState(existing, lang = "ru", now = Date.now()) {
  if (!existing || !Array.isArray(existing.chats)) {
    return buildEmptyWorldState(lang, now);
  }
  return {
    ...existing,
    version: 2,
    gigs: Array.isArray(existing.gigs) && existing.gigs.length ? existing.gigs : buildStarterGigs(lang, now),
    gmDrafts: Array.isArray(existing.gmDrafts) ? existing.gmDrafts : buildStarterGmDrafts(lang, now),
    jammer: existing.jammer && typeof existing.jammer === "object"
      ? existing.jammer
      : { allJammed: false, jammedIds: [], reason: "" },
  };
}
