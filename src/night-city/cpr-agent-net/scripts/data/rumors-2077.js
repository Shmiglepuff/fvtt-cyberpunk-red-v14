/**
 * Living Night City 2077 Rumor & CitiNet Post Generator for GMs:
 * Generates atmospheric, district-anchored CitiNet posts or N54 rumors in 1 click
 * so the city feels alive between major story scenes.
 */

import { NEWS_PRIORITIES } from "./constants.js";

const CITINET_RUMORS = [
  {
    district: "watson",
    authorId: "npc-viktor",
    pinId: "nc-viktor-clinic",
    pinRu: "Клиника Виктора Вектора",
    pinEn: "Viktor Vektor's Clinic",
    ru: "Сегодня ночью привезли парня с пережжённым Нейропортом после неудачного дайва в Кабуки. Кто лезет без Интра-ЛЬДа — хотя бы оставьте контакт для Trauma Team. #Уотсон #Рипердок #ИнтраЛёд",
    en: "Patched up a runner tonight with a fried Neuroport after a bad dive in Kabuki. If you run without Intra-ICE, at least keep Trauma Team on speed dial. #Watson #Ripperdoc #IntraICE",
  },
  {
    district: "watson",
    authorId: "npc-regina",
    pinId: "nc-regina-office",
    pinRu: "Офис Реджины Джонс",
    pinEn: "Regina Jones' Office",
    ru: "По моим каналам в Нортсайде Мальстрём скупает старые армейские Керезниковы. Если кто-то знает, откуда пошла партия — заплачу за чистые координаты. #Нортсайд #Мальстрём #Уотсон",
    en: "My Northside wires say Maelstrom is buying up surplus military Kerenzikovs. Anyone tracking the supplier gets paid for clean coordinates. #Northside #Maelstrom #Watson",
  },
  {
    district: "dogtown",
    authorId: "npc-mrhands",
    pinId: "nc-dogtown-stadium",
    pinRu: "Стадион Дог-Тауна (Чёрный рынок)",
    pinEn: "Dogtown Stadium Black Market",
    ru: "На КПП Дог-Тауна сегодня усиленный досмотр БАРГЕСТ — ищут пропавший чип-прототип. Тем, кто планирует визит на Стадион, советую идти по моему пропуску. #ДогТаун #БАРГЕСТ #ЧёрныйРынок",
    en: "Heavy BARGHEST sweep at the Dogtown gate tonight—they're hunting a missing prototype shard. Anyone heading for the Stadium should use my clearance. #Dogtown #BARGHEST #BlackMarket",
  },
  {
    district: "westbrook",
    authorId: "npc-wakako",
    pinId: "nc-wakako-parlor",
    pinRu: "Зал Вакако Окады",
    pinEn: "Wakako's Pachinko Parlor",
    ru: "В Джапантауне погасла подсветка на двух этажах Мегабашни H8 — «Облака» закрыты на «техническое обслуживание». Случайностей в Уэстбруке не бывает. #Уэстбрук #Джапантаун #Облака",
    en: "Two levels of Megabuilding H8 went dark in Japantown—Clouds claims 'routine maintenance.' Nothing in Westbrook is a coincidence. #Westbrook #Japantown #Clouds",
  },
  {
    district: "heywood",
    authorId: "npc-padre",
    pinId: "nc-el-coyote",
    pinRu: "Эль Койоте Кохо",
    pinEn: "El Coyote Cojo",
    ru: "Корпораты Милитеха снова кружат вокруг Глена без опознавательных знаков. Хейвуд помнит своих друзей и быстро находит чужих. Будьте осторожны на перекрёстках. #Хейвуд #Милитех",
    en: "Unmarked Militech sedans circling The Glen again. Heywood remembers its friends—and finds strangers fast. Watch the intersections. #Heywood #Militech",
  },
  {
    district: "city-center",
    authorId: "npc-rogue",
    pinId: "nc-afterlife",
    pinRu: "Посмертие",
    pinEn: "Afterlife",
    ru: "В «Посмертии» сегодня тихий стол для тех, кто умеет работать без шума и камер. Минимальный прайс — от 2 500 eb на брата. Вопросы в ЛС. #Посмертие #Заказ2077 #КорпоПлаза",
    en: "Quiet booth open at the Afterlife for operators who work without noise or cameras. Floor rate starts at 2,500 eb per head. DM if qualified. #Afterlife #Gig2077 #CorpoPlaza",
  },
];

const NEWS_RUMORS = [
  {
    district: "city-center",
    channelId: "n54",
    priority: NEWS_PRIORITIES.CITY,
    pinId: "nc-arasaka-tower",
    pinRu: "Башня Арасаки",
    pinEn: "Arasaka Tower",
    headlineRu: "АРАСАКА УСИЛИВАЕТ КОНТУР ЧЁРНОГО ЗАСЛОНА В ДЕЛОВОМ ЦЕНТРЕ",
    headlineEn: "ARASAKA TIGHTENS BLACKWALL PERIMETER IN CITY CENTER",
    bodyRu: "Служба безопасности корпорации объявила о внеплановой перепрошивке локальных узлов СитиНет после серии ночных атак неизвестных нетраннеров.",
    bodyEn: "Corporate security initiated an emergency CitiNet node re-keying following overnight intrusions attributed to unidentified netrunners.",
  },
  {
    district: "dogtown",
    channelId: "dogtown",
    priority: NEWS_PRIORITIES.RUMOR,
    pinId: "nc-black-sapphire",
    pinRu: "Чёрный сапфир",
    pinEn: "Black Sapphire",
    headlineRu: "ЗАКРЫТЫЙ АУКЦИОН В «ЧЁРНОМ САПФИРЕ»: НА КОНУ КИБЕРДЕКА-ПРОТОТИП",
    headlineEn: "BLACK SAPPHIRE PRIVATE AUCTION: PROTOTYPE CYBERDECK ON THE BLOCK",
    bodyRu: "По слухам с чёрного рынка, в ночь на пятницу в пентхаусе «Чёрного сапфира» выставят немаркированную деку с пятью слотами под Чёрный ЛЁД.",
    bodyEn: "Black market chatter claims a five-slot Black ICE prototype deck goes under the hammer in the Black Sapphire penthouse Friday night.",
  },
  {
    district: "morro-rock",
    channelId: "wns",
    priority: NEWS_PRIORITIES.CITY,
    pinId: "nc-morro-rock",
    pinRu: "Космодром Морро-Рок",
    pinEn: "Morro Rock Spaceport",
    headlineRu: "ОРБИТАЛЬНЫЙ РЕЙС НА ЛУНУ ЗАДЕРЖАН ИЗ-ЗА ПЕРЕХВАТА ГРУЗА",
    headlineEn: "ORBITAL AIR LUNAR SHUTTLE DELAYED AFTER CARGO INTERCEPT",
    bodyRu: "На терминале Морро-Рок введён жёлтый код безопасности; таможня проверяет контейнеры Биотехники и Канг Тао.",
    bodyEn: "Code Amber declared at Morro Rock terminal as customs sweeps Biotechnica and Kang Tao cargo manifests.",
  },
];

export function pickRandomCitiNetRumor({ district = "", lang = "ru", seed = Math.random() } = {}) {
  const pool = district
    ? CITINET_RUMORS.filter((r) => r.district === district)
    : CITINET_RUMORS;
  const list = pool.length ? pool : CITINET_RUMORS;
  const item = list[Math.floor(Math.abs(seed) * list.length) % list.length];
  return {
    authorId: item.authorId,
    text: lang === "ru" ? item.ru : item.en,
    mapPin: {
      id: item.pinId,
      name: lang === "ru" ? item.pinRu : item.pinEn,
      district: item.district,
      category: "fixer",
    },
  };
}

export function pickRandomNewsRumor({ district = "", lang = "ru", seed = Math.random() } = {}) {
  const pool = district
    ? NEWS_RUMORS.filter((r) => r.district === district)
    : NEWS_RUMORS;
  const list = pool.length ? pool : NEWS_RUMORS;
  const item = list[Math.floor(Math.abs(seed) * list.length) % list.length];
  return {
    channelId: item.channelId,
    priority: item.priority,
    district: item.district,
    headline: lang === "ru" ? item.headlineRu : item.headlineEn,
    body: lang === "ru" ? item.bodyRu : item.bodyEn,
    authorLabel: `${item.channelId.toUpperCase()} // LIVE`,
    mapPin: {
      id: item.pinId,
      name: lang === "ru" ? item.pinRu : item.pinEn,
      district: item.district,
      category: "landmark",
    },
  };
}
