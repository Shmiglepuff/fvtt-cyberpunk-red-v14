import {
  sys,
  applies,
  requireThat as ok,
  number,
  day,
  now,
  round,
  stat,
  hp,
  state,
  installed,
  card,
  skill,
  skillName,
  gear,
  doses,
  grip,
  shieldHost,
  equipped,
  gunShield,
  cyberarm,
  injury,
  orig,
  helmet,
} from "./rules.js";
import { cards, injuries } from "./data.js";
import {
  put,
  die,
  rank,
  pay,
  ready,
  clock,
  check,
  status,
  fight,
} from "./actions.js";
export const field = (i) => i.flags?.[sys]?.sixGear ?? {};
export const targeted = [
  "dual",
  "link",
  "fury",
  "stun",
  "marrow",
  "weak",
  "wire",
  "throw",
];
export const needs = [
  "mix2",
  "mix3",
  "socket",
  "link",
  "swap",
  "sticky",
  "battery",
  "cool",
  "poison",
  "toxin",
  "barrel",
  "hack",
  "sling",
  "slots1",
  "slots2",
  "slots5",
  "plus",
  "range",
  "shield5",
  "shield10",
  "shield15",
];
export const valued = [
  "fake",
  "charge",
  "init1",
  "init2",
  "shield5",
  "shield10",
  "shield15",
  "stun",
  "weak",
  "throw",
  "heat",
  "fury",
  "fire",
  "tech",
  "body",
  "bio",
  "cover",
  "ram",
  "cool",
  "burrow",
  "toxin",
  "fake",
  "range",
  "sight",
  "zoom",
  "bow",
  "hvap",
  "edge",
  "knee",
  "spring",
  "reroll",
  "near",
  "ranged",
  "mapping",
  "hack",
  "grip",
  "air",
  "poison",
  "sight2",
  "assist",
  "drone",
  "drive",
  "info",
  "edit",
  "smart",
  "lungs",
  "scanner",
  "pilot",
  "wardrobe",
  "style",
  "socket",
  "mask",
  "chrome",
  "frame",
  "kit",
  "scope",
  "ambush2",
  "conceal",
  "evac",
  "rear",
  "scan",
  "samurai",
  "run",
  "shell",
  "armor",
];
export const labels = {
  activate: "Активировать",
  weapon: "Открыть оружие",
  wire: "Захватить",
  mount: "Установить / снять",
  swap: "Сменить оружие",
  charge: "Зарядить",
  air: "Запуск / заправка",
  dual: "Две цели",
  battery: "Зарядить",
  relic: "Пробуждение",
  sealed: "Проверить боезапас",
  barrel: "Сменить ствол",
  reload2: "Действие перезарядки",
  reload3: "Действие перезарядки",
  weak: "Атаковать",
  fury: "Шквал",
  stun: "Нелетальный удар",
  throw: "Бросить",
  marrow: "Отметить попадание",
  nano: "Суточный ремонт",
  heal: "Ремонт",
  sticky: "Установить",
  buy20: "Купить",
  buy50: "Купить",
  buy100: "Купить",
  recoil: "Проверить отдачу",
  bow: "Выбрать травму",
  mapping: "Попадание",
  ram: "Проверить интерфейс",
  visor: "Поднять / опустить",
  visor4: "Поднять / опустить",
  visor2: "Поднять / опустить",
};
export function calculate(n, v, d, sp, count = 1) {
  const k = cards[n].mode;
  const mods = {
    conceal: -2,
    style: -2,
    init1: 1,
    init2: 2,
    drive: 1,
    assist: 2,
    ambush2: 2,
    wardrobe: 2,
    chrome: 3,
    scope: 1,
    zoom: d >= 13 && d <= 50 ? 1 : 0,
    sight: d <= 12 ? 1 : 0,
    sight2: 2,
    smart: -2,
    info: 2,
    kit: 1,
    scanner: 2,
    grip: 1,
    edit: 1,
    drone: 2,
    lungs: 2,
    pilot: 2,
    run: 8,
    shell: -5,
    knee: 5,
    samurai: 1,
  };
  if (Object.hasOwn(mods, k)) return Math.max(0, v + mods[k]);
  if (k === "fake" || k === "cool") return Math.ceil(v / 2);
  if (k === "fire") return sp >= 12 ? 0 : Math.ceil(v / 2);
  if (k === "edge" || k === "throw")
    return Math.max(0, v - (k === "edge" && sp < 11 ? 0 : Math.ceil(sp / 2)));
  if (k === "near") return Math.max(0, v - (d <= 6 ? Math.min(count, 2) : 0));
  if (k === "ranged") return Math.max(0, v - 1);
  if (k === "heat" || k === "spring") return v + 1;
  if (k === "burrow" || k === "hvap" || k === "armor")
    return Math.max(0, v - sp);
  return v;
}
const prefix = "flags." + sys + ".sixGear.";
export async function gearAction(a, b, id, f) {
  const i = a.items.get(id),
    n = card(i),
    row = cards[n];
  ok(row, "Выберите предмет CORGO");
  ok(applies(n), "Ведущий отключил эту группу правил CORGO");
  const k = row.mode,
    m = field(i),
    x = state(a),
    t = a.items.get(f.other);
  const v = number(f.value ?? 0),
    d = number(f.dist ?? 0),
    sp = number(f.sp ?? 0),
    nowR = round(),
    battle = game.combat?.started ? game.combat.id : null;
  const save = async (patch, more = {}) =>
    a.update({
      ...more,
      items: [
        {
          _id: i.id,
          ...(!Object.keys(more).length &&
          Object.values(patch).every(
            (z) => z === null || typeof z !== "object",
          ) &&
          !["last", "encounter", "step", "rounds"].some((z) =>
            Object.hasOwn(patch, z),
          )
            ? {
                [prefix + "previous"]: Object.entries(patch).map(
                  ([z, value]) => ({
                    k: z,
                    before: m[z] ?? null,
                    after: value,
                  }),
                ),
              }
            : { [prefix + "previous"]: null }),
          ...Object.fromEntries(
            Object.entries(patch).map(([z, value]) => [prefix + z, value]),
          ),
        },
        ...(more.items ?? []),
      ],
    });
  if (targeted.includes(k)) ok(b && a.uuid !== b.uuid, "Укажите другую цель");
  if (
    needs.includes(k) &&
    !gunShield(i) &&
    k !== "link" &&
    ![19, 55].includes(n) &&
    !f.discharge
  )
    ok(t && t !== i, "Выберите связанный предмет");
  if (i.type === "cyberware" && !["weapon", "socket", "frame"].includes(k))
    ok(installed(a, i), "Сначала установите имплант");
  if (k === "activate") {
    const mod =
      await import("../../night-city/cpr-night-city-2077/effects.mjs");
    await mod.activate(i);
    return "Проверьте активные эффекты и перезарядку";
  }
  if (k === "weapon") {
    i.sheet.render(true);
    return row.note;
  }
  if (k === "mount") {
    await i.setFlag(sys, "mounted", !i.flags?.[sys]?.mounted);
    return i.flags[sys].mounted ? "На опоре" : "Снято с опоры";
  }
  if (k === "wire") return fight(a, b, "wire");
  if (k === "relic") {
    if (game.user.isGM && x.relic?.awake) {
      await put(a, { relic: { ...x.relic, rest: true } });
      return "Восстановление • на 1к6 меньше при следующей проверке";
    }
    ok(
      game.user.isGM && !x.relic && hp(a).value < 1,
      "Активация ведущим при смертельном ранении",
    );
    await put(a, { ko: true, relic: { at: now() + 21600, awake: false } });
    await status(a, "unconscious", true);
    return "Пробуждение через 6 ч";
  }
  if (k === "marrow") {
    ok(nowR, "Нужен бой");
    await put(b, { offBalance: nowR });
    return "Цели −2 на уклонение";
  }
  if (k === "link") {
    ok(gear(b, n), "У цели нет такого же импланта");
    await save({ peer: b.uuid });
    return "Синхронизация • " + b.name;
  }
  if (k === "stun" || k === "throw" || k === "weak" || k === "fury") {
    ready(a);
    let damage = v,
      bonus = 0,
      pen = 1;
    ok(v > 0 && v < 300, "Укажите урон до брони");
    if (k === "throw") ok(d <= 30, "Цель дальше 30 м");
    if (k === "fury" || k === "weak") {
      ok(
        !battle || k !== "weak" || m.encounter !== battle,
        "Уязвимость уже использована",
      );
      ok(k !== "fury" || !x.hold, "При захвате нельзя");
      const sk = k === "fury" ? "Brawling" : skillName(a.items.get(f.skill)),
        s = skill(a, sk);
      ok(s, "Выберите боевой навык");
      const total = await check(a, sk, s.system.stat, -4),
        def = k === "fury" ? await check(b, "Evasion", "dex") : sp;
      await save(
        { encounter: battle },
        { ["flags." + sys + ".six.act"]: clock() },
      );
      if (total <= def) {
        if (k === "fury") await put(a, { skip: 1 });
        return `Промах • ${total} против ${def}`;
      }
      if (k === "fury")
        damage =
          Math.ceil(v / 2) *
          Math.min(total - def, Math.ceil(s.system.level / 2));
      else {
        bonus = await die("2d6");
        pen += 2;
      }
    } else await put(a, { act: clock() });
    const before = hp(b).value;
    await b._applyDamage(
      damage,
      bonus,
      "body",
      pen,
      "basic",
      k === "throw" || k === "stun" ? 50 : 0,
      0,
      k !== "stun",
      { useShield: false },
    );
    if (k === "stun" && hp(b).value === 1 && before > 1) {
      await put(b, { ko: true });
      await status(b, "unconscious", true);
    }
    return `${b.name} • ${before} → ${hp(b).value} ПЗ • бонус ${bonus}`;
  }
  if (k === "dual") {
    const other = game.actors.get(f.second);
    ok(
      other &&
        other !== b &&
        other !== a &&
        other.testUserPermission(game.user, "LIMITED"),
      "Выберите вторую цель",
    );
    ready(a);
    ok(
      i.system.magazine.value >= 10 && d <= 8,
      "Нужно 10 патронов, цели в 8 м",
    );
    const l = await check(a, "Autofire", "ref", -2),
      r = await check(a, "Autofire", "ref", -2);
    await put(
      a,
      { act: clock() },
      {
        items: [
          { _id: i.id, "system.magazine.value": i.system.magazine.value - 10 },
        ],
      },
    );
    return `${b.name} • ${l} / ${other.name} • ${r} • множитель до 3`;
  }
  if (k === "recoil") {
    if (cyberarm(a) || stat(a, "body") >= (f.auto ? 10 : 8))
      return "Отдача удержана";
    const name = f.auto ? "Broken Arm" : "Torn Muscle";
    ok(!injury(a).includes(name), "Травма уже есть");
    const doc = await game.packs
      .get(sys + ".core_critical-injuries-body")
      .getDocument(injuries.find((q) => q.name === name).id);
    await a.createEmbeddedDocuments("Item", [doc.toObject()]);
    return "Травма • " + doc.name;
  }
  if (k === "bow" || k === "bio") {
    const count = k === "bow" && stat(a, "body") >= 11 ? 2 : 1,
      values = [];
    for (let j = 0; j < count; j++) values.push(await die("2d6"));
    const pack = k === "bio" ? "head" : "body";
    const result = injuries.filter((_, idx) =>
      pack === "head" ? idx >= 11 : idx < 11,
    );
    return values
      .map(
        (z) =>
          z +
          " • " +
          (result.find((e) => e.roll === z)?.ru ??
            (pack === "head" ? "голова" : "тело")),
      )
      .join(" или ");
  }
  if (k === "charge") {
    ok(!x.meters, "Сначала зарядка, затем перемещение");
    ok(nowR, "Нужен активный бой");
    await put(a, { half: nowR });
    return "Движение сокращено вдвое";
  }
  if (k === "battery") {
    ok(
      t.system.magazine?.max && !(m.until > now()),
      "Проверьте оружие и зарядку",
    );
    if (m.until && m.host === t.id) {
      await save(
        { until: null },
        {
          items: [
            { _id: t.id, "system.magazine.value": t.system.magazine.max },
          ],
        },
      );
      return "Батарея полна";
    }
    await save({ until: now() + 3600, host: t.id });
    return "Через час нажмите ещё раз";
  }
  if (k.startsWith("buy")) {
    const cost = Number(k.slice(3)),
      q = cost === 50 ? 100 : cost === 20 ? 10 : 1;
    ok(i.type === "weapon", "Нужен ствол");
    await save(
      { rounds: (m.rounds ?? 0) + q },
      pay(a, cost, i.name + " • боеприпасы"),
    );
    return "Запас • " + field(i).rounds;
  }
  if (k === "sealed") return "Остаток • " + i.system.magazine.value + " / 36";
  if (k === "reroll") {
    ok(
      !battle || m.autofire === battle + "/" + (game.combat.round - 1),
      "В прошлом раунде не было очереди",
    );
    ok(!battle || m.last !== nowR, "Уже переброшено");
    const roll = await die("1d6");
    await save({ last: nowR });
    return `Новая кость ${roll} • всего ${roll + number(v, 1, 6)}`;
  }
  if (k.startsWith("reload")) {
    if ([26, 33].includes(n) && game.combat?.started) {
      const before = i.system.magazine.value;
      await i.reload();
      return i.system.magazine.value > before
        ? "Перезаряжено • " + i.system.magazine.value
        : "Действий • " + (field(i).step ?? 0);
    }
    if ([26, 33].includes(n) && !game.combat?.started) {
      await i.reload();
      return "Патронов • " + i.system.magazine.value;
    }
    ready(a);
    const steps = Number(k.at(-1)),
      step = (m.step ?? 0) + 1;
    await save(
      { step: step % steps },
      { ["flags." + sys + ".six.act"]: clock() },
    );
    return step === steps
      ? "Перезарядка разрешена в листе"
      : `Действие ${step}/${steps}`;
  }
  if (k === "swap") {
    ok(
      t.type === "weapon" && t.system.handsReq === 2,
      "Выберите двуручное оружие",
    );
    const old = a.items.find((o) => grip(o) === 2);
    ok(old && old !== t, "Нужно второе двуручное оружие");
    await a.update({
      items: [
        { _id: old.id, "system.equipped": "owned" },
        { _id: t.id, "system.equipped": "equipped" },
      ],
    });
    return t.name + " в руках";
  }
  if (k === "air") {
    ok(
      !(m.until > now()),
      "До завершения ещё " + Math.ceil(m.until - now()) + " с",
    );
    await save({ empty: !m.empty, until: now() + (m.empty ? 3600 : 1800) });
    return m.empty ? "Воздуха на 30 минут" : "Заправка • 1 час";
  }
  if (k.startsWith("visor")) {
    await save({ closed: !m.closed });
    return field(i).closed ? "Закрыто • " + row.note : "Открыто";
  }
  if (gunShield(i)) {
    const down = equipped(i) && m.host;
    const left = Math.min(i.system.shieldHitPoints.value, m.left ?? Infinity);
    if (!down) {
      ok(left > 0, "Щит уничтожен");
      ok(
        shieldHost(t) && installed(a, t),
        "Нужно двуручное оружие без подствольного модуля",
      );
      ok(
        !a.items.some(
          (o) =>
            o !== i && gunShield(o) && equipped(o) && field(o).host === t.id,
        ),
        "На оружии уже развёрнут щит",
      );
    }
    ready(a);
    await put(
      a,
      { act: clock() },
      {
        items: [
          {
            _id: i.id,
            [prefix + "host"]: down ? null : t.id,
            [prefix + "left"]: null,
            [prefix + "previous"]: null,
            "system.equipped": down ? "owned" : "equipped",
            "system.shieldHitPoints.value": left,
          },
        ],
      },
    );
    return down ? "Щит сложен" : "Щит развёрнут • " + left;
  }
  if (k === "poison" && f.discharge) {
    ok(m.loaded > 0, "Нет доз");
    await save({ loaded: m.loaded - 1 });
    return "Осталось доз • " + field(i).loaded;
  }
  if (k === "sticky" || k === "poison" || k === "toxin") {
    ok(
      k !== "sticky"
        ? ["drug", "ammo", "gear"].includes(t.type)
        : t.type === "ammo",
      "Выберите боеприпас или яд",
    );
    const consume = doses([k === "sticky" ? i : t], 1);
    if (k === "sticky") {
      ok(!field(t).sticky, "Уже установлен");
      await a.update({
        items: [...consume, { _id: t.id, [prefix + "sticky"]: true }],
      });
      return "Комплект израсходован • уклонение −2";
    }
    ok((m.loaded ?? 0) < 4, "Картридж полон");
    await save({ loaded: (m.loaded ?? 0) + 1, host: t.id }, { items: consume });
    return "Заряжено • " + field(i).loaded;
  }
  if (k.startsWith("mix") || k.startsWith("slots")) {
    const list = (m.list ?? []).filter((z) => a.items.has(z)),
      len = Number(k.at(-1));
    if (k.startsWith("mix")) ok(t.type === "ammo", "Выберите тип боеприпаса");
    if (!list.includes(t.id)) ok(list.length < len, "Все места заняты");
    await save({
      list: list.includes(t.id)
        ? list.filter((z) => z !== t.id)
        : [...list, t.id],
    });
    return "Занято • " + field(i).list.length + " / " + len;
  }
  if (k === "heal" || k === "nano" || (k === "samurai" && f.repair)) {
    const item =
      n === 98 || k === "samurai"
        ? i
        : a.items.find(
            (u) =>
              u.type === "armor" &&
              (card(u) === 98 || /подкожн|subdermal|skinweave/i.test(orig(u))),
          );
    const loc = k === "samurai" ? "headLocation" : "bodyLocation",
      val = item?.system[loc]?.ablation;
    ok(
      val > 0 && field(item).repair !== Math.floor(now() / day),
      "Нет износа или уже отремонтировано",
    );
    await item.update({
      ["system." + loc + ".ablation"]: Math.max(
        0,
        val - 1 - Number(gear(a, 95)),
      ),
      [prefix + "repair"]: Math.floor(now() / day),
    });
    return "Износ • " + item.system[loc].ablation;
  }
  if (k === "mapping") {
    await save({ last: (game.combat?.round ?? 0) + 2 });
    return "Заряд до раунда " + field(i).last;
  }
  if (k === "hack") {
    ok(v <= 8, "СЛ не выше 8");
    await save({ host: t.id, until: now() + 14400 });
    return "Загрузка • 4 ч";
  }
  if (k === "cool") {
    await save({ host: t.id, until: now() + Math.ceil(v / 2) });
    return "Осталось секунд • " + Math.ceil(v / 2);
  }
  if (k === "plus") {
    ok(
      t.type === "armor" &&
        t.system.isBodyLocation &&
        !/dragoon|драгун/i.test(orig(t)) &&
        /subdermal|подкожн|skinweave|кожн/i.test(orig(t)),
      "Выберите подкожную броню",
    );
    ok(
      n === 100
        ? t.system.bodyLocation.sp <= 12
        : t.system.bodyLocation.sp >= 13,
      "Другая категория брони",
    );
  }
  if (k === "barrel" || k === "range") {
    ok(!(m.until > now()), "Смена ещё не завершена");
    const gun = [19, 55].includes(n) ? i : t;
    ok(gun?.type === "weapon", "Выберите оружие");
    const current = gun.system.dvTable;
    const tables =
      n === 19
        ? ["DV Carbine", "DV Battle Rifle"]
        : n === 55
          ? ["DV Grenade Launcher", "DV Rocket Launcher"]
          : null;
    const optic = {
      "DV Snubnose Pistol": "DV Long-Barrel Pistol",
      "DV Pistol": "DV Subcompact SMG",
      "DV Long-Barrel Pistol": "DV Carbine",
    };
    const next = tables
      ? tables[Number(current === tables[0])]
      : k === "range"
        ? m.to === current && m.host === gun.id
          ? m.from
          : optic[current]
        : f.table;
    ok(
      next &&
        next !== current &&
        typeof next === "string" &&
        /^DV [A-Za-z -]{2,36}$/.test(next),
      "Выберите другую совместимую таблицу",
    );
    const delayed = k === "barrel" && n !== 55;
    const patch = {
      host: gun.id,
      from: current,
      to: next,
      until: delayed ? now() + 60 : null,
      pending: delayed,
    };
    if (!delayed && i === gun)
      await i.update({ "system.dvTable": next, [prefix + "to"]: next });
    else
      await save(
        patch,
        delayed ? {} : { items: [{ _id: gun.id, "system.dvTable": next }] },
      );
    return delayed
      ? "Ствол будет заменён через минуту"
      : "Таблица атаки изменена";
  }
  if (["socket", "barrel", "range", "sling", "plus"].includes(k)) {
    await save({
      host: t.id,
      until: now() + (k === "barrel" && n !== 55 ? 60 : 0),
    });
    return "Выбрано • " + t.name;
  }
  if (k === "ram") {
    const total =
      (await die("1d10red")) + rank(a, "netrunner") + Number(m.bonus ?? 0);
    await save({ bonus: total <= v && n === 71 ? 1 : 0 });
    return "Интерфейс • " + total + " против " + v;
  }
  if (k === "spring" || k === "body" || k === "near" || k === "ambush") {
    ok(!nowR || m.last !== nowR, "Уже использовано в раунде");
    if (k === "body")
      ok(
        hp(a).value >= a.system.derivedStats.seriouslyWounded,
        "Тяжёлое ранение",
      );
    await save({ last: nowR });
    if (k === "ambush")
      return (
        "Дополнительное перемещение • " +
        a.system.derivedStats.walk.value +
        " м"
      );
  }
  if (k === "pilot" || k === "samurai")
    ok(helmet(i), "Недостаточный ранг или уровень навыка");
  if (k === "kit")
    ok(
      a.items.filter((z) => card(z) === 117 && installed(a, z)).length >= 2,
      "Нужна пара хирургических инструментов",
    );
  if (k === "drone")
    ok(
      rank(a, "netrunner") >= 4 ||
        skill(a, "Electronics/Security Tech")?.system.level >= 6,
      "Нужен интерфейс 4 или навык 6",
    );
  if (k === "fake")
    return "Стоимость • " + calculate(n, v, d, sp) + " €$ • ТЕЛ " + (sp + 1);
  if (k === "cover") return "Урон укрытию • " + (v + (await die("1d6")));
  if (k === "shell") {
    ok(
      [
        "Collapsed Lung",
        "Broken Ribs",
        "Foreign Object",
        "Foreign Object (H)",
        "Torn Muscle",
        "Concussion",
        "Whiplash",
        "Cracked Skull",
      ].includes(f.criticalName),
      "Защита не действует на эту травму",
    );
  }
  if (k === "body" || k === "tech")
    return (
      "Результат • " +
      (v -
        stat(a, k === "body" ? "dex" : "int") +
        stat(a, k === "body" ? "body" : "tech"))
    );
  if (k === "frame") {
    const links = a.items.filter(
      (z) =>
        /interface plugs|интерфейсные разъ[её]мы/i.test(orig(z)) &&
        installed(a, z),
    ).length;
    ok(links >= 3 || m.linked, "Нужны три интерфейсных разъёма");
    ready(a);
    const step = (m.step ?? 0) + 1;
    const done = step >= 3;
    const patch = { _id: i.id, [prefix + "step"]: step % 3 };
    if (done) {
      patch[prefix + "linked"] = !m.linked;
      patch["system.equipped"] = m.linked ? "owned" : "equipped";
    }
    await put(a, { act: clock() }, { items: [patch] });
    return done ? "Рама • переключено" : "Подключение • " + step + "/3";
  }
  if (k === "mask" || k === "scan" || k === "rear" || k === "evac")
    return "Проверка • " + (v + (await die("1d10red")));
  return (
    "Итог • " +
    calculate(
      n,
      v,
      d,
      sp,
      a.items.filter((y) => card(y) === 102 && installed(a, y)).length,
    )
  );
}

export async function reloadStep(item) {
  const actor = item.actor,
    steps = [33, 38].includes(card(item)) ? 3 : 2,
    g = field(item);
  ready(actor);
  const step = g.ready ? steps : (g.step ?? 0) + 1;
  await put(
    actor,
    { act: clock() },
    {
      items: [
        {
          _id: item.id,
          [prefix + "step"]: step % steps,
          [prefix + "ready"]: false,
        },
      ],
    },
  );
  if (step < steps) ui.notifications.info(`Перезарядка • ${step}/${steps}`);
  return step === steps;
}
export async function resetGear(i) {
  const g = field(i),
    prev = g.previous;
  ok(i?.isOwner && prev, "Нет сохранённого состояния");
  ok(!prev.some((p) => g[p.k] !== p.after), "Состояние уже изменилось");
  const patch = { [prefix + "previous"]: null };
  for (const p of prev) patch[prefix + p.k] = p.before;
  await i.update(patch);
  return "Предыдущее состояние восстановлено";
}

export async function afterShot(i, r) {
  const n = card(i),
    a = i.actor;
  if (!applies(n)) return;
  const auto = !!r.isAutofire || i.bulletConsumption(r) === 10;
  if (n === 15 && auto && round())
    await i.update({ [prefix + "autofire"]: round() });
  if (n === 18 && stat(a, "body") < (auto ? 10 : 8) && !cyberarm(a)) {
    const name = auto ? "Broken Arm" : "Torn Muscle";
    if (!injury(a).includes(name))
      ui.notifications.warn(await gearAction(a, a, i.id, { auto }));
  }
  if (
    n === 28 &&
    r.initialRoll === 1 &&
    !a.flags?.[sys]?.krShell?.now &&
    !a.items.some(
      (o) => /cyberskull|киберчереп/i.test(orig(o)) && installed(a, o),
    )
  ) {
    const rows = [];
    for (const name of ["Concussion", "Damaged Ear"]) {
      if (injury(a).includes(name)) continue;
      const ref = injuries.find((j) => j.name === name);
      const data = (
        await game.packs
          .get(sys + ".core_critical-injuries-head")
          .getDocument(ref.id)
      ).toObject();
      delete data._id;
      data.flags[sys].recoilEnd = {
        at: now() + 6,
        battle: game.combat?.id ?? null,
        round: (game.combat?.round ?? 0) + 1,
      };
      rows.push(data);
    }
    if (rows.length) await a.createEmbeddedDocuments("Item", rows);
  }
}
