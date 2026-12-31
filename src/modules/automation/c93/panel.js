import {
  card,
  skill,
  stat,
  sys,
  equipped,
  now,
  state,
  helmetIssue,
} from "../rules.js";
import { cards, skills as skillBook } from "../data.js";

import {
  profile,
  slot,
  meta,
  enabled,
  owned,
  mode,
  range,
  token,
  online,
  sizes,
  children,
  links,
  shotAmmo,
  network,
  readyPair,
  turn,
} from "./profiles.js";
import {
  bind,
  host,
  action,
  scripts,
  active,
  wearItem,
  needsHost,
  toggle,
  fits,
  socket,
  improve,
} from "./gear.js";
import { shotProfile, shotRules } from "./rolls.js";
import { threshold } from "./dv.js";
import {
  feed,
  mixed,
  combine,
  component,
  compatibleAmmo,
  unloadMixed,
  stock,
  reserve,
} from "./ammo.js";
import { instability, netBonus } from "./time.js";
const display = (v) =>
  skillBook.find(
    (s) =>
      s.name === v.name ||
      s.id === v._stats?.compendiumSource?.split(".").at(-1),
  )?.ru ?? v.name;
const contexts = {
  14: ["hide"],
  25: ["concealed"],
  59: ["glow", "hearing"],
  60: ["covered"],
  63: ["link", "mounted"],
  66: ["ambush"],
  74: ["drone"],
  76: ["sync"],
  77: ["hearing"],
  78: ["hearing"],
  79: ["hazard", "hearing"],
  82: ["small", "hearing"],
  86: ["sing"],
  113: ["throw"],
  119: ["dual"],
  124: ["kinetic"],
  128: ["spring"],
  130: ["braindance"],
  133: ["hearing"],
  136: ["ownMemory", "engramMemory", "engramSkill", "witness"],
};
const labels = {
  sing: "Использую синтезатор голоса",
  hide: "Прячу этот ПП под одеждой",
  concealed: "Оружие скрыто",
  glow: "Включить подсветку",
  hearing: "Проверка на слух",
  covered: "Хром под одеждой",
  link: "Управление через разъём",
  mounted: "Оружие на машине",
  ambush: "Обнаружить засаду",
  drone: "Управление дроном",
  sync: "Использовать помощь сети",
  hazard: "Найти ловушку или механизм",
  small: "Ищу мелкий или скрытый объект",
  throw: "Бросаю предмет этой рукой",
  dual: "Парный удар",
  kinetic: "Уклониться от удара за ТЕЛ",
  spring: "Усилить износ при пробитии",
  braindance: "Работа с брейндансом",
  ownMemory: "Свои воспоминания",
  engramMemory: "Память энграммы",
  engramSkill: "Навыки энграммы",
  witness: "Свидетель выживания",
};
const skills = {
  14: ["Conceal/Reveal Object"],
  25: ["Wardrobe & Style"],
  48: ["Pilot Air Vehicle"],
  59: ["Wardrobe & Style", "Stealth"],
  60: ["Wardrobe & Style"],
  63: ["Drive Land Vehicle", "Pilot Air Vehicle"],
  66: ["Perception", "Evasion"],
  74: ["Electronics/Security Tech"],
  76: ["Perception"],
  77: ["Perception"],
  78: ["Perception", "Lip Reading", "Conceal/Reveal Object"],
  79: ["Perception", "Conceal/Reveal Object"],
  82: ["Perception", "Lip Reading"],
  86: ["Acting", "Play Instrument", "Resist Torture/Drugs"],
  93: ["Endurance"],
  104: ["Perception"],
  113: ["Athletics"],
  124: ["Evasion"],
  130: ["Basic Tech", "Electronics/Security Tech"],
  131: ["Library Search"],
  133: ["Perception", "Lip Reading"],
  134: ["Weaponstech", "Basic Tech", "Cybertech"],
};
const stats = {
  int: "Интеллект",
  ref: "Реакция",
  dex: "Ловкость",
  tech: "Техника",
  cool: "Харизма",
  will: "Воля",
  luck: "Удача",
  move: "Скорость",
  body: "Телосложение",
  emp: "Эмпатия",
};
async function roll(a, i, b) {
  const r = await i.createRoll("skill", a, { corgoTarget: token(b) ?? b });
  await i.confirmRoll(r);
  await r.roll();
  r.entityData = { actor: a.id, item: i.id, token: a.token?.id };
  const { default: chat } = await import("../../chat/cpr-chat.js");
  await chat.RenderRollCard(r);
  return display(i) + " • " + r.resultTotal;
}
export function controls(a, b, i, ui) {
  const { sel, btn, choice, line, part, note, metric, pairs, remain, send } =
    ui;
  const n = profile(i),
    g = slot(i),
    list = owned(a),
    m = meta(a),
    on = online(a, i),
    data = cards[n],
    el = [];
  const acts = (label, kind, primary = false) =>
    btn(label, (f) => action(i, kind, f), primary);
  const choose = (k, text, things, val) => choice(k, text, pairs(things), val);
  const linked = a.items.get(g.host) ?? links(a, i)[0];
  const uses = on || i.type === "ammo" || n === 14;
  const visible = enabled(i);
  const issue = helmetIssue(i);
  const status = !visible
    ? "Выключено в настройках"
    : on
      ? issue
        ? game.i18n.localize("CPR.cityTools.inactive")
        : "Активно"
      : i.type === "ammo"
        ? "В запасе"
        : "В рюкзаке";
  const header = part(
    "Снаряжение",
    line(
      choice(
        "gear",
        "Предмет CORGO",
        pairs(list.filter((v) => card(v) !== undefined)),
        i.id,
        true,
      ),
      btn("Карточка", () => {
        i.sheet.render(true);
      }),
    ),
    metric(
      status,
      "Стр. " + data.page,
      linked?.name,
      g.end && remain(g.end),
      g.pending && remain(g.until),
    ),
    note(data.note),
  );
  if (!visible) return header;
  const main = [];
  if (
    (i.system.equipped !== undefined && i.type !== "cyberware" && !g.socket) ||
    (i.type === "cyberware" &&
      (!on || [129, 130, 131, 132, 133, 134].includes(n)))
  )
    main.push(
      btn(
        g.hanging
          ? "Подготовить за действие"
          : on
            ? "Снять"
            : i.type === "cyberware" && n < 129
              ? "Установить"
              : i.type === "weapon"
                ? "Взять в руки"
                : "Надеть",
        () => wearItem(i),
        !on,
      ),
    );
  if (n === 6 && linked)
    main.push(
      btn(g.off ? "Включить параллакс" : "Использовать обычный прицел", () =>
        active(i, { off: !g.off }),
      ),
    );
  if ([28, 31].includes(n))
    main.push(
      btn(i.flags?.[sys]?.mounted ? "Снять с опоры" : "На опору", () =>
        i.setFlag(sys, "mounted", !i.flags?.[sys]?.mounted),
      ),
    );
  if ([46, 47, 48, 92].includes(n))
    main.push(
      acts((g.closed ?? n === 48) ? "Открыть лицо" : "Закрыть лицо", "visor"),
    );
  if (g.jam > 0) main.push(acts("Устранить задержку • " + g.jam, "jam", true));
  if (g.damaged)
    main.push(
      game.user.isGM
        ? btn("Завершить ремонт", () => active(i, { damaged: false }))
        : note("Нужен ремонт у техника"),
    );
  if (m.flames) main.push(acts("Потушить себя", "extinguish"));
  if (n === 93)
    main.push(
      acts(
        m.breath
          ? "Вдохнуть • " + remain(m.breath)
          : "Задержать дыхание • " + 2 * stat(a, "body") + " мин",
        "breath",
      ),
    );
  if (n === 118) main.push(acts("Прыгнуть к цели", "leap"));
  if (n === 121)
    main.push(btn("Захватить моноструной", () => send("gear", { id: i.id })));
  if (n === 30) main.push(acts("Зарядить за половину движения", "charge"));
  if (n === 19 || n === 55)
    main.push(btn("Сменить ствол", () => send("gear", { id: i.id })));
  if (n === 76)
    main.push(btn("Соединить / отключить", () => send("sync", { id: i.id })));
  if (main.length) el.push(line(...main));
  if ([53, 48, 135].includes(n))
    el.push(
      note(issue ? game.i18n.localize(issue) : "Программный бонус активен"),
    );
  if (n === 76)
    el.push(
      note(
        "В радиусе сети • " +
          network(a)
            .map((v) => v.name)
            .join(", "),
      ),
    );
  if (n === 86)
    el.push(
      note("Встроены анализатор вкуса, носовые фильтры и синтезатор голоса."),
    );
  if (n === 71)
    el.push(
      note(
        netBonus(a)
          ? "Следующий Интерфейс +1"
          : m.netReady > now()
            ? "Перезарядка • " + remain(m.netReady)
            : "Готов к перехвату ошибки",
      ),
    );
  if (n === 117)
    el.push(
      note(
        readyPair(a, 117)
          ? "Пара • хирургия +1"
          : "Для бонуса к хирургии нужна пара",
      ),
    );
  if (n === 120)
    el.push(note("Дистанция бега • " + a.system.derivedStats.run.value + " м"));
  if (n === 68)
    el.push(
      line(
        choose(
          "other",
          "Навык союзника",
          (b?.itemTypes?.skill ?? []).filter((v) => v.system.stat === "tech"),
        ),
        btn("Помочь", (f) => send("sync", { other: f.other, id: i.id })),
      ),
    );
  if (needsHost.includes(n)) {
    const targets = list.filter((v) => host(i, v) || linked === v);
    if (targets.length)
      el.push(
        line(
          choose("host", "Носитель или оружие", targets, linked?.id),
          btn("Подключить / снять", (f) => bind(i, a.items.get(f.host))),
        ),
      );
    else el.push(note("В рюкзаке нет совместимого носителя"));
  }
  if (n === 1 && linked) {
    const dv = linked.system.dvTable,
      sets = [
        ["DV Carbine", "DV Battle Rifle", "DV Assault Rifle"],
        ["DV Pistol", "DV Snubnose Pistol", "DV Long-Barrel Pistol"],
        ["DV SMG", "DV Subcompact SMG", "DV Long-Barrel Pistol [SMG]"],
        ["DV Grenade Launcher", "DV Rocket Launcher"],
        ["DV Shortbow", "DV Bows & Crossbows"],
      ],
      names = [
        ["Карабин", "Боевая винтовка", "Штурмовая винтовка"],
        ["Пистолет", "Короткий", "Длинный"],
        ["ПП", "Компактный ПП", "Длинный"],
        ["Гранатомёт", "Ракетница"],
        ["Короткий лук", "Лук и арбалет"],
      ],
      idx = sets.findIndex((t) => t.includes(dv));
    if (idx >= 0)
      el.push(
        line(
          choice(
            "table",
            "Профиль",
            sets[idx]
              .map((v, j) => [v, names[idx][j]])
              .filter((v) => v[0] !== dv),
            g.from,
          ),
          btn("Сменить за минуту", (f) =>
            send("gear", { id: i.id, other: linked.id, table: f.table }),
          ),
        ),
      );
    else if (!linked.system.isRanged)
      el.push(
        btn("Сменить рукоять за минуту", () =>
          active(i, { until: now() + 60, extended: !g.extended }),
        ),
      );
  }
  if (sizes[n]) {
    const fitted = [...children(a, i)]
        .map((id) => a.items.get(id))
        .filter(
          (v) =>
            v && slot(v).socket === i.id && !(n === 126 && card(v) === 125),
        ),
      options = fits(a, i);
    if (options.length)
      el.push(
        line(
          choose("fitting", "Совместимые предметы", options),
          btn("Вставить", (f) => socket(i, a.items.get(f.fitting))),
        ),
      );
    if (fitted.length)
      el.push(
        line(
          choose("installed", "Установлено", fitted),
          ...([126, 127].includes(n)
            ? [acts(g.open ? "Спрятать" : "Выдвинуть", "pop")]
            : []),
          btn("Извлечь", (f) => socket(i, a.items.get(f.installed))),
        ),
      );
    if (!options.length && !fitted.length)
      el.push(
        note(
          "Свободных мест • " +
            (n === 82 ? 4 : sizes[n]) +
            " • подходящих предметов пока нет",
        ),
      );
  }
  if (n === 106)
    el.push(
      line(
        choice(
          "hack",
          "Скрипт",
          scripts.map((v) => [
            v.id,
            game.i18n.localize(v.nameKey) + " • СЛ " + v.dv,
          ]),
          g.quickhack,
        ),
        acts("Загрузить за 4 ч", "load"),
        acts("Зарядить", "charge"),
        btn("Выгрузить", () => active(i, { quickhack: null, end: null })),
      ),
    );
  if ([39, 40].includes(n)) {
    const opts = pairs(list.filter(component));
    if (opts.length >= 2)
      el.push(
        line(
          ...Array.from({ length: n === 40 ? 3 : 2 }, (_, j) =>
            choice(
              "part" + j,
              "Компонент " + (j + 1),
              j === 2 ? [["", "Без третьего"], ...opts] : opts,
              opts[j]?.[0],
            ),
          ),
          btn(
            "Собрать",
            (f) =>
              combine(
                i,
                [f.part0, f.part1, f.part2]
                  .filter(Boolean)
                  .map((id) => a.items.get(id)),
              ),
            true,
          ),
        ),
      );
    else
      el.push(
        note("В рюкзаке нужны патроны одного калибра с разными эффектами"),
      );
  }
  if (mixed(i)) {
    const options = list.filter(
      (v) => compatibleAmmo(i, v) && v.system.amount > 0,
    );
    const max =
      n === 55
        ? Math.min(options.length, i.getMagazineCapacity())
        : Math.min(options.length, 5);
    const rows = stock(i);
    el.push(
      metric(
        "Магазин " +
          (reserve(i) + i.system.magazine.value) +
          " / " +
          i.getMagazineCapacity(),
        "Загрузка " + (g.step ?? 0) + " / " + (n === 55 ? 1 : 3),
      ),
    );
    if (rows.length)
      el.push(
        line(
          ...rows.map((v) =>
            btn(
              a.items.get(v.id)?.name + " × " + v.count,
              () => feed(i, a.items.get(v.id)),
              v.id === shotAmmo(i).ammo?.id,
            ),
          ),
          btn("Разрядить", () => unloadMixed(i)),
        ),
      );
    if (max)
      el.push(
        line(
          ...Array.from({ length: max }, (_, j) =>
            choice(
              "load" + j,
              "Тип " + (j + 1),
              [...(j ? [["", "—"]] : []), ...pairs(options)],
              sel["load" + j] ?? "",
            ),
          ),
          btn(
            "Зарядить поровну",
            (f) => {
              const batch = Array.from({ length: max }, (_, j) => {
                sel["load" + j] = f["load" + j];
                return a.items.get(f["load" + j]);
              }).filter(Boolean);
              return feed(i, batch[0], true, batch);
            },
            true,
          ),
        ),
      );
  }
  if (uses && contexts[n])
    el.push(
      line(
        ...contexts[n].map((k) =>
          btn(
            (mode(a, k) ? "✓ " : "") + labels[k],
            () => toggle(a, k),
            mode(a, k),
          ),
        ),
      ),
    );
  if (uses && skills[n])
    el.push(
      line(
        ...skills[n]
          .map((v) => skill(a, v))
          .filter(Boolean)
          .map((v) => btn(display(v), () => roll(a, v, b))),
      ),
    );
  if (n === 136) {
    const r = state(a).relic;
    el.push(
      metric(
        r?.awake ? "СТАБ " + r.stab : r ? "Ожидание" : "Ожидает активации",
        r?.at && remain(r.at),
        r?.engramUntil && "Энграмма • " + remain(r.engramUntil),
      ),
    );
    if (game.user.isGM)
      el.push(
        line(
          btn(r?.awake ? "Учесть отдых" : "Активировать", () =>
            send("gear", { id: i.id }),
          ),
          ...(r?.stab < 8 ? [btn("Приступ", () => instability(a))] : []),
        ),
      );
    if (r?.awake && r.stab < 10) {
      const points = (r.stab < 1 ? 6 : 2) - (r.spent ?? 0),
        all = a.itemTypes.skill;
      if (points > 0)
        el.push(
          line(
            choice(
              "stat",
              "Осталось очков • " + points,
              Object.entries(stats).filter(
                ([k]) => a.system.stats[k]?.value < 10,
              ),
            ),
            btn("Повысить", (f) => improve(a, f, "stat")),
          ),
        );
      if ((r.stab < 6 && !r.four) || (r.stab < 2 && !r.ten))
        el.push(
          line(
            choose(
              "lose",
              "Забыть",
              all.filter((v) => v.system.level >= 4),
            ),
            choose("gain", "Освоить", all),
            ...(!r.four
              ? [
                  choose("gain2", "Второй навык", all),
                  btn("Два до 4", (f) => improve(a, f, "four")),
                ]
              : []),
            ...(r.stab < 2 && !r.ten
              ? [btn("Один до 10", (f) => improve(a, f, "ten"))]
              : []),
          ),
        );
    }
  }
  const weapons = list.filter(
    (v) =>
      (v.type === "weapon" ||
        (v.system?.isWeapon && ![126, 127].includes(card(v)))) &&
      v.system.damage &&
      v.system.damage !== "0" &&
      online(a, v) &&
      (!slot(v).socket || slot(a.items.get(slot(v).socket)).open),
  );
  const selected =
    weapons.find((v) => v.id === sel.gun) ??
    weapons.find((v) => v === i || v === linked) ??
    weapons[0];
  const fight = [];
  if (selected) {
    const d = range(token(a), token(b)),
      aim = shotProfile(a, selected, "attack", { target: b, d }),
      x = shotRules(a, selected);
    const attack = (mode, title) =>
      btn(
        title,
        (f) =>
          send("duel", { id: selected.id, mode, evade: f.defend === "yes" }),
        mode === "attack",
      );
    fight.push(
      line(
        choice("gun", "Оружие", pairs(weapons), selected.id, true),
        choice(
          "defend",
          "Защита цели",
          [
            ["no", "По дальности"],
            ["yes", "Уклонение"],
          ],
          sel.defend,
        ),
      ),
      metric(
        a === b ? "Выберите цель вверху окна" : b.name,
        d === null ? "Нет дальности" : d.toFixed(1) + " м",
        x.ranged
          ? "СЛ " + (threshold(aim.dv, d) ?? "—")
          : "До " + x.reach + " м",
        x.ranged && "Заряд " + selected.system.magazine?.value,
        ...aim.bonuses.map(
          (v) => v.source + " " + (v.value > 0 ? "+" : "") + v.value,
        ),
      ),
    );
    fight.push(
      line(
        attack("attack", "Атака"),
        attack("aimed", "В голову"),
        ...(selected.system.fireModes?.autoFire
          ? [attack("autofire", "Очередь")]
          : []),
        ...(card(selected) === 30 && m.bolt === turn()
          ? [attack("charged", "Заряженный")]
          : []),
      ),
    );
  }
  if ([28, 123].includes(n)) {
    const walls = [...(globalThis.canvas?.scene?.walls ?? [])].filter(
      (v) => v.getFlag(sys, "npcCover")?.hp,
    );
    if (walls.length)
      fight.push(
        line(
          choice(
            "wall",
            "Укрытие",
            walls.map((v) => [
              v.id,
              "Секция " +
                v.id.slice(-4) +
                " • " +
                v.getFlag(sys, "npcCover").hp +
                " ПЗ",
            ]),
            globalThis.canvas?.walls?.controlled?.[0]?.id,
          ),
          btn("Пробить", (f) => send("cover", { id: i.id, wall: f.wall })),
        ),
      );
  }
  if (a !== b) {
    const guns = owned(b).filter((v) => v.type === "weapon" && equipped(v));
    if (guns.length)
      fight.push(
        line(
          choose("otherGun", "В руках цели", guns),
          btn("Выбить", (f) =>
            send("duel", { id: i.id, mode: "disarm", other: f.otherGun }),
          ),
        ),
      );
  }
  return (
    header +
    part(
      data.ru,
      ...el,
      ...(!el.length
        ? [note("Срабатывает автоматически при использовании.")]
        : []),
    ) +
    (fight.length ? part("Бой • атака и урон", ...fight) : "")
  );
}
