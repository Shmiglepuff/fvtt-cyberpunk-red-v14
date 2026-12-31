import {
  CORGO_PACK,
  packShown,
  corgoAvailable,
} from "../apps/browser/pack-visibility.js";
import { gunShield, shieldHost, shieldReady, equipped } from "./rules.js";
import { profile } from "./c93/profiles.js";
import { controls } from "./c93/panel.js";
import { esc } from "../ops/core.js";
import {
  sys,
  applies,
  day,
  now,
  stat,
  hp,
  free,
  state,
  gear,
  card,
  price,
  critical,
  fixed,
  substance,
  number,
} from "./rules.js";
import { injuries, cards } from "./data.js";
import { clock, rank, level, refund, put, walk, ask } from "./actions.js";
import { meds, secondary, hum, fee } from "./health.js";
import {
  abilities,
  ability,
  deploy,
  connect,
  slots,
  nets,
  titles,
  options,
} from "./roles.js";
import { field, needs, valued, labels, resetGear } from "./equipment.js";
export const pages = [
  "Захват и движение",
  "Травмы и лечение",
  "Развитие",
  "Препараты и терапия",
  "Роли",
  "Снаряжение CORGO",
];
const note = (t) => `<div class="note">${esc(t)}</div>`;
const part = (t, ...els) =>
  `<section class="part"><strong>${esc(t)}</strong>${els.join("")}</section>`;
const line = (...els) => `<div class="line">${els.join("")}</div>`;
const row = (text, ...els) =>
  `<div class="row"><span>${esc(text)}</span>${els.join("")}</div>`;
const metric = (...els) =>
  `<div class="metric">${els
    .filter(Boolean)
    .map((t) => `<span>${esc(t)}</span>`)
    .join("")}</div>`;
const choice = (k, t, items, value, refresh = false) =>
  `<label><span>${esc(t)}</span><select name="${k}" ${refresh ? "data-refresh" : ""}>${items.map(([id, n]) => `<option value="${esc(id)}" ${String(id) === String(value) ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></label>`;
const input = (k, t, v = 0, type = "number") =>
  `<label><span>${esc(t)}</span><input type="${type}" name="${k}" value="${esc(v)}" ${type === "number" ? 'min="0" step="1"' : 'maxlength="80"'}></label>`;
const toggle = (k, t) =>
  `<label class="sixcheck"><input type="checkbox" name="${k}">${esc(t)}</label>`;
const remain = (t) => {
  const s = t - now();
  return s <= 0
    ? "завершено"
    : s >= day
      ? Math.ceil(s / day) + " дн."
      : s >= 3600
        ? Math.ceil(s / 3600) + " ч"
        : s >= 60
          ? Math.ceil(s / 60) + " мин"
          : Math.ceil(s) + " с";
};
const gm = () => game.user.isGM;
const sorted = (items) =>
  [...items].sort((a, b) => a.name.localeCompare(b.name, "ru"));
const pairs = (items) => sorted(items).map((i) => [i.id, i.name]);
export function renderPage(app, a, b) {
  const x = state(a),
    sel = app.sel,
    skills = sorted(a.itemTypes.skill ?? []),
    skillsList = pairs(skills);
  const btn = (title, fn, primary = false) =>
    `<button type="button" class="${primary ? "go" : ""}" data-do="${app.actions.push(fn) - 1}">${esc(title)}</button>`;
  const send = (mode, data = {}) => app.send(a, b, mode, data);
  const self = () => app.send(a, a, "tick");
  const act = (t, mode, v = 0, p = false) =>
    btn(t, () => send("fight", { mode, arg: v }), p);
  const head = `<div class="kicker">НАЙТ-СИТИ &nbsp; / &nbsp; 0${app.tab + 1} &nbsp; • &nbsp; ${esc(a.name)}</div><div class="heading">${pages[app.tab]}</div>`;
  if (app.tab === 0) {
    const h = x.hold;
    return (
      head +
      part(
        h
          ? h.lead
            ? "Вы удерживаете цель"
            : "Вас удерживают"
          : "Ближняя дистанция",
        metric(
          "ТЕЛ " + stat(a, "body"),
          "Свободно рук " + free(a),
          "ПЗ " + hp(a).value,
          x.prone && "На земле",
          x.ko && "Без сознания",
          clock() && clock() === x.act && "Действие потрачено",
        ),
        h
          ? note(
              "−2 ко всем действиям • двуручное оружие недоступно\n" +
                (h.lead
                  ? "Удушение подряд • " + (h.streak ?? 0) + "/3"
                  : "Движение ограничено"),
            )
          : note(
              "Укажите цель сверху. Встречный бросок рукопашного боя, при равенстве защищающийся выигрывает. Без токенов дистанцию проверяет ГМ.",
            ),
        line(
          ...(!h
            ? [
                act("Захват", "grab", 0, true),
                act("Спасти цель", "rescue"),
                gear(a, 121) ? act("Моноструна", "wire") : "",
              ]
            : h.lead
              ? [
                  act("Удушение", "choke", 0, true),
                  act("Бросок", "throw"),
                  !h.shield ? act("Живой щит", "shield") : "",
                  act("Отпустить", "release"),
                ]
              : [act("Вырваться", "escape", 0, true)]),
        ),
        h?.lead && h.shield
          ? line(
              input("damage", "Видимый выстрел в корпус", 10),
              btn("Принять щитом", (f) =>
                send("fight", {
                  mode: "intercept",
                  arg: number(f.damage, 1, 999),
                }),
              ),
            )
          : "",
      ) +
      part(
        "Движение и состояние",
        note(
          "На сцене дистанция накапливается автоматически. Вручную добавляйте только неучтённые метры. Завершение хода применяет последствия ран.",
        ),
        line(
          input("meters", "Пройдено • " + (x.meters ?? 0) + " м", 0),
          btn("Завершить движение", (f) => walk(a, number(f.meters), true)),
        ),
        line(
          x.prone ? act("Встать", "stand") : "",
          x.skip ? act("Пропустить действие", "skip") : "",
          x.skipMove ? act("Пропустить движение", "clear") : "",
          x.ko && gm() ? act("Привести в сознание", "wake") : "",
        ),
      )
    );
  }
  if (app.tab === 1) {
    const patient = b ?? a;
    const entries = patient.itemTypes.criticalInjury ?? [],
      rest = state(patient).rest,
      stable = patient.flags?.[sys]?.npcCare?.stable;
    return (
      head +
      part(
        "Пациент • " + patient.name,
        metric(
          "ПЗ " + hp(patient).value + " / " + hp(patient).max,
          rest
            ? "До восстановления " + remain(rest.end)
            : stable
              ? "Стабилизирован"
              : "",
        ),
        hp(patient).value < hp(patient).max
          ? line(
              ...(rest
                ? [
                    btn("Прервать отдых", () =>
                      send("rest", { mode: "cancel" }),
                    ),
                  ]
                : stable && hp(patient).value > 0
                  ? [btn("Сутки отдыха", () => send("rest", { mode: "rest" }))]
                  : [
                      btn("Стабилизация • первая помощь", () =>
                        send("rest", { mode: "aid" }),
                      ),
                      btn("Парамедик", () => send("rest", { mode: "para" })),
                    ]),
            )
          : "",
        note(
          "Для самопомощи выберите себя. Первая помощь занимает минуту, лечение другим специалистом — четыре часа. Время сцены переводит ГМ.",
        ),
        line(toggle("cyber", "Киберконечность • использовать кибертехнику")),
        entries.length ? "" : note("Нет активных критических травм."),
      ) +
      entries
        .map((i) => {
          const e = injuries[critical(i)];
          if (!e)
            return part(
              i.name,
              btn("Карточка", () => i.sheet.render(true)),
            );
          const buttons = (full) =>
            Object.entries(full ? e.treatment : e.quickFix)
              .filter(([k, v]) => k.startsWith("dv") && v)
              .map(([k, v]) =>
                btn(
                  (full ? "Лечение • " : "Помощь • ") +
                    {
                      dvParamedic: "Парамедик",
                      dvFirstAid: "Первая помощь",
                      dvSurgery: "Хирургия",
                    }[k] +
                    " " +
                    v,
                  (f) =>
                    send("treat", {
                      id: i.id,
                      method: k.slice(2),
                      full,
                      cyber: !!f.cyber,
                    }),
                ),
              );
          return part(
            i.name,
            note(
              fixed(i)
                ? "Штраф снят ещё на " + remain(i.flags[sys].firstAidUntil)
                : e.treatment.type === "quickFix"
                  ? "Помощь сразу вылечит травму"
                  : "Действует" +
                    (i.system.deathSaveIncrease
                      ? " • спасбросок смерти +1"
                      : ""),
            ),
            line(
              ...(fixed(i) ? [] : buttons(false)),
              ...(a === patient ? [] : buttons(true)),
              btn("Карточка", () => i.sheet.render(true)),
            ),
          );
        })
        .join("") +
      (state(patient).lost ?? [])
        .map((n, j) =>
          part(
            "Требуется протез • " + injuries.find((i) => i.name === n)?.ru,
            gm()
              ? btn("Восстановлено", async () => {
                  if (
                    await ask(
                      "Восстановление",
                      "Подтвердить замену конечности или органа?",
                    )
                  )
                    await put(patient, {
                      lost: state(patient).lost.filter((_, z) => j !== z),
                    });
                })
              : "",
          ),
        )
        .join("")
    );
  }
  if (app.tab === 2) {
    const list = [...(a.itemTypes.role ?? []), ...skills].filter(
      (i) => (i.type === "role" ? i.system.rank : i.system.level) < 10,
    );
    const i = list.find((v) => v.id === sel.learn) ?? list[0],
      r = i?.type === "role",
      before = r ? i.system.rank : (i?.system.level ?? 0);
    const levels = Array.from(
        { length: 10 - before },
        (_, j) => before + j + 1,
      ),
      to = levels.includes(Number(sel.to)) ? Number(sel.to) : levels[0];
    return (
      head +
      part(
        "Очки развития",
        metric(
          a.system.improvementPoints.value + " ОР в наличии",
          i && "Стоимость " + price(i, to) + " ОР",
        ),
        !i
          ? note("Нет доступных улучшений")
          : line(
              choice(
                "learn",
                "Навык или роль",
                list.map((v) => [
                  v.id,
                  (v.type === "role" ? "Роль • " : "") +
                    v.name +
                    " • " +
                    (v.type === "role" ? v.system.rank : v.system.level),
                ]),
                i.id,
                true,
              ),
              choice(
                "to",
                "Новый уровень",
                levels.map((n) => [n, n + " • " + price(i, n) + " ОР"]),
                to,
                true,
              ),
              btn(
                "Повысить",
                async () => {
                  if (
                    await ask(
                      "Повышение",
                      i.name + " → " + to + " за " + price(i, to) + " ОР?",
                    )
                  )
                    return level(a, i.id, to, before);
                },
                true,
              ),
            ),
        note(
          "Оплачивается каждый уровень. Коэффициенты за уровень — 20, 40 для сложных навыков и 60 для ролей. Ручная правка листа остаётся свободной.",
        ),
      ) +
      part(
        "История покупок",
        ...(x.xp ?? []).map((v, j) =>
          row(
            `${v.name} • ${v.before} → ${v.to} • −${v.cost} ОР`,
            j
              ? ""
              : btn("Отменить", async () => {
                  if (await ask("Возврат", "Вернуть " + v.cost + " ОР?"))
                    return refund(a);
                }),
          ),
        ),
        x.xp?.length ? "" : note("Покупок пока нет."),
      )
    );
  }
  if (app.tab === 3) {
    const drugs = a.items.filter((i) => substance(i) && i.system.amount > 0),
      p = b ?? a,
      h = hum(p),
      y = state(p);
    return (
      head +
      part(
        "Пациент • " + p.name,
        metric(
          "ЧЕЛ " + h.value + " / " + h.max,
          "ЭМП " + stat(p, "emp"),
          "ПЗ " + hp(p).value,
        ),
        note(
          "Препарат берётся из рюкзака действующего персонажа. Для себя выберите своё имя в поле цели.",
        ),
        drugs.length
          ? line(
              choice(
                "drug",
                "Препарат и остаток",
                drugs.map((i) => [i.id, i.name + " × " + i.system.amount]),
              ),
              btn(
                "Применить",
                async (f) => {
                  if (
                    await ask(
                      "Списать дозу",
                      a.items.get(f.drug).name + " → " + p.name + "?",
                    )
                  )
                    return send("dose", { id: f.drug });
                },
                true,
              ),
            )
          : note("В рюкзаке нет подходящих препаратов."),
        y.crash
          ? metric(
              "Отходняк • " + remain(y.crash.end),
              y.crash.saved ? "Спасён" : "Нужно доз " + y.crash.need,
            )
          : "",
        ...(y.courses ?? [])
          .filter((v) => v.end || v.dependent || v.cured)
          .map((v) =>
            row(
              meds[v.id][0] +
                " • " +
                (v.end ? remain(v.end) : "") +
                (v.dependent ? " • зависимость" : v.cured ? " • ремиссия" : ""),
              v.id === "block" && v.end && gm()
                ? btn("Стресс", () => secondary(p, "block", true))
                : "",
              v.id === "Blue Glass" && gm()
                ? btn("Галлюцинация", () => put(p, { skip: 1 }))
                : "",
            ),
          ),
        line(
          btn("Проверить сроки", () => send("tick")),
          gm() ? input("need", "Спасательных доз", y.required ?? 2) : "",
          gm()
            ? btn("Назначить", (f) => {
                const need = number(f.need, 2, 99);
                return put(p, {
                  required: need,
                  ...(y.crash ? { crash: { ...y.crash, need } } : {}),
                });
              })
            : "",
        ),
      ) +
      part(
        "Терапия",
        y.therapy
          ? metric("До результата • " + remain(y.therapy.end))
          : line(
              choice("therapy", "Неделя лечения", [
                ["short", "ЧЕЛ 2к6 • 100 €$"],
                ["intensive", "ЧЕЛ 4к6 • 500 €$"],
                ...(y.courses ?? [])
                  .filter((v) => v.dependent)
                  .map((v) => [v.id, meds[v.id][0] + " • 500 €$"]),
              ]),
              gm() ? toggle("clinic", "Клиника • 500 / 1000 €$, база 14") : "",
              btn("Начать курс", async (f) => {
                if (
                  await ask(
                    "Оплата курса",
                    p.name + " • списать " + fee(f.therapy, f.clinic) + " €$?",
                  )
                )
                  return send("therapy", { id: f.therapy, clinic: !!f.clinic });
              }),
            ),
        note(
          "В списке указана цена материалов для медтеха. Сроки идут по мировому времени. Проверку выполняет ведущий или владелец, когда в мире нет ГМа.",
        ),
        ...(y.events ?? []).map((t) => row(t)),
      )
    );
  }
  if (app.tab === 4) {
    const roles = Object.keys(titles).filter((k) => rank(a, k) > 0),
      k = roles.includes(sel.role) ? sel.role : roles[0];
    if (!k)
      return head + part("Нет роли", note("Добавьте роль на лист персонажа."));
    const r = rank(a, k),
      op = (label, name, data = {}) =>
        btn(label, (f) => ability(a, k, { ...f, op: name, ...data }, b));
    const name = input("title", "Имя или название", "", "text"),
      amount = input("size", "Сумма, €$", 100);
    let body = "";
    if (options[k]) {
      const i = a.itemTypes.role.find((v) => v.id === app.role(k)?.id);
      body =
        line(
          ...abilities(i, k).map((v, j) =>
            options[k][j]
              ? input(
                  "v" + j,
                  options[k][j] + (k === "solo" ? " × " + v.bonusRatio : ""),
                  v.rank,
                )
              : "",
          ),
        ) +
        note(
          k === "solo"
            ? "Укажите очки, кратные стоимости. В бою изменение занимает действие."
            : k === "medtech"
              ? "Хирургия даёт два уровня за очко. Криосистемы и фармакология складываются."
              : "Два направления за ранг, по одному очку в каждое.",
        ) +
        op("Распределить", "set");
    } else if (k === "rockerboy")
      body =
        line(
          name,
          input("size", "Слушателей", 1),
          op("Привлечь фанатов", "add"),
        ) + (x.fans ?? []).map((z) => row(z.title + " • " + z.target)).join("");
    else if (k === "netrunner")
      body =
        metric(
          "СЕТ-действия " +
            (x.net?.turn === (clock() ?? "manual") ? x.net.spent : 0) +
            " / " +
            nets(r),
        ) +
        line(
          name,
          input("dv", "Сложность", 8),
          op("Интерфейс", "test"),
          clock() ? "" : op("Новый ход", "reset"),
        );
    else if (k === "media")
      body =
        line(
          choice("skill", "Поиск слухов", skillsList),
          op("Активно", "active"),
          op("Пассивно", "passive"),
        ) +
        note(x.rumors?.result ?? "Две пассивные проверки в неделю") +
        line(
          name,
          input("evidence", "Веских доказательств"),
          toggle("easy", "Легко проверить"),
          op("Опубликовать сюжет", "publish"),
        ) +
        (x.stories ?? []).map((v) => row(v)).join("");
    else if (k === "fixer")
      body =
        line(
          amount,
          op("Купить", "buy"),
          op("Продать", "sell"),
          op("Заказ", "job"),
        ) +
        note(
          "Встречная проверка торговли с целью. После согласования проведите расчёт один раз. Передачу товара оформите в листе.",
        ) +
        (x.quote
          ? row(
              x.quote.title + " • " + x.quote.value + " €$",
              op("Провести расчёт", "pay"),
            )
          : "");
    else if (k === "lawman") {
      const z = x.backup;
      body = z
        ? metric(
            z.arrived ? "На месте" : remain(z.at),
            "Группа × " + z.count,
            "Бой " + z.base,
            "Броня " + z.sp,
            "ПЗ " + z.health,
            "СКОР и ТЕЛ " + z.move,
          ) +
          line(
            btn("Обновить", self),
            gm() && z.arrived && !z.deployed
              ? btn("Создать группу", () => deploy(a), true)
              : "",
            gm() ? op("Закрыть вызов", "end") : "",
          )
        : line(op("Вызвать подкрепление", "call"));
    } else if (k === "exec")
      body =
        metric("Штат " + (x.staff?.length ?? 0) + " / " + slots(r)) +
        line(name, op("Нанять", "add")) +
        (x.staff?.length
          ? line(
              choice(
                "member",
                "Сотрудник",
                x.staff.map((v, j) => [
                  j,
                  v.title + " • " + (v.gone ? "ушёл" : v.loyalty),
                ]),
              ),
              amount,
            ) +
            line(
              op("Похвала +1", "delta", { delta: 1 }),
              op("Бонус 200 €$", "delta", { delta: 4, bonus: true }),
              op("Поддержка +4", "delta", { delta: 4 }),
              op("Доля 20%", "delta", { delta: 6, share: true }),
              ...[1, 2, 4, 6, 8].map((n) =>
                op("−" + n, "delta", { delta: -n }),
              ),
              op("Заменить • 200 €$", "replace"),
              gm() ? op("Поручение", "test") : "",
              gm() ? op("Конец сессии", "session") : "",
            )
          : "");
    else if (k === "nomad")
      body =
        line(name, op("Новая машина", "add"), op("Модификация", "mod")) +
        (x.fleet?.length
          ? line(
              choice(
                "member",
                "Автопарк",
                x.fleet.map((v, j) => [
                  j,
                  v.title + (v.current ? " • активна" : ""),
                ]),
              ),
              op("Сменить", "swap"),
              op("Ремонт • 500 €$", "repair"),
              op("Ремонт • −1 репутация", "rep"),
            ) +
            x.fleet
              .map((z) =>
                row(
                  [
                    z.title,
                    ...z.mods,
                    z.repair > now() ? remain(z.repair) : "Готова",
                  ].join(" • "),
                ),
              )
              .join("")
          : "");
    return (
      head +
      part(
        "Ролевая способность",
        line(
          choice(
            "role",
            "Активные роли",
            roles.map((v) => [v, titles[v] + " • " + rank(a, v)]),
            k,
            true,
          ),
          btn("Связь с целью", () => connect(a, b, k)),
        ),
      ) +
      part(titles[k] + " • ранг " + r, body) +
      (k === "exec"
        ? (x.staff ?? [])
            .flatMap((v) =>
              (v.log ?? []).map((e) =>
                row(
                  v.title +
                    " • " +
                    e.note +
                    " • " +
                    (e.delta > 0 ? "+" : "") +
                    e.delta,
                ),
              ),
            )
            .join("")
        : "")
    );
  }
  const own = a.items.filter((i) => card(i) !== undefined),
    item = a.items.get(sel.gear) ?? own[0],
    entry = cards[card(item)];
  const table = part(
    "Справочник • " + cards.length,
    line(
      ...(packShown(CORGO_PACK) && game.packs.get(CORGO_PACK)?.visible
        ? [
            btn(game.i18n.localize("CPR.cityTools.pack"), () => {
              game.packs.get(CORGO_PACK).render(true);
            }),
          ]
        : []),
      ...(game.user.isGM
        ? [
            btn(game.i18n.localize("CPR.cityTools.rules"), async () => {
              const { CorgoSettings } = await import("../system/corgo/menu.js");
              const app =
                foundry.applications.instances.get("cpr-corgo-settings") ??
                new CorgoSettings();
              if (app.rendered) app.bringToFront();
              else await app.render({ force: true });
            }),
          ]
        : []),
    ),
    input("find", "Найти по названию или правилу", "", "search"),
    `<div class="sixlist">${cards.map((c) => row(c.ru + " • с. " + c.page, note(c.note))).join("")}</div>`,
  );
  if (!entry)
    return (
      head +
      part(
        "Рюкзак",
        note(
          !corgoAvailable()
            ? game.i18n.localize("CPR.cityTools.off")
            : game.i18n.localize("CPR.cityTools.noGear"),
        ),
      ) +
      table
    );
  if (gunShield(item)) {
    const g = field(item),
      opened = equipped(item) && g.host;
    const value = Math.min(
      item.system.shieldHitPoints.value,
      g.left ?? Infinity,
    );
    const guns = a.items.filter(shieldHost);
    return (
      head +
      part(
        "Оружейный щит",
        line(
          choice("gear", "Предмет", pairs(own), item.id, true),
          btn("Карточка", () => item.sheet.render(true)),
        ),
        metric(
          "Прочность " + value + " / " + item.system.shieldHitPoints.max,
          opened && a.items.get(g.host)?.name,
          opened && (shieldReady(a, item) ? "Защищает" : "Защита недоступна"),
        ),
        note(
          "Действует при двуручном хвате и движении до 4 м за раунд. В окне урона выберите защиту щитом.",
        ),
        !applies(card(item))
          ? note("Правила отключены ведущим")
          : !opened && !value
            ? note("Щит уничтожен")
            : !opened && !guns.length
              ? note("Возьмите двуручное оружие без подствольного модуля")
              : line(
                  opened ? "" : choice("other", "Оружие", pairs(guns)),
                  btn(
                    opened ? "Сложить щит" : "Развернуть щит",
                    (f) => send("gear", { ...f, id: item.id }),
                    true,
                  ),
                ),
      ) +
      table
    );
  }
  if (profile(item) !== undefined)
    return (
      head +
      controls(a, b, item, {
        sel,
        btn,
        choice,
        line,
        part,
        note,
        row,
        metric,
        pairs,
        remain,
        send,
      }) +
      table
    );
  const k = entry.mode,
    g = field(item);
  const linked = (g.list ?? [])
    .map((id) => a.items.get(id)?.name)
    .filter(Boolean)
    .join(" • ");
  const visibleName = [
    "charge",
    "bio",
    "bow",
    "range",
    "mapping",
    "air",
    "socket",
    "frame",
    "toxin",
    "poison",
  ].includes(k)
    ? false
    : valued.includes(k);
  return (
    head +
    part(
      "Рюкзак • " + own.length,
      line(
        choice("gear", "Предмет", pairs(own), item.id, true),
        btn("Карточка", () => item.sheet.render(true)),
      ),
      metric(
        "CORGO • с. " + entry.page,
        g.until && remain(g.until),
        g.host && a.items.get(g.host)?.name,
        g.left != null && "Прочность " + g.left,
        g.rounds && "Запас " + g.rounds,
        g.loaded && "Доз " + g.loaded,
        linked,
        g.closed && "Забрало закрыто",
        g.step && "Действий " + g.step,
        x.relic?.awake && "СТАБ " + x.relic.stab,
      ),
      note(entry.note),
      applies(card(item))
        ? ""
        : metric("ГМ отключил эту группу правил CORGO • доступен справочник"),
      line(
        needs.includes(k) && k !== "link" && ![19, 55].includes(card(item))
          ? choice(
              "other",
              "Связанный предмет",
              pairs(a.items.filter((z) => z !== item)),
            )
          : "",
        k === "dual"
          ? choice(
              "second",
              "Вторая цель",
              pairs(game.actors.filter((z) => z.visible && z !== a && z !== b)),
            )
          : "",
        k === "weak" ? choice("skill", "Навык атаки", skillsList) : "",
        card(item) === 1
          ? choice("table", "Новая дальность", [
              ["DV Carbine", "Карабин"],
              ["DV Battle Rifle", "Боевая винтовка"],
              ["DV Pistol", "Пистолет"],
              ["DV Long-Barrel Pistol", "Длинноствольный пистолет"],
              ["DV Assault Rifle", "Штурмовая винтовка"],
              ["DV Sniper Rifle", "Снайперская винтовка"],
            ])
          : "",
        k === "shell"
          ? choice(
              "criticalName",
              "Травма",
              injuries.map((e) => [e.name, e.ru]),
            )
          : "",
        visibleName
          ? input(
              "value",
              [
                "throw",
                "stun",
                "weak",
                "fury",
                "fire",
                "cover",
                "edge",
              ].includes(k)
                ? "Урон до брони"
                : k.startsWith("shield")
                  ? "Входящий урон"
                  : k === "fake"
                    ? "Исходная цена"
                    : k === "cool"
                      ? "Секунды"
                      : k === "hack"
                        ? "СЛ скрипта"
                        : k === "reroll"
                          ? "Оставшаяся кость"
                          : "Исходное значение",
              0,
            )
          : "",
        ["dual", "throw", "sight", "zoom", "near"].includes(k)
          ? input("dist", "Дистанция, м", 2)
          : "",
        [
          "weak",
          "fake",
          "fire",
          "throw",
          "edge",
          "hvap",
          "armor",
          "burrow",
        ].includes(k)
          ? input(
              "sp",
              k === "weak" ? "СЛ атаки" : k === "fake" ? "ТЕЛ" : "Броня",
              0,
            )
          : "",
        k === "poison" ? toggle("discharge", "Потратить дозу") : "",
        k === "recoil" ? toggle("auto", "Очередь") : "",
        k === "samurai" ? toggle("repair", "Ремонт за тихий день") : "",
      ),
      applies(card(item))
        ? line(
            btn(
              k === "relic" && x.relic?.awake
                ? "Смягчить потерю"
                : k === "frame"
                  ? "Переключить раму"
                  : (labels[k] ??
                    (needs.includes(k) ? "Применить" : "Рассчитать")),
              (f) => send("gear", { ...f, id: item.id }),
              true,
            ),
            g.previous?.length
              ? btn("Отменить настройку", () => resetGear(item))
              : "",
          )
        : "",
    ) +
    table
  );
}
