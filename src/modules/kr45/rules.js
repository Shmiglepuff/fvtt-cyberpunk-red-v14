export const speeds = [60, 40, 20, 15, 10, 8];
export const moves = [
  ["Позиционирование", 0],
  ["Удержать позицию", 0],
  ["Отступить", 0],
  ["Закись азота", 13],
  ["Подтянуться ближе", 13],
  ["Манёвр PIT", 15],
  ["Выйти вперёд", 17],
  ["Таран", 17],
];
export function ensure(test, msg) {
  if (!test) throw new Error(msg);
}
export function band(one, two) {
  const gap = Math.max(1, Math.abs(one.x - two.x)),
    max = [0, 6, 12, 25, 50, 100, 200, 400, 800];
  if (gap > 8) return "Свыше 800 м";
  const from = gap === 1 ? 0 : max[gap - 1] + 1,
    close = one.close || two.close;
  return `${gap} кл. · ${from}–${max[gap]} м · прыжок ${close ? from : max[gap]} м${close && gap === 1 ? " · ближний бой" : ""}`;
}
export function position(car) {
  return (
    [13, 15, 17, 21, 24, 29][
      speeds.indexOf(car.speed) + Number(car.low) + Number(!!car.pit)
    ] ?? null
  );
}
export function drive(car, target, action, success) {
  ensure(!car.crash, "Машина выбыла из погони");
  if (action < 3) {
    ensure(!car.done, "Позиция уже выбрана");
    car.done = true;
    if (!position(car)) {
      car.crash = true;
      return "Авария · СКО ниже 8";
    }
    car.x += action === 2 ? -1 : action === 0 && success ? 1 : 0;
  } else {
    ensure(!car.used && !car.done, "Действие уже потрачено или раунд завершён");
    ensure(car.base >= 9, "При базе ниже 9 стандартное действие недоступно");
    if (action >= 5)
      ensure(
        target &&
          target !== car &&
          !target.crash &&
          Math.abs(target.x - car.x) <= 1,
        "Нужна соседняя цель",
      );
    if (action === 5)
      ensure(!target.done, "Выполните манёвры до позиционирования цели");
    car.used = true;
    if (action === 3) car.x++;
    if (!success) return "ГМ выбирает откат или потерю контроля";
    if (action === 4) car.close = true;
    if (action === 5) target.pit = true;
    if (action === 6) car.x = target.x + 1;
    if (action === 7)
      return "Таран · разрешите столкновение по правилам транспорта";
  }
  return "Позиция " + car.x;
}
export function service(price, big, life, role) {
  const level = (big ? [20000, 50000, 100000] : [500, 1000, 5000]).filter(
    (v) => price >= v,
  ).length;
  return {
    auto: life + role >= level,
    dv: [13, 15, 17, 21][level],
    minutes: [30, 60, 180, 1440][level],
  };
}
export function convert(wa, low) {
  return wa >= 1 ? "excellent" : low ? "poor" : "standard";
}
export function damage(body) {
  return body >= 11 ? 4 : body >= 7 ? 3 : body >= 5 ? 2 : 1;
}
export function cluePool(int, will) {
  return 10 + 5 * Math.ceil((int + will) / 2);
}
export const clues = [
  ["Аудит", 3],
  ["Вскрытие", 4, "Повреждение тела · дальнейшие проверки −4"],
  ["Выслеживание", 2],
  ["Дешифровка", 2],
  ["Допрос", 3, "Повтор закрыт для всей команды"],
  ["Исследование", 2],
  ["Наблюдение", 2],
  ["Слежка", 3, "Цель насторожена или агрессивна"],
  ["Сплетни", 2],
  ["Криминалистика", 4, "Улика уничтожена"],
  ["Химический анализ", 3, "Образец уничтожен"],
  ["Цифровой поиск", 4, "Устройство надо починить"],
];
export function derby(d, team, mode) {
  ensure(!d.winner, "Джем завершён");
  if (mode === 0) ensure(d.round > 2, "Два раунда разминки без контакта");
  const key = mode === 0 ? "points" : "fouls";
  if (mode < 2) d[key][team]++;
  if (mode === 2 || d.fouls[team] >= 10 || d.points[team] >= 10) {
    const victor = mode === 0 ? team : 1 - team;
    d.winner = victor + 1;
    d.wins[victor]++;
  }
  return d;
}
export function weather(season, d, special, duration) {
  const [temp, sky] = [
    [
      [2, 4, 4, 10, 10, 15],
      [0, 3, 1, 1, 4],
    ],
    [
      [4, 10, 10, 10, 15, 21],
      [0, 2, 1, 2, 5],
    ],
    [
      [15, 21, 21, 21, 27, 32],
      [2, 0, 1, 1, 0],
    ],
    [
      [4, 15, 15, 15, 15, 27],
      [3, 0, 1, 1, 0],
    ],
  ][season];
  const regular = [
    "Ясно",
    "Пасмурно",
    "Лёгкий дождь",
    "Лёгкий дождь или мокрый снег",
    "Ливень или мокрый снег",
    "Сильный дождь",
  ];
  const event = [
    "Радиоактивный ураган",
    "Пепельный шторм",
    "Наводнение",
    "Кровавый дождь",
    "Кислотный дождь",
    "Смертоносная гроза",
    "Инверсионный смог",
    season === 0 ? "Похолодание" : "Потепление",
    "Песчаная буря",
    "Блэкаут",
  ][special - 1];
  const time = [1, 2, 6, 9].includes(special)
    ? duration * 10 + " мин"
    : [4, 5].includes(special)
      ? duration + " ч"
      : duration + " дн.";
  return `+${temp[d - 1]} °C · ${d === 6 ? event + " · " + time : regular[sky[d - 1]]}`;
}
export function news(z, type, opening, middle, end, pick) {
  const off = type * 4;
  const options =
    type === 0
      ? [end + 1]
      : type === 1
        ? [[1, 2], [1, 2, 6], [1, 2, 6], [3, 4, 5], [3, 4, 5], [6]][end]
        : ([[6], null, null, [4], [4], null][end] ?? [1, 2, 3, 4, 5, 6]);
  const n = options[pick % options.length] - 1;
  return [z[off + 3][n], z[off][opening], z[off + 1][middle], z[off + 2][end]]
    .map((t) => t.trim())
    .join("\n\n");
}
export function improve(h, i, beds) {
  const level = h.levels[i] || 0;
  ensure(h.ip >= 40, "Нужно 40 ОУ ШК");
  ensure(
    level < (i === 5 ? 11 : i === 6 ? beds + 1 : 2),
    "Достигнут предел модернизации",
  );
  h.ip -= 40;
  h.levels[i] = level + 1;
}
export function revive(elf) {
  if (elf.gold < 2000) elf.sick = true;
  else {
    elf.gold -= 2000;
    elf.sick = false;
  }
}
export function repair(hp, max, ok) {
  return ok ? max : Math.max(hp, Math.ceil(max / 2));
}
export function matchScore(attack, dv) {
  return attack > dv;
}
