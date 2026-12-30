import {
  requireThat as ok,
  day,
  week,
  now,
  round,
  number,
  state,
  skillName,
  backup,
  cred,
  extra,
} from "./rules.js";
import {
  rank,
  role,
  die,
  put,
  pay,
  ready,
  clock,
  check,
  ask,
} from "./actions.js";
import { ledgerChange } from "../actor/blocks/actor-ledger.js";
import { defaults } from "./data.js";
export function abilities(i, k) {
  const current = i?.system?.abilities ?? [];
  return defaults[k].map(
    (base) => current.find((v) => v.name === base.name) ?? base,
  );
}
export const titles = {
  rockerboy: "Рокербой",
  exec: "Корпорат",
  nomad: "Кочевник",
  media: "Медиа",
  tech: "Техник",
  medtech: "Медтех",
  lawman: "Законник",
  solo: "Соло",
  netrunner: "Нетраннер",
  fixer: "Фиксер",
};
export const options = {
  solo: [
    "Отражение урона",
    "Защита от провала",
    "Инициатива",
    "Точная атака",
    "Слабое место",
    "Обнаружение угроз",
  ],
  medtech: ["Криосистемы", "Фармакология", "", "Хирургия", ""],
  tech: ["Производство", "Полевой ремонт", "Изобретения", "Модернизации"],
};
export const slots = (r) => [3, 5, 9].filter((n) => n <= r).length;
export const nets = (r) => 2 + Math.floor((r - 1) / 3);
export async function ability(a, k, f, b) {
  const r = rank(a, k),
    i = role(a, k),
    x = state(a),
    when = now(),
    cycle = Math.floor(when / week);
  ok(r > 0 && r <= 10, "Нет активной роли");
  const title = String(f.title ?? "")
      .trim()
      .slice(0, 80),
    op = f.op;
  if (options[k]) {
    const arr = abilities(i, k).map((v, j) => ({
      ...v,
      rank: options[k][j]
        ? number(f["v" + j], 0, k === "medtech" && j !== 3 ? 5 : 10)
        : 0,
    }));
    const sum = arr.reduce((s, v) => s + v.rank, 0),
      cap = r * (k === "tech" ? 2 : 1);
    ok(sum <= cap, "Превышен бюджет роли");
    if (k === "tech")
      ok(
        arr.every((v) => v.rank <= r),
        "Каждое направление растёт максимум на 1 за ранг",
      );
    if (k === "solo")
      ok(
        arr.every((v) => !(v.rank % v.bonusRatio)) && arr[1].rank <= 4,
        "Распределите очки кратно стоимости бонуса",
      );
    if (k === "medtech") {
      arr[2].rank = arr[0].rank + arr[1].rank;
      arr[4].rank = 2 * arr[3].rank;
      ok(arr[4].rank <= 10, "Хирургия • максимум 5 очков");
    }
    if (k === "solo" && clock()) ready(a);
    await put(a, k === "solo" ? { act: clock() } : {}, {
      items: [
        {
          _id: i.id,
          "system.abilities": [
            ...arr,
            ...i.system.abilities.filter(
              (v) => !arr.some((t) => t.name === v.name),
            ),
          ],
        },
      ],
    });
    return "Распределено • " + sum + " / " + cap;
  }
  if (k === "rockerboy") {
    ok(!game.combat?.started, "В бою нельзя заводить фанатов");
    ok(title, "Укажите имя или группу");
    const target = number(f.size, 1, 9999),
      dv = target === 1 ? 8 : target <= 6 ? 10 : 12;
    const fans = x.fans ?? [],
      seen = fans.some((v) => v.title === title);
    ok(!seen, "Эта группа уже есть в списке");
    const total = r + (await die("1d10red")) + extra(a);
    if (total > dv) await put(a, { fans: [{ title, target }, ...fans] });
    return `Влияние • ${total} против ${dv} • ${total > dv ? "добавлено фанатов " + target : "без перемен"}`;
  }
  if (k === "media") {
    if (op === "publish") {
      ok(title, "Дайте название материалу");
      const d = await die("1d10"),
        threshold = cred(r, !!f.easy, number(f.evidence));
      const line = `${title} • ${d} из ${threshold} • ${d <= threshold ? "аудитория поверила" : "не убедило"}`;
      await put(a, { stories: [line, ...(x.stories ?? [])].slice(0, 25) });
      return line;
    }
    const passive = op === "passive",
      count = x.rumors?.cycle === cycle ? x.rumors.count : 0;
    if (passive) ok(count < 2, "Две проверки на этой неделе уже сделаны");
    const sk = a.items.get(f.skill),
      n = passive
        ? r + extra(a) + (await die("1d10red"))
        : await check(a, skillName(sk), sk.system.stat),
      dv = (passive ? [7, 9, 11, 13] : [13, 15, 17, 21]).filter(
        (j) => n > j,
      ).length;
    const result =
      "Слухи • " +
      n +
      " • " +
      ["ничего", "смутные", "обычные", "существенные", "подробные"][dv];
    await put(a, { rumors: { cycle, count: count + Number(passive), result } });
    return result;
  }
  if (k === "lawman") {
    if (op === "end") {
      ok(game.user.isGM, "Закрывает ведущий");
      await put(a, { backup: null });
      return "Вызов закрыт";
    }
    ready(a);
    ok(!x.backup, "Вызов ещё активен");
    ok(!round() || round() !== x.call, "Повторите в следующем раунде");
    const roll = await die("1d10"),
      eta = roll <= r ? await die("1d6") : 0;
    const crew = eta
      ? {
          ...backup(r, eta),
          battle: game.combat?.id ?? null,
          round: (game.combat?.round ?? 0) + eta,
          at: when + eta * 3,
          arrived: false,
        }
      : null;
    await put(a, { act: clock(), call: round(), backup: crew });
    return `${roll} против ранга ${r} • ${eta ? "прибытие через " + eta + " раундов" : "нет ответа"}`;
  }
  if (k === "exec") {
    const staff = foundry.utils.deepClone(x.staff ?? []),
      j = Number(f.member),
      member = staff[j];
    let bill = {},
      result = "Группа обновлена";
    if (op === "add") {
      ok(title && staff.length < slots(r), "Проверьте имя и свободные места");
      staff.push({ title, loyalty: 1 + (await die("1d6")) });
    } else {
      ok(member, "Выберите подчинённого");
      if (op === "test") {
        ok(game.user.isGM, "Проверяет ведущий");
        const n = await die("1d6");
        return `${n} против ${member.loyalty} • ${member.loyalty <= 0 ? "саботаж" : n <= member.loyalty ? "выполнит" : "может отказаться"}`;
      }
      if (op === "replace") {
        ok(title, "Укажите замену");
        bill = pay(a, 200, "Найм");
        staff[j] = { title, loyalty: 1 };
      } else if (op === "session") {
        ok(game.user.isGM, "Только ведущий");
        member.loyalty = Math.min(10, member.loyalty);
        if (member.loyalty < 0) member.gone = true;
      } else {
        ok(!member.gone, "Сотрудник ушёл");
        const d = number(f.delta, -8, 6);
        if (f.bonus) bill = pay(a, 200, "Поощрение");
        if (f.share)
          bill = pay(a, Math.ceil(number(f.size, 1) / 5), "Доля 20%");
        member.loyalty += d;
        member.log = [
          {
            at: now(),
            delta: d,
            note: f.share
              ? "Доля 20%"
              : f.bonus
                ? "Бонус 200 €$"
                : d === 1
                  ? "Похвала"
                  : d === 4
                    ? "Поддержка"
                    : title || "Взыскание",
          },
          ...(member.log ?? []),
        ].slice(0, 30);
        result = "Лояльность • " + member.loyalty;
      }
    }
    await put(a, { staff }, bill);
    return result;
  }
  if (k === "fixer") {
    if (op === "pay") {
      const quote = x.quote;
      ok(quote, "Нет предложения");
      const bill =
        quote.value < 0
          ? pay(a, -quote.value, quote.title)
          : ledgerChange(a, "wealth", quote.value, quote.title);
      await put(a, { quote: null }, bill);
      return "Расчёт • " + quote.value + " €$";
    }
    ok(b && a.uuid !== b.uuid, "Выберите контрагента");
    const n = await check(a, "Trading", "cool", r),
      opp = await check(b, "Trading", "cool", rank(b, "fixer")),
      base = number(f.size, 1);
    ok(op !== "job" || r >= 5, "Заказы доступны с 5 ранга");
    const pct = n > opp ? (op === "job" || r === 10 ? 20 : 10) : 0,
      sign = op === "buy" ? -1 : 1;
    const value = sign * Math.round(base * (1 + (sign * pct) / 100));
    await put(a, { quote: { title: "Торг • " + (title || b.name), value } });
    return `${n} против ${opp} • ${pct}% • ${value} €$`;
  }
  if (k === "nomad") {
    const fleet = foundry.utils.deepClone(x.fleet ?? []),
      j = Number(f.member),
      car = fleet[j];
    let patch = {},
      flags = {},
      result = "Автопарк обновлён";
    if (op === "add" || op === "mod") {
      ok(
        title && fleet.reduce((n, v) => n + 1 + v.mods.length, 0) < r,
        "Нужны название и свободный ранг",
      );
      if (op === "add") fleet.push({ title, mods: [], current: !fleet.length });
      else {
        ok(car, "Выберите машину");
        car.mods.push(title);
      }
    } else {
      ok(car, "Выберите машину");
      if (op === "swap") {
        ok(
          x.swap !== Math.floor(when / day) && !(car.repair > when),
          "Подмена раз в день, после ремонта",
        );
        fleet.forEach((v, z) => {
          v.current = z === j;
        });
        flags.swap = Math.floor(when / day);
      }
      if (op === "repair" || op === "rep") {
        ok(!(car.repair > when), "Ремонт уже идёт");
        car.repair = when + week;
        car.current = false;
        patch =
          op === "repair"
            ? pay(a, 500, "Ремонт транспорта")
            : {
                "system.reputation.value": Math.max(
                  0,
                  a.system.reputation.value - 1,
                ),
              };
        result = "Машина вернётся через 7 дней";
      }
    }
    await put(a, { ...flags, fleet }, patch);
    return result;
  }
  if (k === "netrunner") {
    const turn = clock() ?? "manual",
      spent = x.net?.turn === turn ? x.net.spent : 0;
    if (op === "reset") {
      ok(!clock(), "Счётчик обновится в ваш ход");
      await put(a, { net: null });
      return "Новый ход";
    }
    ok(spent < nets(r), "СЕТ-действия закончились");
    if (!spent) ready(a);
    const total = (await die("1d10red")) + r + extra(a),
      dv = number(f.dv, 0, 99);
    await put(a, { act: turn, net: { turn, spent: spent + 1 } });
    return `${title || "Интерфейс"} • ${total} против ${dv} • ${total > dv ? "успех" : "неудача"} • ${spent + 1}/${nets(r)}`;
  }
  throw Error("Неизвестная роль");
}

export async function connect(a, b, k) {
  ok(
    a && b && a !== b && game.actors.has(a.id) && game.actors.has(b.id),
    "Выберите двух разных персонажей мира",
  );
  const { getView, writePersonal, saveBoard } =
    await import("../gm-console/relations/store.js");
  const { addNode } = await import("../gm-console/relations/model.js");
  const { openBoard } = await import("../gm-console/relations/view.js");
  const view = await getView();
  ok(view?.mapId, "Нужна открытая карта и ГМ в сети");
  const kind =
    {
      rockerboy: "friend",
      media: "source",
      exec: "crew",
      lawman: "crew",
      nomad: "family",
      fixer: "job",
    }[k] ?? "job";
  const note = titles[k] + " • ранг " + rank(a, k);
  const which = game.user.isGM ? "ГМ" : "Вы и ГМ";
  if (
    !(await ask(
      "Связь • " + which,
      `${a.name} → ${b.name} • ${note}. Добавить на карту?`,
    ))
  )
    return "";
  const request = {
    from: a.id,
    to: b.id,
    kind,
    note,
    fact: "fact",
    label: "",
    directed: true,
  };
  if (game.user.isGM)
    await saveBoard(view.mapId, (board) => {
      if (
        board.links.some(
          (v) =>
            v.scope === "gm" &&
            v.from === a.id &&
            v.to === b.id &&
            v.kind === kind,
        )
      )
        return;
      addNode(board, a.id);
      addNode(board, b.id);
      board.links.push({
        ...request,
        id: foundry.utils.randomID(),
        scope: "gm",
        readers: [],
      });
    });
  else {
    ok(
      !view.links.some(
        (v) =>
          v.author === game.user.id &&
          v.from === a.id &&
          v.to === b.id &&
          v.kind === kind,
      ),
      "Уже есть личная связь",
    );
    await writePersonal({ ...request, mapId: view.mapId, action: "create" });
  }
  await openBoard(a.id, view.mapId);
  return "Связь создана • " + which;
}
export async function deploy(a) {
  const z = state(a).backup;
  ok(game.user.isGM && z?.arrived && !z.deployed, "Проверьте прибытие группы");
  const sys = game.system.id,
    label = "Подкрепление • " + a.name;
  const { skills } = await import("./data.js");
  const pack = game.packs.get(sys + ".internal_skills"),
    armor = game.packs.get(sys + ".core_armor");
  const items = await Promise.all(
    [
      "Brawling",
      "Handgun",
      "Shoulder Arms",
      "Evasion",
      "Melee Weapon",
      "Autofire",
      "Athletics",
      "Perception",
    ].map(async (n) => {
      const data = (
        await pack.getDocument(skills.find((i) => i.name === n).id)
      ).toObject();
      delete data._id;
      data.system.level = z.base - 6;
      return data;
    }),
  );
  const rawArmor = await armor.getDocuments();
  for (const loc of ["head", "body"]) {
    const candidates = rawArmor.filter(
      (i) => i.system[loc === "head" ? "isHeadLocation" : "isBodyLocation"],
    );
    const ref =
      candidates.find((i) => i.system[loc + "Location"]?.sp === z.sp) ??
      candidates.find((i) => i.system[loc + "Location"]?.sp > 0);
    const d = ref.toObject();
    delete d._id;
    d.system[loc + "Location"].sp = z.sp;
    d.system.equipped = "equipped";
    d.system.penalty = 0;
    d.name = "Группа • " + (loc === "body" ? "корпус" : "голова") + " " + z.sp;
    items.push(d);
  }
  const template = {
    name: label,
    type: "mook",
    items,
    system: {
      stats: Object.fromEntries(
        ["ref", "dex", "body", "int", "move"].map((s) => [
          s,
          { value: ["body", "move"].includes(s) ? z.move : 6 },
        ]),
      ),
      derivedStats: { hp: { max: z.health, value: z.health } },
    },
    flags: { [sys]: { backupFor: a.uuid } },
    prototypeToken: { actorLink: false },
  };
  const created = await Actor.createDocuments(
    Array.from({ length: z.count }, (_, j) => ({
      ...foundry.utils.deepClone(template),
      name: label + " " + (j + 1),
    })),
    { cprSkipWizard: true, renderSheet: false },
  );
  await put(a, { backup: { ...z, deployed: created.map((v) => v.id) } });
  return "Создано персонажей группы • " + created.length;
}
