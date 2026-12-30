import { mapImages, mapLevel, canRestoreMap } from "./maps.js";
import {
  ensure,
  band,
  drive,
  position,
  speeds,
  moves,
  service,
  convert,
  damage,
  cluePool,
  clues,
  derby,
  weather,
  news,
  improve,
  revive,
  repair,
} from "./rules.js";
const line = (...parts) => '<div class="line">' + parts.join("") + "</div>";
const part = (title, ...body) =>
  '<div class="part"><strong>' + title + "</strong>" + body.join("") + "</div>";
const note = (text) => '<div class="note">' + text + "</div>";
const metric = (...values) =>
  '<div class="metric">' +
  values.map((t) => "<span>" + t + "</span>").join("") +
  "</div>";
const bar = (v, max) =>
  `<div class="track"><div style="width:${Math.min(100, Math.max(0, (100 * v) / Math.max(1, max)))}%"></div></div>`;
const row = (text, ...buttons) =>
  '<div class="row"><span>' + text + "</span>" + buttons.join("") + "</div>";

const safe = (t) =>
  String(t).replaceAll("[", "［").replaceAll("]", "］").replaceAll("@", "＠");
export function chapter(c) {
  const {
    data,
    n,
    actor: a,
    gm,
    world: w,
    save,
    stat,
    base,
    field: F,
    pick: P,
    get,
    form,
    action: B,
    need,
    num: N,
    val: V,
    check,
    die,
    roll,
    dialog,
    esc: E,
    copy,
    doc,
    SYS,
  } = c;
  const A = (key, title, run) => B(key, title, run, true);
  const flag = (k) => foundry.utils.deepClone(a?.getFlag(SYS, "kr" + k));
  const set = (k, v) => need().setFlag(SYS, "kr" + k, v);
  const stats = a?.system.derivedStats;
  const items = a?.items.contents ?? [];
  const total = (key, value) => F(key, "База с бонусами", value, -99, 150);
  const go = (key, title, fn) =>
    A(key, title, async () => {
      const text = await fn();
      if (text !== undefined) await save();
      return text ?? "";
    });
  const GM = note(
    "Ведение этой главы доступно ГМу. Общие материалы открываются с правами вашего мира.",
  );
  const reset = (k, label) =>
    B("reset" + k, label, async () => {
      if (!(await dialog(label, "Текущая запись будет сброшена. Продолжить?")))
        return;
      delete w[k];
      await save();
      return "Запись сброшена";
    });
  const textArea = (k, def, h = 5) =>
    `<textarea aria-label="Записи" data-field="${k}" rows="${h}" maxlength="12000">${E(get(k, def))}</textarea>`;
  const post = (k, title) =>
    B("send", "В общий чат", async () => {
      ensure(V(k), "Нет текста для публикации");
      if (!(await dialog("Опубликовать для всей группы?", V(k).slice(0, 210))))
        return;
      await ChatMessage.create({
        content:
          "<strong>" +
          E(title) +
          "</strong><p>" +
          E(safe(V(k))).replaceAll("\n", "<br>") +
          "</p>",
      });
      return "Сообщение опубликовано";
    });

  const more = (page) => {
    const choices = data.extras.filter((t) =>
      page === 12 ? t[4] < 200 : t[4] > 200,
    );
    const k = Number(get("more", 0)),
      [title, pack, sid, price, pg, desc, kind, hl, size] = choices[k];
    return part(
      "Дополнительные карточки",
      line(
        P(
          "more",
          "Оборудование",
          choices.map((t) => t[0]),
          0,
          true,
        ),
      ),
      note(E(desc)),
      metric(price + " эд.", kind ? "ПЧ " + hl + " · госпиталь" : "Предмет"),
      B("addMore", "Добавить в лист", async () => {
        if (
          !(await dialog(
            "Выдать без оплаты",
            title + " → " + need().name + "? Установка отдельно в листе.",
          ))
        )
          return;
        await copy(a, await doc(pack, sid), (raw) => {
          raw.name = title;
          raw.effects = [];
          delete raw.flags[SYS].krSource;
          raw.flags[SYS].krPart = title;
          const s = raw.system;
          s.price.market = price;
          s.description.value = "<p>" + E(desc) + "</p>";
          s.sources = [{ book: "Интерфейс Kr45n1y", page: pg }];
          if (kind) {
            s.type = kind;
            s.size = size;
            s.humanityLoss = {
              static: hl,
              roll: { 0: "0", 3: "1d6", 7: "2d6", 14: "4d6" }[hl],
            };
            s.installLocation = "hospital";
          } else if (raw.type === "ammo") s.type = "special";
        });
        return title + " · в листе";
      }),
    );
  };

  const map = (k, title, width, height, cell) => {
    if (!gm) return "";
    const src = "systems/" + SYS + "/" + mapImages[k];
    const existing = () =>
      game.scenes.find((t) => t.getFlag(SYS, "krMap") === k);
    return part(
      "Карта · " + E(title),
      line(
        B("showMap", "Просмотреть", async () => {
          new foundry.applications.apps.ImagePopout({
            src,
            window: { title },
          }).render({ force: true });
        }),
        B(
          "scene",
          canRestoreMap(existing()) ? "Восстановить фон" : "Создать сцену",
          async () => {
            const prior = existing();
            if (prior) {
              ensure(canRestoreMap(prior), "Такая сцена уже создана");
              if (
                !(await dialog(
                  "Восстановить фон",
                  title +
                    " · добавить изображение в существующую сцену? Стены и токены сохранятся.",
                ))
              )
                return;
              ensure(
                existing() === prior && canRestoreMap(prior),
                "Сцена изменилась. Откройте главу заново.",
              );
              await prior.firstLevel.update({ "background.src": src });
              return "Фон восстановлен · " + title;
            }

            if (
              !(await dialog(
                "Добавить сцену",
                title + " · без активации и показа игрокам?",
              ))
            )
              return;
            const scene = await foundry.documents.Scene.create(
              {
                name: title,
                active: false,
                navigation: false,
                ...mapLevel(src),
                width,
                height,
                grid: {
                  type: cell ? 1 : 0,
                  size: cell || 100,
                  distance: 2,
                  units: "м",
                },
                flags: { [SYS]: { krMap: k } },
              },
              { activate: false, renderSheet: false },
            );
            ensure(scene, "Не удалось создать сцену");
            return "Сцена создана · " + title;
          },
        ),
      ),
      note(
        "Схема из присланной книги. При необходимости подгоните сетку. Стены и токены расставляются отдельно.",
      ),
    );
  };

  const switching = () => {
    const decks = items.filter((t) => t.type === "cyberdeck");
    const active = flag("Conductor") || { ids: [] };
    const conductor = items.find(
      (t) =>
        t.getFlag(SYS, "krPart")?.includes("Киберпроводник") &&
        t.type === "cyberware" &&
        t.system.isInstalledInActor,
    );
    if (!decks.length)
      return note("Для переключения добавьте кибердеки в лист.");
    const connected = decks.filter(
      (d) => active.ids.includes(d.id) || (conductor && d.system.isInstalled),
    );
    return part(
      "Переключение дек",
      note(
        "На установку и снятие каждой деки нужен час. До трёх дек в устройстве. За смену в сети тратится физическое действие. В отдельной архитектуре 2077 выберите ту же деку вручную.",
      ),
      ...decks.map((d) =>
        row(
          E(d.name) + (active.current === d.id ? " · активна" : ""),
          B(
            "link" + d.id,
            active.ids.includes(d.id) ? "Снять" : "Подключить",
            async () => {
              if (active.ids.includes(d.id)) {
                active.ids = active.ids.filter((id) => id !== d.id);
                if (active.current === d.id) active.current = null;
              } else {
                active.ids = active.ids.filter((id) =>
                  decks.some((t) => t.id === id),
                );
                ensure(active.ids.length < 3, "Свободных мест нет");
                active.ids.push(d.id);
              }
              await set("Conductor", active);
              return "Состав обновлён";
            },
          ),
        ),
      ),
      connected.length
        ? line(
            P(
              "deck",
              "Кибердека",
              connected.map((x) => [x.id, x.name]),
              active.current,
            ),
            B("switchDeck", "Сменить", async () => {
              const target = connected.find((x) => x.id === V("deck"));
              ensure(
                target && target.id !== active.current,
                "Выберите другую деку",
              );
              const cost = !active.current || conductor ? 0 : 3;
              const programs = items.filter(
                (x) => x.type === "program" && x.system.isRezzed,
              );
              ensure(
                !cost ||
                  items.some(
                    (x) =>
                      x.getFlag(SYS, "krPart") === "Киберпроводник Zetatech" ||
                      /cyberconductor|киберпроводник/iu.test(x.name),
                  ),
                "Сначала добавьте киберпроводник",
              );
              if (
                !(await dialog(
                  "Подключить " + target.name,
                  "Урон по ПЗ · " +
                    cost +
                    ". Отключить программ · " +
                    programs.length +
                    "?",
                ))
              )
                return;
              for (const program of programs) {
                const owner = decks.find((d) =>
                  d.system.installedItems.list.includes(program.id),
                );
                ensure(owner, "Не найдена дека для " + program.name);
                await owner.derezProgram(program);
              }
              const patch = decks
                .filter(
                  (d) =>
                    !d.system.isInstalled &&
                    (d.system.equipped === "equipped" || d.id === target.id),
                )
                .map((d) => ({
                  _id: d.id,
                  "system.equipped":
                    d.id === target.id ? "equipped" : "carried",
                }));
              if (patch.length)
                await need().updateEmbeddedDocuments("Item", patch);
              const update = {
                ["flags." + SYS + ".krConductor"]: {
                  ...active,
                  current: target.id,
                },
              };
              if (cost)
                update["system.derivedStats.hp.value"] = Math.max(
                  0,
                  stats.hp.value - cost,
                );
              await need().update(update);
              return "Выбрана дека · " + target.name;
            }),
          )
        : "",
    );
  };

  if (n === 1) {
    const kinds = Object.keys(data.weapons);
    const labels = [
      "Штурмовая винтовка",
      "Лук",
      "Арбалет",
      "Гранатомёт",
      "Тяжёлое холодное",
      "Тяжёлый пистолет",
      "Тяжёлый ПП",
      "Лёгкое холодное",
      "Среднее холодное",
      "Средний пистолет",
      "Ракетница",
      "Дробовик",
      "Пистолет-пулемёт",
      "Снайперская винтовка",
      "Очень тяжёлое холодное",
      "Очень тяжёлый пистолет",
    ];
    const low = Number(get("low", 0)),
      quality = convert(Number(get("wa", 0)), low);
    return part(
      "Перенос из 2020",
      note(
        "Выберите ближайший класс RED. Его урон, магазин, темп, дальность и исходная цена перейдут в лист. Окончательную цену согласуйте с ГМом.",
      ),
      line(
        F("name", "Название модели", ""),
        P("type", "Класс в RED", labels, 5),
        P("low", "Надёжность", ["Обычная", "Низкая"], 0, true),
      ),
      line(
        P(
          "wa",
          "Точность 2020",
          [
            [-1, "−1 или меньше"],
            [0, "0"],
            [1, "+1 и выше"],
          ],
          0,
          true,
        ),
        F("slots", "Нужно слотов", 0, 0, 50),
      ),
      metric(
        { excellent: "Отличное", standard: "Стандартное", poor: "Низкое" }[
          quality
        ] + " качество",
        quality === "excellent" ? "ТО +1" : "ТО 0",
        low ? "Возможен клин" : "Надёжно",
      ),
      note(
        "Уникальные свойства, нестандартные боеприпасы или больше трёх слотов требуют отдельного решения ГМа. Опции подберите в главе 07.",
      ),
      A("convert", "Создать оружие в листе", async () => {
        ensure(N("slots") <= 3, "Это экзотика. Требуется решение ГМа");
        ensure(V("name"), "Введите название модели");
        const d = await doc(
          "core_weapons",
          data.weapons[kinds[N("type")]][quality],
        );
        if (
          !(await dialog(
            "Перенос",
            V("name") +
              " → " +
              need().name +
              " · " +
              d.system.damage +
              " · " +
              d.system.price.market +
              " эд.",
          ))
        )
          return;
        await copy(need(), d, (x) => {
          x.name = V("name");
          x.flags[SYS].krUnreliable = !!low;
          if (low)
            x.system.description.value +=
              "<p>Низкая надёжность. На критическом провале заклинивает.</p>";
        });
        return "Оружие добавлено";
      }),
    );
  }
  if (n === 2) {
    if (!gm) return GM;
    const u = (w.train ??= { count: 0, stage: 0 });
    const steps = [
      ["Перепрыгнуть", 13, "Athletics", "dex"],
      ["Открыть люк", 13, "Basic Tech", "tech"],
      ["Взять управление", 9, "Drive Land Vehicle", "ref"],
      ["Прыгнуть с грузом", 15, "Athletics", "dex"],
      ["Перебросить ящик", 13, "Athletics", "dex"],
    ];
    const s = steps[get("step", 0)];
    return (
      part(
        "Поезд «Молот»",
        `<div class="rail">${["Задний · люк", "Средний", "Передний · турель", "Локомотив"].map((t, i) => `<span class="${i === u.stage ? "on" : ""}">${t}</span>`).join("")}</div>`,
        line(
          P(
            "stage",
            "Позиция команды",
            ["Задний", "Средний", "Передний", "Локомотив"],
            u.stage,
          ),
          F("count", "Доставлено ящиков", u.count, 0, 4),
          F("party", "Участники", 4, 1, 100),
        ),
        bar(u.count, 4),
        go("cargo", "Обновить задание", () => {
          u.stage = N("stage");
          u.count = N("count");
          return u.count === 4
            ? "Возврат груза · по 2000 эд. на человека · всего " +
                2000 * N("party") +
                " эд."
            : "Доставлено " + u.count + " из 4";
        }),
        line(
          P(
            "step",
            "Действие",
            steps.map(([t, d]) => t + " · СЛ " + d),
            0,
            true,
          ),
          total("b" + get("step", 0), base(s[2], s[3])),
        ),
        B(
          "test",
          "Проверить",
          async () =>
            s[0] + " · " + (await check(N("b" + get("step", 0)), s[1])).text,
        ),
        note(
          "Сеть поезда по этажам\n1. Пароль 6 → 2. Манифест 8 → 3. Пароль 8 → 4. Адская гончая → 5. Узел турели 8.\nСцену и противников размещает ГМ.",
        ),
      ) + map("train", "Груз Красного Хрома · поезд", 1400, 2800, 100)
    );
  }
  if (n === 3) {
    const chairs = items.filter(
      (t) =>
        data.books[3].dlc_gear.some(
          (id) =>
            t.getFlag(SYS, "krSource") === id ||
            t._stats?.compendiumSource?.endsWith(id),
        ) || /киберкресло|cyberchair/i.test(t.name),
    );
    return part(
      "Управление креслом",
      note(
        "Обе модели задают СКО 5 до штрафов брони и травм. Ручное управление занимает руку, подключение через разъём освобождает её. ЭМИ не отключает кресло. Урон направляется в пилота.",
      ),
      metric("Текущая СКО " + stat("move")),
      chairs
        .map((t, i) => {
          const on = t.system.equipped === "equipped";
          return row(
            E(t.name),
            B(
              "seat" + i,
              t.type === "cyberware" ? "Установка" : on ? "Встать" : "Сесть",
              async () => {
                if (t.type === "cyberware") {
                  await need().sheet.render({ force: true });
                  return "Установите или снимите Spider в реестре имплантов";
                }
                await t.update({
                  "system.equipped": on ? "owned" : "equipped",
                });
                return "СКО · " + stat("move");
              },
            ),
          );
        })
        .join("") || note("Добавьте подходящую модель из списка ниже."),
    );
  }
  if (n === 4) {
    const elf = {
      gold: 200,
      rank: 0,
      hp: 30,
      max: 30,
      camp: "",
      ...flag("Elf"),
    };
    const collect = () =>
      Object.assign(elf, {
        gold: N("gold"),
        hp: N("hp"),
        max: N("max"),
        rank: N("rank"),
        camp: V("camp"),
      });
    const apply = async (fn) => {
      collect();
      ensure(elf.hp <= elf.max, "ПЗ выше максимума");
      const message = fn();
      await set("Elf", elf);
      for (const k of ["gold", "hp", "rank"]) delete form[k];
      return message;
    };
    return part(
      "Виртуальный персонаж",
      note(
        "Отдельное сохранение у владельца. Здоровье и баланс реального персонажа не меняются.",
      ),
      line(
        F("camp", "Лагерь", elf.camp),
        F("gold", "Золото", elf.gold, 0),
        F("rank", "Ранг", elf.rank, 0, 10),
      ),
      line(
        F("hp", "ПЗ", elf.hp, 0),
        F("max", "Макс. ПЗ", elf.max, 1),
        P("rest", "Условия", ["Вне боя · стабилен", "Бой или миазмы"]),
      ),
      elf.sick ? metric("Болезнь возрождения · СКО 1") : "",
      line(
        A("elf", "Сохранить", () => apply(() => "Профиль сохранён")),
        B("heal", "Минута отдыха", () =>
          apply(() => {
            ensure(!N("rest") && elf.hp > 0, "Восстановление недоступно");
            elf.hp = elf.max;
            return "ПЗ восстановлены";
          }),
        ),
        B("respawn", elf.sick ? "Вылечить · 2000" : "Возродиться", () =>
          apply(() => {
            ensure(
              elf.sick ? elf.gold >= 2000 : elf.hp === 0,
              elf.sick ? "Нужно 2000 золота" : "Возрождение доступно при 0 ПЗ",
            );
            if (!elf.sick) elf.hp = elf.max;
            revive(elf);
            return elf.sick ? "Лагерь · болезнь возрождения" : "−2000 золота";
          }),
        ),
        B("level", "Повысить ранг", () =>
          apply(() => {
            ensure(elf.rank < 10, "Достигнут предел");
            return ++elf.rank <= 3
              ? "Выберите +1 к характеристике до 10"
              : "Сложный навык +2 или два простых +2. Предел 10";
          }),
        ),
      ),
    );
  }
  if (n === 5) {
    const timers = flag("Doses") ?? [],
      now = game.time.worldTime,
      types = ["Берсеркер", "Прайм-тайм", "Шестистволка", "Искажение времени"];
    return part(
      "Длительность и побочные эффекты",
      note(
        "Таймер идёт по времени мира. Запустите после применения дозы в листе. Обновите окно после перемотки. Реагент дистилляции даёт +2 к СЛ яда или биотоксина.",
      ),
      line(
        P("drug", "Препарат", types),
        total("b", base("Resist Torture/Drugs", "will")),
      ),
      A("timer", "Запустить таймер", async () => {
        const i = N("drug");
        await set("Doses", [
          ...timers,
          {
            name: types[i],
            end: game.time.worldTime + [600, 14400, 14400, 60][i],
          },
        ]);
        return "Отсчёт начат";
      }),
      ...timers.map((d, i) =>
        row(
          E(d.name) +
            " · " +
            (d.result
              ? E(d.result)
              : d.end > now
                ? Math.ceil((d.end - now) / 60) + " мин"
                : "Пора проверить"),
          d.result
            ? ""
            : B("dv" + i, "СЛ 17", async () => {
                ensure(game.time.worldTime >= d.end, "Эффект ещё действует");
                const r = await check(N("b"), 17);
                d.result = r.text;
                await set("Doses", timers);
                return (
                  r.text +
                  (r.ok ? "" : " · примените побочный эффект по карточке")
                );
              }),
          B("del" + i, "Убрать", async () => {
            await set(
              "Doses",
              timers.filter((_, j) => i !== j),
            );
            return "Запись снята";
          }),
        ),
      ),
    );
  }
  if (n === 6) {
    const season = get(
      "season",
      Math.floor(((new Date().getMonth() + 1) % 12) / 3),
    );
    return part(
      "Прогноз",
      line(
        P(
          "season",
          "Сезон",
          [
            "Декабрь — февраль",
            "Март — май",
            "Июнь — август",
            "Сентябрь — ноябрь",
          ],
          season,
        ),
        P("rare", "Режим", ["Обычная таблица", "Необычная погода"]),
      ),
      line(
        A("forecast", "Сделать прогноз", async () => {
          const r = N("rare") ? 6 : await die(),
            special = r === 6 ? (await roll("1d10")).total : 0;
          form.report = weather(
            N("season"),
            r,
            special,
            r === 6 ? await die() : 0,
          );
          return "Сезон · " + r + (special ? " / событие · " + special : "");
        }),
        gm ? post("report", "Найт-Сити · прогноз") : "",
      ),
      textArea("report", "", 2),
      note(
        "Сезонная таблица использует d6, необычные события — d10. Эффекты можно открыть ниже.",
      ),
    );
  }
  if ([7, 8, 15, 21, 22].includes(n)) {
    return (
      (n === 21
        ? more(21) + switching()
        : n === 15
          ? part(
              "Генератор оружия",
              note(
                "Вложенные таблицы определяют производителя, модель, качество и опции.",
              ),
              B("gunpath", "Открыть генератор", async () => {
                const table = await doc("dlc_rolltables", "sYTB08m4O6gvMyI8");
                await table.sheet.render({ force: true });
              }),
            )
          : "") +
      part(
        "Подбор снаряжения",
        n === 7
          ? line(
              P(
                "edition",
                "Источник",
                ["Предметы Foundry", "Книжный указатель · включая услуги"],
                0,
                true,
              ),
            )
          : "",
        note(
          n === 7
            ? "Поиск охватывает несколько сборников. В выдаче есть и позиции за пределами главы."
            : "Выберите карточку из главы или определите случайную находку.",
        ),
        n === 7 && Number(get("edition", 0)) === 1
          ? "Первые строки расшифровывают обозначения книг. Указатель не создаёт предметы."
          : B("random", "Случайная карточка", async () => {
              const list = Object.entries(
                n === 7
                  ? Object.fromEntries(data.market.map((k) => [k, null]))
                  : data.books[n],
              ).flatMap(([k, ids]) => {
                const p = game.packs.get(SYS + "." + k);
                return p?.visible
                  ? (ids ?? [...p.index.keys()])
                      .filter((id) => p.index.get(id))
                      .map((id) => [k, id])
                  : [];
              });
              ensure(list.length, "Нет доступных карточек");
              const d = await doc(
                ...list[(await roll("1d" + list.length)).total - 1],
              );
              await d.sheet.render({ force: true });
              return d.name;
            }),
      )
    );
  }

  if (n === 9) {
    const gear = items.filter(
      (t) =>
        t.system.price?.market !== undefined &&
        !["skill", "role"].includes(t.type),
    );
    const it = gear.find((t) => t.id === get("it", "")) ?? gear[0];
    if (!it)
      return part(
        "Обслуживание",
        note("Нужен персонаж с предметами в рюкзаке."),
      );
    const k = it.id,
      info = it.getFlag(SYS, "krFault") || {},
      cats = Object.keys(data.faults);
    const index =
      { armor: 0, cyberdeck: 1, cyberware: 4, vehicle: 9, weapon: 10 }[
        it.type
      ] ?? 7;
    const cat = Number(get("cat" + k, index)),
      big = [6, 9].includes(cat),
      level = Number(get("life", 0)),
      role = Number(get("role", 0));
    const spec = service(
      Number(get("price" + k, it.system.price.market)),
      big,
      level,
      role,
    );
    const mark = async (v) => {
      ensure(need().items.get(k) === it, "Предмет уже удалён");
      await it.setFlag(SYS, "krFault", v);
    };
    const skills = [
      "Basic Tech",
      "Electronics/Security Tech",
      "Cybertech",
      "Cybertech",
      "Cybertech",
      "Cybertech",
      "Electronics/Security Tech",
      "Basic Tech",
      "Cybertech",
      "Land Vehicle Tech",
      "Weaponstech",
    ];
    return part(
      "Состояние и обслуживание",
      line(
        P(
          "it",
          "Снаряжение",
          gear.map((t) => [t.id, t.name]),
          k,
          true,
        ),
      ),
      line(
        P("cat" + k, "Таблица поломок", cats, index, true),
        P(
          "life",
          "Образ жизни",
          [
            "Киббл",
            "Дешёвый полуфабрикат",
            "Хороший полуфабрикат",
            "Свежая еда",
          ],
          0,
          true,
        ),
        P(
          "role",
          "Льгота роли",
          ["Нет", "На категорию выше", [4, "Освобождение"]],
          0,
          true,
        ),
      ),
      line(
        F("price" + k, "Цена, эд.", it.system.price.market, 0),
        total("base" + cat, base(skills[cat], "tech")),
        F("expert", "Полевая экспертиза", 0, 0, 10),
      ),
      metric(
        info.broken ? "Повреждено" : "Исправно",
        spec.auto
          ? "По образу жизни"
          : "СЛ " + spec.dv + " · " + spec.minutes + " мин",
      ),
      info.text
        ? note(
            (info.until > game.time.worldTime
              ? "Временно работает · " +
                Math.ceil((info.until - game.time.worldTime) / 60) +
                " мин\n"
              : "") + E(info.text),
          )
        : "",
      line(
        A("maintain", "Обслужить", async () => {
          const s = service(N("price" + k), big, N("life"), N("role"));
          const r = s.auto
            ? { ok: true, text: "Покрыто образом жизни" }
            : await check(N("base" + cat), s.dv);
          if (r.ok) await mark({ broken: false });
          return (
            r.text +
            (r.ok
              ? " · неисправности сняты"
              : " · повторите, потрачено " + s.minutes / 2 + " мин")
          );
        }),
        B("inspect", "Осмотр · СЛ 13", async () => {
          const r = await check(N("base" + cat), 13);
          return (
            "1 мин · " +
            r.text +
            (r.ok
              ? info.broken
                ? " · обнаружено повреждение"
                : " · исправно"
              : "")
          );
        }),
        B("break", "Повредить", async () => {
          await mark({ ...info, broken: true });
          return "Предмет повреждён";
        }),
        B("fault", "Неисправность · d6", async () => {
          ensure(info.broken, "Сначала отметьте повреждение");
          const r = await die();
          await mark({ broken: true, text: data.faults[cats[cat]][r - 1] });
          return "Выпало " + r + " · эффект указан под предметом";
        }),
        B("field", "Полевой ремонт", async () => {
          ensure(
            info.text && N("expert") > 0,
            "Нужна неисправность и полевая экспертиза",
          );
          const r = await check(
            N("base" + cat),
            service(N("price" + k), big, level, role).dv,
          );
          if (r.ok)
            await mark({
              ...info,
              until: game.time.worldTime + 600 * N("expert"),
            });
          return r.text;
        }),
      ),
      note(
        "Состояние хранится на предмете. На единице или по решению ведущего бросьте неисправность. Конкретный штраф примените по тексту. Навык и льготу роли подтвердите перед проверкой.",
      ),
    );
  }
  if (n === 10) {
    if (!gm) return GM;
    const d = (w.derby ??= {
      points: [0, 0],
      fouls: [0, 0],
      wins: [0, 0],
      round: 1,
    });
    return (
      part(
        "Роллер-дерби",
        metric(
          "Раунд " + d.round,
          d.winner
            ? "Джем · победила команда " + d.winner
            : d.round < 3
              ? "Разминка без контакта"
              : "Контакт разрешён",
        ),
        note(
          "По два глушителя, два защитника и кролик. 10 попаданий приносят победу. 10 штрафов или потеря кролика либо всех глушителей означают сдачу.",
        ),
        ...[0, 1].map((i) =>
          row(
            `Команда ${i + 1} · джемов ${d.wins[i]}${metric("Очки " + d.points[i], "Штрафы " + d.fouls[i])}`,
            ...["Очко", "Штраф", "Сдача"].map((t, j) =>
              go("d" + i + j, t, async () => {
                if (j === 2 && !(await dialog("Сдача", "Завершить джем?")))
                  return;
                derby(d, i, j);
                return t + " · " + (i + 1);
              }),
            ),
          ),
        ),
        line(
          go("round", d.winner ? "Новый джем" : "Следующий раунд", () => {
            if (d.winner)
              w.derby = {
                wins: d.wins,
                points: [0, 0],
                fouls: [0, 0],
                round: 1,
              };
            else d.round++;
            return "";
          }),
          reset("derby", "Сброс матча"),
        ),
      ) + map("track", "Погоня за кроликом · трек", 1400, 2000, 100)
    );
  }
  if (n === 11) {
    return part(
      "Проверка внешнего Агента",
      note(
        "Игровое действие · нужен Взломщик, цель в пределах 20 м и в поле зрения. Проверка длится минуту. Для каждой команды нужна новая проверка. Встроенный Агент и одноразовый телефон исключены.",
      ),
      line(
        P(
          "quality",
          "Качество",
          ["Низкое · 17", "Стандартное · 21", "Отличное · 24"],
          1,
        ),
        P("info", "Сведения о защите", ["Нет", "Есть · +2"]),
        total("b", base("Electronics/Security Tech", "tech")),
      ),
      line(
        P("command", "Команда", [
          "Простая · 1 раунд",
          "Основная · 20 раундов",
          "Защитная · 100 раундов",
        ]),
        A("agent", "Проверить", async () => {
          const r = await check(
            N("b") + N("info") * 2,
            [17, 21, 24][N("quality")],
          );
          return (
            r.text +
            (r.ok
              ? " · действие через " + [1, 20, 100][N("command")] + " раундов"
              : " · владелец предупреждён через 30 секунд")
          );
        }),
        game.cpr?.nightCity?.phone?.open
          ? B("phone", "Агент", async () => {
              await game.cpr.nightCity.phone.open();
            })
          : "",
      ),
    );
  }
  if (n === 12) {
    const status = flag("Shell") ?? { known: [], months: 0 };
    const i = Number(
        get(
          "model",
          Math.max(
            0,
            data.shells.findIndex((x) => x[0] === status.now),
          ),
        ),
      ),
      [name, price, loss, half, full] = data.shells[i],
      known = status.known.includes(name),
      first = !status.now;
    const hum = stats?.humanity,
      hp = stats?.hp;
    return (
      part(
        "Полная конверсия",
        line(
          P(
            "model",
            "Корпус",
            data.shells.map((x) => x[0]),
            i,
            true,
          ),
          P("loss", "Потеря человечности", ["По таблице", "Бросить кости"]),
        ),
        metric(
          (first ? "С биосистемой " : "") +
            (price + (first ? 10000 : 0)) +
            " эд.",
          known ? "Освоен" : "ПЧ " + (loss + (first ? 14 : 0)),
          half ? "⌈" + half + "d6 / 2⌉ + " + full + "d6" : full + "d6",
        ),
        note(
          "Штатная комплектация · " +
            E(data.shells[i][5]) +
            "\nС потерей человечности · " +
            E(data.shells[i][6]),
        ),
        note(
          "Госпиталь. При первой установке добавляется биосистема за 10 000 эд. и 4d6 ПЧ. Комплектацию, удаление прежних имплантов, характеристики, итоговые максимумы и оплату подтверждает ГМ. Здесь записываются корпус, текущие ПЗ и человечность.",
        ),
        line(
          total("b", base("Cybertech", "tech")),
          F("cap", "Предел человечности", hum?.max ?? 0, -100, 200),
          F("extra", "ПЧ новых имплантов", 0, 0, 200),
        ),
        A(
          "switch",
          first ? "Первая установка" : "Сменить · СЛ 17",
          async () => {
            need();
            ensure(name !== status.now, "Этот корпус уже используется");
            const cap = N("cap"),
              extra = N("extra");
            ensure(cap <= hum.max, "Сперва обновите предел в листе");
            if (!first) {
              const r = await check(N("b"), 17);
              if (!r.ok) return r.text + " · 4 ч, повтор возможен";
            }
            const rolled = N("loss"),
              cost =
                (known
                  ? 0
                  : rolled
                    ? (half ? Math.ceil((await die(half)) / 2) : 0) +
                      (await die(full))
                    : loss) +
                (first ? (rolled ? await die(4) : 14) : 0) +
                extra;
            const value = known
              ? Math.min(hum.value, cap) - cost
              : Math.min(cap, hum.value - cost);
            if (
              !(await dialog(
                "Подтверждение установки",
                name +
                  " · ПЧ " +
                  cost +
                  " · человечность " +
                  hum.value +
                  " → " +
                  value +
                  " · ПЗ до " +
                  hp.max +
                  ". Баланс и импланты не меняются.",
              ))
            )
              return "Установка отменена";
            status.now = name;
            if (!known) status.known.push(name);
            await a.update({
              ["flags." + SYS + ".krShell"]: status,
              "system.derivedStats.hp.value": hp.max,
              "system.derivedStats.humanity.value": value,
            });
            return name + " · ПЧ " + cost;
          },
        ),
      ) +
      (status.now
        ? part(
            E(status.now) + " · обслуживание",
            metric(
              "ПЗ " + hp.value + " / " + hp.max,
              "Пропущено месяцев " + status.months,
            ),
            line(
              P("diet", "Образ жизни", ["Ниже хорошего", "Хороший и выше"]),
              B("fix", "Ремонт · 4 ч", async () => {
                ensure(N("diet"), "Нужен хороший полуфабрикат или выше");
                const r = await check(N("b"), 15);
                const value = repair(hp.value, hp.max, r.ok);
                await need().update({ "system.derivedStats.hp.value": value });
                return r.text + " · ПЗ " + value;
              }),
            ),
            line(
              B("feed", "Раствор введён", async () => {
                await set("Shell", { ...status, months: 0 });
                return N("diet")
                  ? "Включён в образ жизни"
                  : "Стоимость 100 эд. · оплатите через лист";
              }),
              B("miss", "Месяц без раствора", async () => {
                if (
                  !(await dialog(
                    "Пропустить месяц",
                    "Записать месяц без питания биосистемы?",
                  ))
                )
                  return;
                await set("Shell", { ...status, months: status.months + 1 });
                return status.months
                  ? "Разрушение биосистемы · ГМ подтверждает смерть"
                  : "−2 ко всем проверкам";
              }),
            ),
            note(
              "Штрафы ранений не применяются. Спасброски от смерти остаются. Иммунитеты и исключения по травмам проверяет ГМ, PDF 93.",
            ),
          )
        : "") +
      more(12)
    );
  }
  if (n === 13) {
    const [name, price, formula] = data.drinks[get("drink", 0)];
    const count = Number(formula.match(/(\d+) кармотр/iu)?.[1] ?? 0),
      units = flag("Bar") ?? 0,
      step = Number(get("step", 8)),
      dv = 9 + 2 * Math.floor(units / step);
    return (
      part(
        "Барная стойка",
        line(
          P(
            "drink",
            "Рецепт",
            data.drinks.map((t) => t[0]),
            0,
            true,
          ),
          F("dose" + get("drink", 0), "Кармотрин", count, 0, 100),
        ),
        metric(name, price + " эд.", "Выпито " + units),
        note(E(formula)),
        line(
          P(
            "step",
            "Единиц на ступень",
            [
              [8, 8],
              [9, 9],
              [10, 10],
            ],
            8,
            true,
          ),
          total("b", base("Resist Torture/Drugs", "will")),
        ),
        line(
          A("drink", "Добавить порцию", async () => {
            await set("Bar", units + N("dose" + get("drink", 0)));
            return name + " · учтено, без списания денег";
          }),
          B(
            "sober",
            dv < 11 ? "Ниже порога" : "Стойкость · СЛ " + dv,
            async () => {
              ensure(dv >= 11, "Недостаточно кармотрина");
              const r = await check(N("b"), dv);
              return r.text + (r.ok ? "" : " · штраф −4 или −2 по решению ГМа");
            },
          ),
          B("clear", "Закончить вечер", async () => {
            await set("Bar", 0);
            return "Счётчик обнулён";
          }),
        ),
      ) + map("bar", "Бар VA-11 HALL-A", 1224, 1584, 0)
    );
  }

  if (n === 14) {
    if (!gm) return GM;
    const u = (w.chase ??= { round: 1, cars: [] }),
      cars = u.cars;
    const i = Number(get("car", 0)),
      j = Number(get("target", i ? 0 : 1)),
      one = cars[i],
      two = cars[j],
      action = Number(get("move", 0));
    const options = cars.map((x) => x.name);
    return (
      part(
        "Сетка погони · раунд " + u.round,
        note(
          "Задайте относительные позиции. Сначала проведите манёвры, затем выберите позиционирование каждого водителя. Разрыв больше восьми клеток позволяет скрыться.",
        ),
        ...cars.map((x, k) =>
          row(
            E(x.name) +
              metric(
                x.crash ? "Авария" : "Позиция " + x.x,
                "СКО " + x.speed,
                "База " + x.base,
                x.pit ? "PIT" : "",
                x.done ? "Готов" : x.used ? "Действие потрачено" : "",
              ),
            B("drop" + k, "Выбыл", async () => {
              if (!(await dialog("Убрать участника", x.name))) return;
              cars.splice(k, 1);
              delete form.car;
              delete form.target;
              await save();
              return "Участник выбыл";
            }),
          ),
        ),
        line(
          F("carname", "Машина", ""),
          F("x", "Позиция", cars.length * 3, -5000, 5000),
          P(
            "speed",
            "Боевая СКО",
            speeds.map((x) => [x, x]),
            20,
          ),
          total("driver", base("Drive Land Vehicle", "ref")),
        ),
        go("insert", "Добавить машину", () => {
          const name = V("carname");
          ensure(name && !options.includes(name), "Введите уникальное имя");
          cars.push({
            name,
            x: N("x"),
            speed: N("speed"),
            base: N("driver"),
            low: false,
          });
          delete form.carname;
          delete form.x;
          return "Добавлено · " + name;
        }),
      ) +
      (cars.length && one
        ? part(
            "Действия водителя",
            line(
              P("car", "Водитель", options, i, true),
              P("target", "Цель", options, j, true),
            ),
            two && one !== two ? metric(band(one, two)) : "",
            line(
              P(
                "move",
                "Манёвр",
                moves.map((t) => t[0]),
                0,
                true,
              ),
              F("mod", "Модификатор", 0, -50, 50),
            ),
            metric(
              "Позиционирование · " +
                (position(one) ? "СЛ " + position(one) : "авария"),
              one.low ? "Менее ½ ПЗТ" : "От ½ ПЗТ",
            ),
            line(
              go("drive", "Выполнить", async () => {
                const dv = action === 0 ? position(one) : moves[action][1];
                const r = dv
                  ? await check(one.base + N("mod"), dv)
                  : { ok: true, text: "Без броска" };
                const text = drive(one, two, action, r.ok);
                return one.name + " · " + r.text + " · " + text;
              }),
              go("low", "Изменить порог ПЗТ", () => {
                one.low = !one.low;
                return "Порог изменён";
              }),
              go("next", "Новый раунд", async () => {
                if (
                  cars.some((t) => !t.done && !t.crash) &&
                  !(await dialog(
                    "Закончить раунд",
                    "Не все выбрали позицию. Продолжить?",
                  ))
                )
                  return;
                for (const x of cars) {
                  x.done = false;
                  x.used = false;
                  x.pit = false;
                  x.close = false;
                }
                u.round++;
                return "Раунд " + u.round;
              }),
              reset("chase", "Сброс погони"),
            ),
            note(
              "Закись азота требует установленной системы. ГМ разрешает препятствия, потерю контроля и урон. На карте ниже фишки перемещаются вручную.",
            ),
          )
        : "")
    );
  }
  if (n === 16) {
    if (!a) return GM;
    return part(
      "Профиль · " + E(a.name),
      metric(
        "ПЗ " + stats.hp.value + " / " + stats.hp.max,
        "Человечность " + stats.humanity.value + " / " + stats.humanity.max,
        "СКО " + stat("move"),
        "Деньги " + (a.system.wealth?.value ?? 0),
      ),
      note(
        "Параметры, история, снаряжение и оружие хранятся в действующем листе. При ручной правке меняются базовые значения.",
      ),
      line(
        A("edit", "Изменить параметры", async () => {
          await a.sheet.render({ force: true });
          const el = a.sheet.element;
          const btn = el.querySelector("[data-edit-character]");
          if (btn && el.querySelector(".cp-manual")?.hidden) btn.click();
        }),
        a.type === "character"
          ? B("wizard", "Мастер создания", async () => {
              game.cpr.openCharacterWizard(need(), { resume: true });
            })
          : "",
      ),
    );
  }
  if (n === 17) {
    if (!gm) return GM;
    const h = (w.home ??= { levels: [], ip: 0, beds: 1 }),
      morale = (h.levels[5] || 0) - 1;
    const hints = [
      "Расследования · +2 для Медиа и Законников",
      "Компактная машина без перепродажи",
      "Место для задержанных",
      "Отдых команды",
      "Лечение и восстановление",
      "Стоимость жизни −50 эд.",
      "Жильё на категорию дешевле",
      "20 000 эд. на сеть без перепродажи",
      "Творческие проекты",
      "Совместные тренировки",
      "Технические работы",
      "Сотрудник Корпората",
    ];
    return part(
      "Штаб-квартира команды",
      metric(
        "Баланс " + h.ip + " ОУ ШК",
        "Вложено " + h.levels.reduce((s, x) => s + x * 40, 0),
        "Кроватей " + (h.beds + Math.max(0, (h.levels[6] ?? 0) - 1)),
      ),
      note(
        "Начисляйте размер групповой награды один раз на всю команду. Покупка и каждая модернизация стоят по 40 ОУ ШК.",
      ),
      line(
        F("ip", "Групповые ОУ", 40, 0),
        F("beds", "Исходные кровати", h.beds, 1, 100),
        go("award", "Записать", () => {
          ensure(
            N("beds") >= (h.levels[6] ?? 0) - 1,
            "Превышено удвоенное число кроватей",
          );
          h.beds = N("beds");
          h.ip += N("ip");
          return "Баланс " + h.ip;
        }),
      ),
      morale > 0
        ? line(
            B("month", "Человечность за месяц", async () => {
              const r = await die(),
                v =
                  morale >= 9
                    ? Math.max(r, await die())
                    : morale >= 4
                      ? r
                      : Math.ceil(r / 2);
              return (
                "Восстановить до " + v + " человечности в пределах максимума"
              );
            }),
          )
        : "",
      ...data.rooms.map((room, i) =>
        row(
          E(room) +
            " · " +
            (h.levels[i] ? "ур. " + h.levels[i] : "нет") +
            note(hints[i]),
          go("buy" + i, h.levels[i] ? "Улучшить" : "Купить", async () => {
            improve(h, i, h.beds);
            if (
              !(await dialog(
                "Потратить 40 ОУ ШК",
                room + " · останется " + h.ip,
              ))
            )
              return;
            return room + " · ур. " + h.levels[i];
          }),
        ),
      ),
      note(
        "Снижение аренды ограничено числом исходных кроватей. Моральный буст можно модернизировать 10 раз. Ролевые преимущества применяйте через лист.",
      ),
      reset("home", "Сбросить штаб"),
    );
  }
  if (n === 18) {
    if (!gm) return GM;
    const pool = cluePool(stat("int"), stat("will")),
      day = w.day ?? 1,
      focus = Math.min(pool, w.focus?.[a?.id] ?? pool),
      u = w.case;
    const setFocus = (x) => {
      w.focus ??= {};
      w.focus[need().id] = Math.max(0, Math.min(pool, x));
    };
    if (!u)
      return part(
        "Новое расследование",
        line(
          F("name", "Загадка", ""),
          P(
            "degree",
            "Степень",
            [25, 50, 100, 150, 200].map((x) => [x, x]),
            50,
          ),
        ),
        go("start", "Открыть дело", () => {
          ensure(V("name"), "Введите название");
          w.case = {
            name: V("name"),
            max: N("degree"),
            hp: N("degree"),
            history: [],
          };
          return "Дело открыто";
        }),
      );
    return part(
      E(u.name),
      metric(
        "Степень " + u.hp + " / " + u.max,
        "День " + day,
        "Сосредоточенность " + focus + " / " + pool,
      ),
      bar(u.hp, u.max),
      line(
        F("clue", "Название улики", ""),
        P(
          "type",
          "Подход",
          clues.map(([t, d]) => t + " · " + d + "d6"),
        ),
        P(
          "sp",
          "Запутанность",
          [0, 2, 4, 6].map((x) => [x, x]),
        ),
      ),
      line(total("b", stat("int")), F("dv", "СЛ ведущего", 15, 0, 100)),
      note(
        "Укажите сумму характеристики, подходящего навыка и бонусов. Улика доступна каждому раз в день, до первого успеха. Сосредоточенность общая для всех дел.",
      ),
      line(
        go("clue", "Проверить улику", async () => {
          const who = need(),
            title = V("clue").toLowerCase(),
            [approach, dice, err] = clues[N("type")];
          ensure(w.rest?.[who.id] !== day, "Сегодня был отдых");
          ensure(
            title && focus && u.hp,
            "Введите улику, проверьте остаток сосредоточенности и степень",
          );
          ensure(
            !u.history.some(
              (x) =>
                x.title === title &&
                (x.done || (x.who === who.id && x.day === day)),
            ),
            "Повтор этой улики недоступен",
          );
          const r = await check(N("b"), N("dv")),
            v = Math.max(
              0,
              (await die(r.ok ? dice : dice - 1)) - (r.ok ? N("sp") : 0),
            );
          if (r.ok) u.hp = Math.max(0, u.hp - v);
          else setFocus(focus - v);
          const msg =
            who.name +
            " · " +
            title +
            " · " +
            approach +
            " · " +
            r.text +
            " · " +
            (r.ok ? "степень" : "сосредоточенность") +
            " −" +
            v +
            (r.one && !r.ok && err ? " · " + err : "");
          u.history.unshift({
            title,
            who: who.id,
            day,
            done: r.ok || !!(r.one && [4, 9, 10].includes(N("type"))),
            msg,
          });
          return u.hp ? msg : "Дело раскрыто! " + msg;
        }),
        go("day", "Следующий день", () => {
          w.day = day + 1;
          return "День " + w.day;
        }),
        reset("case", "Закрыть дело"),
      ),
      line(
        total("con", base("Concentration", "will")),
        go("rest", "День отдыха", async () => {
          w.rest ??= {};
          ensure(w.rest[need().id] !== day, "Сегодня уже был отдых");
          ensure(
            !u.history.some((x) => x.day === day && x.who === a.id),
            "Сегодня уже проверяли улики",
          );
          const r = await check(N("con"), 15);
          setFocus(focus + stat("int") + stat("will") + (r.ok ? 5 : 0));
          w.rest[a.id] = day;
          return r.text;
        }),
      ),
      ...u.history
        .slice(0, 10)
        .map((x) => note("День " + x.day + " · " + E(x.msg))),
    );
  }
  if (n === 19) {
    const pets = flag("Pets") || [],
      model = Number(get("species", 0)),
      [species, cost, life, slots, hp, attrs, ser, ds] = data.pets[model];
    return part(
      "Питомник",
      line(
        P(
          "species",
          "Модель",
          data.pets.map((x) => x[0]),
          0,
          true,
        ),
        F("petname", "Кличка", ""),
      ),
      metric(
        cost + " эд.",
        life,
        "Слотов " + slots,
        "ПЗ " + hp,
        "Тяжёлое · " + ser,
        "Спасбросок " + ds,
      ),
      metric(
        ...attrs.map(
          (v, i) =>
            ["ИНТ", "РЕА", "ЛВК", "ТЕХ", "КРУТ", "ВОЛЯ", "СКО", "ТЕЛ", "ЭМП"][
              i
            ] +
            " " +
            v,
        ),
      ),
      line(
        A("adopt", "Записать в лист", async () => {
          pets.push({ model, name: V("petname") || species, hp, used: 0 });
          await set("Pets", pets);
          delete form.petname;
          return "Питомец привязан к персонажу без списания денег";
        }),
      ),
      note(
        "Обращение с животными требует базы 10. Усталость, неподходящее жильё или плохой уход передают контроль ГМу. Для имплантов нужны Медтехник с Биологией 4+, лаборатория и совместимость вида.",
      ),
      line(
        total("base", base("Animal Handling", "int")),
        P("care", "Уход", ["В норме", "Проблемы"]),
        F("dv", "СЛ адаптации", 15, 0, 100),
      ),
      note(
        "Для адаптации нужен день. Одна доработка Техника может освободить один слот.",
      ),
      line(
        B("obey", "Послушание", () =>
          N("base") >= 10 && !N("care") ? "Выполняет команды" : "Управляет ГМ",
        ),
        B("adapt", "Адаптация", async () => {
          const r = await check(N("base"), N("dv"));
          return (
            r.text + (r.ok ? "" : " · только ест и спит до повторной попытки")
          );
        }),
      ),
      ...pets.map((p, i) => {
        const t = data.pets[p.model];
        return part(
          E(p.name) + " · " + E(t[0]),
          note(t[2] + " · тяжёлое " + t[6] + " · спасбросок " + t[7]),
          line(
            F("hp" + i, "ПЗ / " + t[4], p.hp, 0, t[4]),
            F("used" + i, "Занято / " + t[3], p.used, 0, t[3]),
            B("pet" + i, "Сохранить", async () => {
              p.hp = N("hp" + i);
              p.used = N("used" + i);
              await set("Pets", pets);
              return p.hp <= t[6] ? "Тяжёлое ранение" : "Записано";
            }),
          ),
          metric("ОС · тело / голова " + t[10]),
          line(
            P(
              "petSkill" + i,
              "База навыка",
              t[8].map(([label, v]) => label + " · " + v),
            ),
            B("trained" + i, "Бросить навык", async () => {
              const [label, v] = t[8][N("petSkill" + i)];
              return label + " · " + (await check(v, null)).text;
            }),
          ),
          ...t[9].map(([label, v, rof, formula], j) =>
            row(
              E(label) + " · СКА " + rof + " · " + formula,
              B(
                "bite" + i + "_" + j,
                "Атака",
                async () => label + " · " + (await check(v, null)).text,
              ),
              B("hurt" + i + "_" + j, "Урон", async () =>
                formula === "–"
                  ? "Кислота · −1 ОС всей надетой брони"
                  : "Урон · " + (await roll(formula)).total,
              ),
            ),
          ),

          line(
            P("stat" + i, "Характеристика", [
              "ИНТ",
              "РЕА",
              "ЛВК",
              "ТЕХ",
              "КРУТ",
              "ВОЛЯ",
              "СКО",
              "ТЕЛ",
              "ЭМП",
            ]),
            F("skill" + i, "Навык и бонусы", 0, -30, 50),
            B(
              "petroll" + i,
              "Проверка",
              async () =>
                (await check(t[5][N("stat" + i)] + N("skill" + i), null)).text,
            ),
          ),
        );
      }),
    );
  }
  if (n === 20) {
    if (!gm) return GM;
    return part(
      "Редакция Найт-Сити",
      line(
        P("type", "Рубрика", [
          "Случайная",
          "Срочно",
          "В неоновых огнях",
          "Требуется помощь",
        ]),
        A("draft", "Собрать черновик", async () => {
          if (
            V("draft") &&
            !(await dialog("Новый черновик", "Заменить текущий текст?"))
          )
            return;
          const type = N("type")
            ? N("type") - 1
            : Math.floor(((await die()) - 1) / 2);
          form.draft = news(
            data.news,
            type,
            (await die()) - 1,
            (await die()) - 1,
            (await die()) - 1,
            (await die()) - 1,
          );
          return "Проверьте факты и заполните поля в скобках";
        }),
      ),
      textArea("draft", w.article || "", 14),
      line(
        go("save", "Сохранить у ГМа", () => {
          w.article = V("draft");
          return "Черновик сохранён";
        }),
        post("draft", "Скримлист"),
      ),
    );
  }
  if (n === 23) {
    const entries = Object.entries(data.styles),
      i = Number(get("style", 0)),
      [title, moveset] = entries[i];
    const skillName = "Боевые искусства (" + title + ")",
      sk = items.find(
        (t) =>
          t.type === "skill" &&
          (t.getFlag(SYS, "krStyle") === title ||
            t.name.toLowerCase() === skillName.toLowerCase()),
      );
    const level = sk?.system.level ?? 0;
    return (
      part(
        "Школа боя",
        line(
          P(
            "style",
            "Стиль",
            entries.map((t) => t[0]),
            i,
            true,
          ),
          F("level" + i, "Уровень ×2", level, 0, 10),
          A("learn", sk ? "Записать уровень" : "Добавить навык", async () => {
            const rank = N("level" + i);
            need();
            if (
              !(await dialog(
                "Правка без списания ОУ",
                a.name + " · " + title + " · " + rank,
              ))
            )
              return;
            if (sk) await sk.update({ "system.level": rank });
            else
              await copy(
                a,
                await doc("core_skills-martial-arts", "V3coVNoi7ZSuyf5h"),
                (x) => {
                  x.name = skillName;
                  x.flags[SYS].krStyle = title;
                  delete x.flags[SYS].krSource;
                  x.system.sources = [{ book: "Интерфейс Kr45n1y", page: 234 }];
                  x.system.level = rank;
                  x.system.description.value = moveset
                    .map(
                      ([name, t]) =>
                        "<p><strong>" +
                        E(name) +
                        "</strong> · " +
                        E(t) +
                        "</p>",
                    )
                    .join("");
                },
              );
            return "Навык сохранён · " + title;
          }),
        ),
        metric(
          "ЛВК " + stat("dex"),
          "Навык " + level,
          "СКА 2",
          "Половина брони",
          damage(stat("body")) + "d6",
        ),
        note(
          "Для приёмов нужен уровень от 1. Проверьте условия и выберите нужную проверку. При встречном броске впишите итог защиты. Приёмы без отдельной проверки применяйте по описанию.",
        ),
        line(
          F("mod", "Модификатор", 0, -50, 50),
          B("attack", "Атака", async () => {
            ensure(level > 0, "Нужен уровень 1");
            return (await check(stat("dex") + level + N("mod"), null)).text;
          }),
          B("damage", "Урон", async () => {
            ensure(level > 0, "Нужен уровень 1");
            return "Урон · " + (await die(damage(stat("body"))));
          }),
        ),
      ) +
      moveset
        .map(([t, desc, dvs], j) =>
          part(
            E(t),
            note(E(desc)),
            line(
              F(
                "dv" + i + "_" + j,
                "СЛ или итог защиты",
                Number(dvs[0] ?? 0),
                -100,
                200,
              ),
              B("move" + j, "Проверка стиля", async () => {
                ensure(level > 0, "Сначала добавьте хотя бы уровень 1");
                const dv = N("dv" + i + "_" + j);
                return (
                  t +
                  " · " +
                  (await check(stat("dex") + level + N("mod"), dv || null)).text
                );
              }),
            ),
          ),
        )
        .join("")
    );
  }
  return "";
}
