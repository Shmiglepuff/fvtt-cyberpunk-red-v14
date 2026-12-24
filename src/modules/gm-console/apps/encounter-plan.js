// GM prep only. All contests, initiative and damage stay with the game system.
export const missions = [
  [
    "Последний лифт",
    "Вывести свидетеля к лифту. Охрана перекрывает выход, пока переговорщик тянет время.",
    "Лифт",
    "Вызвать кабину",
    "Список свидетелей",
    "Следующая точка эвакуации — на крыше.",
    "arasaka",
  ],
  [
    "Тихая тревога",
    "Перехватить курьера до отправки сигнала. Если он доберётся до пульта, охрана запирает сектор.",
    "Сигнализация",
    "Отменить тревогу",
    "Частота диспетчера",
    "Код отмены тревоги изменили перед сменой.",
    "militech",
  ],
  [
    "Ночной рейс",
    "Удержать груз до прибытия транспорта в конце третьего раунда. Налётчики пытаются угнать фургон.",
    "Шлагбаум",
    "Открыть проезд",
    "Путевой лист",
    "Водитель получил второй адрес доставки.",
    "street",
  ],
  [
    "Слепая зона",
    "Незаметно вынести прототип. Патруль идёт за тем, кого последним видели камеры.",
    "Камеры",
    "Зациклить запись",
    "Маршрут патруля",
    "Западная лестница не попадает в кадр.",
    "watch",
  ],
  [
    "Живой груз",
    "Вынести пациента через шлюз. Противник старается забрать его живым и избегает перекрёстного огня.",
    "Шлюз клиники",
    "Снять блокировку",
    "История болезни",
    "Имя пациента подменили час назад.",
    "trauma",
  ],
  [
    "Чистая копия",
    "Скопировать архив и отойти. После первого выстрела охрана пытается уничтожить терминал.",
    "Контур питания",
    "Включить резерв",
    "Архив платежей",
    "Последний перевод подписан заказчиком операции.",
    "legacy",
  ],
];
export const formations = ["Цепь", "Клин", "Два фланга", "Охват"];
export const tactics = [
  "Противник отступает к пульту, когда теряет первого бойца.",
  "Ближайший стрелок отвлекает группу, остальные обходят её через боковой проход.",
  "Охрана сдаётся, если отрезать ей путь отхода и предложить сделку.",
  "Один боец удерживает проход и задерживает действие до появления цели.",
  "После первого ранения противник отходит за укрытие и зовёт на помощь.",
  "При потере узла противник пытается добраться до точки доступа.",
  "Враг прикрывает отход раненого, даже если придётся бросить позицию.",
  "При появлении группы охрана требует пропуск и даёт шанс договориться.",
];
export const ratings = ["Лёгкое", "Обычное", "Опасное", "Предельное"];

// Draw without replacement. Keep the last draw out of the next cycle's opening.
export function draw(pool, history = [], random = Math.random) {
  let choices = pool.filter((x) => !history.includes(x));
  if (!choices.length) {
    const previous = history[0];
    history.length = 0;
    choices = pool.length === 1 ? pool : pool.filter((x) => x !== previous);
  }
  const result = choices[Math.floor(random() * choices.length)];
  history.unshift(result);
  history.length = Math.min(history.length, pool.length);
  return result;
}

export function rosterFor(pool, size, rating, history, random = Math.random) {
  const rows = new Map();
  let budget = Math.max(1, size * [0.65, 1, 1.6, 2.25][rating]);
  while (pool.length && budget > 0.34 && rows.size < 40) {
    const available = pool.filter((x) => (rows.get(x.key)?.count || 0) < 20);
    const fits = available.filter((x) => x.weight <= budget + 0.15);
    if (!fits.length && rows.size) break;
    const min = Math.min(...available.map((x) => x.weight));
    const choice = fits.length
      ? fits
      : available.filter((x) => x.weight === min);
    if (!choice.length) break;
    const fresh = choice.filter((x) => !rows.has(x.key));
    const keys = (fresh.length ? fresh : choice).map((x) => x.key);
    const recent = history.filter((k) => keys.includes(k));
    const key = draw(keys, recent, random);
    history.unshift(key);
    history.length = Math.min(60, history.length);
    const { name, weight, uuid, pregenId } = choice.find((x) => x.key === key);
    const row = rows.get(key) ?? {
      key,
      name,
      weight,
      uuid,
      pregenId,
      count: 0,
    };
    row.count++;
    rows.set(key, row);
    budget -= weight;
  }
  return rows;
}

// Thematic layouts, not a random roll on the core book tables.
// The first two floors are the shared lobby. A single longest route leads to root.
export function architecture(
  mission,
  rating,
  history = {},
  random = Math.random,
) {
  const [, , device, command, file, text, palette] = missions[mission];
  const dv = 6 + 2 * rating;
  const pick = (slot, pool) => draw(pool, (history[slot] ??= []), random);
  const lobby = pick("lobby", ["file", "password", "skunk", "wisp", "killer"]);
  const first = pick(
    "first",
    ["raven", "scorpion", "asp", "wisp", "skunk"].filter((k) => k !== lobby),
  );
  const boss = pick(
    "boss",
    [
      ["raven", "wisp", "scorpion"],
      ["hellhound", "liche", "killer", "asp"],
      ["kraken", "sabertooth", "hellhound", "liche"],
      ["giant", "dragon", "kraken", "hellhound"],
    ][rating].filter((k) => k !== first),
  );
  const order = pick("route", [0, 1, 2, 3]);
  const nodes = [];
  const add = (parent, kind, extra = {}) => {
    const id = "floor" + (nodes.length + 1);
    nodes.push({ id, parent, kind, dv, ...extra });
    return id;
  };
  const entry =
    lobby === "password"
      ? add("", "password", { dv: 6 })
      : lobby === "file"
        ? add("", "file", {
            dv: 6,
            name: "Смена",
            text: "Дежурный пульт — " + device,
          })
        : add("", "blackice", { ice: lobby });
  const fork =
    lobby === "password"
      ? add(entry, "file", {
          dv: 6,
          name: "Смена",
          text: "Дежурный пульт — " + device,
        })
      : add(entry, "password", { dv: rating ? 8 : 6 });
  const control = { name: device, device: "manual", command };
  const data = { name: file, text };
  const prize = (parent, isFile) =>
    isFile ? add(parent, "file", data) : add(parent, "controlnode", control);
  const layout = pick("layout", [0, 1, 2, 3]);
  const branch = () => {
    const side = rating ? add(fork, "blackice", { ice: first }) : fork;
    prize(side, order % 2 === 0);
  };
  if (layout % 2 === 0) branch();
  let main = fork;
  if (layout === 1)
    main = add(main, "file", {
      name: "Журнал доступа",
      text: "Проверка канала — " + device,
    });
  if (layout === 2)
    main = add(main, "controlnode", {
      name: "Освещение",
      command: "Погасить свет",
      device: "manual",
    });
  if (order < 2) main = add(main, "password");
  const support =
    rating >= 2
      ? pick(
          "support",
          ["killer", "raven", "wisp", "skunk"].filter((k) => k !== boss),
        )
      : "";
  main = add(main, "blackice", { ice: boss, support });
  if (order >= 2) main = add(main, "password");
  if (rating === 3)
    main = add(main, "blackice", {
      ice: pick("deep", ["sabertooth", "liche", "asp"]),
    });
  if (layout === 3)
    add(main, "file", {
      name: "План сектора",
      text: "Резервная панель — " + device,
    });
  if (layout === 3) main = add(main, "password");
  prize(main, order % 2 !== 0);
  if (layout % 2) branch();
  return { nodes, palette };
}

export function offset(i, count, formation) {
  const sign = i % 2 ? 1 : -1;
  const rank = Math.floor(i / 2);
  if (formation === 1)
    return i ? [sign * Math.ceil(i / 2), Math.ceil(i / 2)] : [0, 0];
  if (formation === 2)
    return [sign * (2 + (rank % 2)), Math.floor(rank / 2) * 2];
  if (formation === 3) {
    const angle = (Math.PI * 2 * i) / count;
    const radius = Math.max(2, Math.ceil(count / 5));
    return [
      Math.round(radius * Math.cos(angle)),
      Math.round(radius * Math.sin(angle)),
    ];
  }
  return [(i % 5) - Math.floor(Math.min(count, 5) / 2), Math.floor(i / 5)];
}

// Rectangles are in canvas pixels. Snap using Foundry grid offsets, including padded scenes.
export function placeTokens(
  tokens,
  formation,
  center,
  grid,
  bounds,
  occupied,
  snap,
) {
  const used = [...occupied];
  return tokens.map((token, i) => {
    const [dx, dy] = offset(i, tokens.length, formation);
    const width = token.width * grid,
      height = token.height * grid;
    for (let radius = 0; radius <= 16; radius++) {
      for (let x = -radius; x <= radius; x++) {
        for (let y = -radius; y <= radius; y++) {
          if (Math.max(Math.abs(x), Math.abs(y)) !== radius) continue;
          const p = snap({
            x: center.x + (dx + x) * grid,
            y: center.y + (dy + y) * grid,
          });
          if (
            p.x < bounds.x ||
            p.y < bounds.y ||
            p.x + width > bounds.x + bounds.width ||
            p.y + height > bounds.y + bounds.height
          )
            continue;
          if (
            used.some(
              (r) =>
                p.x < r.x + r.width &&
                p.x + width > r.x &&
                p.y < r.y + r.height &&
                p.y + height > r.y,
            )
          )
            continue;
          used.push({ ...p, width, height });
          return { ...token, x: p.x, y: p.y };
        }
      }
    }
    throw new Error("Нет свободного места. Сместите центр вида и повторите.");
  });
}
