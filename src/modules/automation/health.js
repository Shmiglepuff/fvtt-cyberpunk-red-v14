import { maintain, awaken } from "./c93/time.js";
import {
  requireThat as ok,
  sys,
  day,
  week,
  now,
  stat,
  hp,
  state,
  drug,
  active,
  substance,
  gear,
  doses,
} from "./rules.js";
import {
  die,
  put,
  check,
  medicine,
  HP,
  pay,
  clock,
  ready,
  status,
  ask,
  lock,
} from "./actions.js";
export const meds = {
  "Black Lace": ["Чёрное кружево", 24, 17],
  "Blue Glass": ["Синее стекло", 4, 15],
  Boost: ["Буст", 24, 17],
  Smash: ["Смэш", 4, 15],
  Synthcoke: ["Синтокок", 4, 15],
  block: ["Иммуноблокатор", 720, 21],
  Speedheal: ["Скоролечин", 24],
  Stim: ["Стим", 1],
  Antibiotic: ["Антибиотик", 168],
  Surge: ["Сёрдж", 24],
  Rapidetox: ["Экспресс-детокс", 0],
};
export const hum = (a) => a.system.derivedStats.humanity;
export function humanity(a, n) {
  if (state(a).relic?.awake && n < 0) return {};
  const h = hum(a),
    v = Math.min(h.max, h.value + n);
  return {
    "system.derivedStats.humanity.value": v,
    "system.stats.emp.value": Math.max(0, Math.floor(v / 10)),
  };
}
const courses = (a, v) => [
  ...(state(a).courses ?? []).filter((x) => x.id !== v.id),
  v,
];
export const stock = (a, id) =>
  a.items.filter(
    (i) => substance(i) === id && Number(i.system.amount ?? 1) > 0,
  );
export async function administer(a, b, i) {
  const id = substance(i),
    cfg = meds[id];
  ok(cfg && i.parent === a, "Выберите препарат в инвентаре");
  const [name, hours, dv] = cfg,
    x = state(b),
    old = drug(b, id);
  ok(dv || medicine(a) > 0, "Фармпрепарат вводит обученный медтех");
  if (!dv && id !== "Rapidetox")
    ok(
      Math.max(
        old?.cool ?? -1,
        b.flags?.[sys]?.npcCare?.[id.toLowerCase()] ?? -1,
      ) <= now(),
      "Повторная доза пока недоступна",
    );
  const rescue = id === "block" && x.crash;
  ok(!rescue || x.crash.end > now(), "Время для спасения истекло");
  ok(rescue || !old?.end, "Дождитесь окончания курса и проверки");
  ready(a);
  const items = doses(
    [i, ...stock(a, id).filter((t) => t !== i)],
    rescue ? x.crash.need : 1,
  );
  let patch = {},
    flags = {},
    result = name,
    delta = 0;
  const v = {
    ...old,
    id,
    end: now() + hours * 3600,
    cool: now() + (id === "Surge" || id === "Antibiotic" ? week : day),
  };
  if (rescue) {
    flags.crash = { ...x.crash, saved: true };
    ok(!x.crash.saved, "Дозы уже введены");
    result += " • введено " + x.crash.need + " доз, потери 4к6 не будет";
  } else if (id === "Rapidetox") {
    flags.courses = (x.courses ?? []).map((t) =>
      meds[t.id]?.[2] ? { ...t, end: 0 } : t,
    );
    flags.crash = null;
    delta =
      (drug(b, "Black Lace")?.delta ?? 0) * Number(active(b, "Black Lace")) -
      (drug(b, "block")?.delta ?? 0) * Number(active(b, "block"));
    result += " • первичные эффекты сняты, зависимости сохранены";
  } else {
    if (id === "block") {
      ok(hum(b).value < hum(b).max, "Человечность уже на максимуме");
      delta = Math.min(hum(b).max - hum(b).value, await die("2d6"));
      v.delta = delta;
    }
    if (id === "Black Lace") {
      v.delta = await die("2d6");
      delta = -v.delta;
    }
    if (id === "Speedheal") {
      ok(
        hp(b).value > 0 && hp(b).value < hp(b).max,
        "Нужна несмертельная рана",
      );
      patch[HP] = Math.min(
        hp(b).max,
        hp(b).value + stat(b, "body") + stat(b, "will") + (gear(b, 95) ? 5 : 0),
      );
      result += " • +" + (patch[HP] - hp(b).value) + " ПЗ";
    }
    flags.courses = courses(b, v);
  }
  if (delta) {
    Object.assign(patch, humanity(b, delta));
    result += " • ЧЕЛ " + (delta > 0 ? "+" : "") + delta;
  }
  if (a.uuid === b.uuid)
    await put(b, { ...flags, act: clock() }, { items, ...patch });
  else {
    const undo = items.map((o) => ({
      _id: o._id,
      "system.amount": a.items.get(o._id).system.amount ?? 1,
    }));
    await put(a, { act: clock() }, { items });
    try {
      await put(b, flags, patch);
    } catch (e) {
      await put(a, { act: null }, { items: undo });
      throw e;
    }
  }
  return result;
}
export async function secondary(a, id, stress = false) {
  const v = drug(a, id),
    cfg = meds[id];
  ok(v?.end && cfg?.[2], "Активной дозы нет");
  ok(
    now() >= v.end || (stress && game.user.isGM && id === "block"),
    "Действие ещё продолжается",
  );
  const total = await check(a, "Resist Torture/Drugs", "will"),
    fail = total <= cfg[2] || v.cured > now() - 365 * day;
  const changes = {
    courses: courses(a, {
      ...v,
      end: 0,
      dependent: !!v.dependent || (id !== "block" && fail),
    }),
  };
  let delta = 0,
    result = `${cfg[0]} • ${total} против СЛ ${cfg[2]}`;
  if (id === "block" && fail) {
    delta = -v.delta;
    changes.crash = {
      end: now() + 60,
      need: state(a).required ?? 2,
      saved: false,
    };
    result += " • −2 на 60 с • требуется доз " + changes.crash.need;
  } else if (id === "Black Lace" && !fail) delta = v.delta;
  if (fail && id !== "block") result += " • зависимость";
  await put(a, changes, delta ? humanity(a, delta) : {});
  return (
    result +
    (delta ? " • изменение ЧЕЛ " + delta : "") +
    (fail ? " • срыв" : " • успех")
  );
}
export async function useItem(a, i, withdraw = false) {
  try {
    if (!a?.isOwner) return;
    const title = withdraw ? "Проверка побочного эффекта" : i?.name;
    ok(withdraw || i, "В рюкзаке нет доз");
    if (
      !(await ask(
        title,
        withdraw
          ? "Бросить сопротивление?"
          : "Применить препарат и списать запас?",
      ))
    )
      return;
    await lock(async () => {
      ui.notifications.info(
        withdraw
          ? await secondary(a, "block", true)
          : await administer(a, a, i),
      );
    });
  } catch (e) {
    ui.notifications.warn(e.message);
  }
}
export async function therapy(a, b, id, clinic) {
  const price = fee(id, clinic),
    dv = id === "intensive" ? 17 : 15;
  ok(
    clinic ? game.user.isGM : a.uuid !== b.uuid && medicine(a) > 0,
    "Нужен другой медтех или клиника ГМа",
  );
  ok(!state(b).therapy, "Курс уже оплачен");
  ok(
    ["short", "intensive"].includes(id)
      ? hum(b).value < hum(b).max
      : drug(b, id)?.dependent && !drug(b, id).end,
    "Проверьте показания и завершите действие вещества",
  );
  const bill = pay(b, price, "Терапия • " + (meds[id]?.[0] ?? "человечность"));
  await put(
    b,
    {
      therapy: {
        id,
        dv,
        base: clinic ? 14 : stat(a, "tech") + medicine(a),
        end: now() + week,
      },
    },
    bill,
  );
  return `Курс на 7 дней • оплачено ${price} €$ • СЛ ${dv}`;
}
export async function resolveCare(a) {
  const x = state(a),
    t = x.therapy,
    c = x.crash,
    msg = [];
  for (const i of a.items) {
    const g = i.flags?.[sys]?.sixGear;
    if (!g?.pending || g.until > now()) continue;
    const target = a.items.get(g.host),
      change = target?.type === "weapon" && target.system.dvTable === g.from;
    const patch = {
      _id: i.id,
      ["flags." + sys + ".sixGear.pending"]: false,
      ["flags." + sys + ".sixGear.previous"]: null,
    };
    const items = [patch];
    if (change) {
      const weapon = i === target ? patch : { _id: g.host };
      weapon["system.dvTable"] = g.to;
      if (weapon !== patch) items.push(weapon);
    }
    await a.update({ items });
    msg.push(
      i.name +
        (change ? " • ствол заменён" : " • оружие изменилось, замена отменена"),
    );
  }
  if (x.wakeAt && x.wakeAt <= now()) {
    await put(a, { ko: false, wakeAt: null });
    await status(a, "unconscious", false);
    msg.push("Пришёл в сознание");
  }
  if (x.rest && x.rest.end <= now()) {
    const h = hp(a),
      healed =
        h.value > 0 && h.value >= x.rest.hp && a.flags?.[sys]?.npcCare?.stable
          ? Math.min(
              h.max - h.value,
              stat(a, "body") + (x.rest.antibiotic ? 2 : 0),
            )
          : 0;
    await put(a, { rest: null }, { [HP]: h.value + healed });
    if (h.value > 0 && h.value >= x.rest.hp && a.flags?.[sys]?.npcCare?.stable)
      await maintain(a, true);
    msg.push("Отдых • +" + healed + " ПЗ");
  }
  if (t && t.end <= now()) {
    const total = t.base + (await die("1d10red")),
      flags = { therapy: null };
    let patch = {};
    let line = "Терапия • " + total + " против " + t.dv;
    if (total > t.dv) {
      if (["short", "intensive"].includes(t.id)) {
        const n = Math.min(
          hum(a).max - hum(a).value,
          await die(t.id === "short" ? "2d6" : "4d6"),
        );
        patch = humanity(a, n);
        line += " • ЧЕЛ +" + n;
      } else {
        flags.courses = courses(a, {
          ...drug(a, t.id),
          dependent: false,
          cured: now(),
        });
        line += " • зависимость снята";
      }
    } else line += " • без результата";
    await put(a, flags, patch);
    msg.push(line);
  }
  if (c && c.end <= now()) {
    const delta = c.saved ? 0 : await die("4d6");
    await put(a, { crash: null }, delta ? humanity(a, -delta) : {});
    msg.push("Иммуноблокатор • ЧЕЛ −" + delta);
  }
  for (const v of state(a).courses ?? []) {
    if (!v.end || v.end > now()) continue;
    if (meds[v.id]?.[2]) msg.push(await secondary(a, v.id));
    else await put(a, { courses: courses(a, { ...v, end: 0 }) });
  }
  for (const i of a.itemTypes.criticalInjury ?? []) {
    const recoil = i.flags?.[sys]?.recoilEnd;
    if (
      recoil &&
      recoil.at <= now() &&
      (!recoil.battle || recoil.battle !== game.combat?.id)
    ) {
      await a.deleteEmbeddedDocuments("Item", [i.id]);
      continue;
    }
    const until = i.flags?.[sys]?.firstAidUntil;
    if (until && until <= now()) {
      await i.unsetFlag(sys, "firstAidUntil");
      msg.push(i.name + " • помощь закончилась");
    }
  }
  if (
    x.backup &&
    !x.backup.arrived &&
    (x.backup.at <= now() ||
      (x.backup.battle &&
        game.combat?.id === x.backup.battle &&
        game.combat.round >= x.backup.round))
  ) {
    await put(a, { backup: { ...x.backup, arrived: true } });
    msg.push("Подкрепление прибыло • " + x.backup.count);
  }
  const r = x.relic;
  if (r && r.at <= now() && gear(a, 136)) {
    if (!r.awake) {
      await put(
        a,
        { ko: false, relic: { awake: true, at: r.at + week, stab: 10 } },
        { [HP]: 5 },
      );
      await status(a, "unconscious", false);
      msg.push("Релик • пробуждение • СТАБ 10");
    } else if (r.stab >= 0) {
      let { stab, at, rest } = r;
      while (at <= now() && stab >= 0) {
        stab = stab - (await die((stab < 5 ? 4 : 2) - Number(!!rest) + "d6"));
        at += week;
        rest = false;
      }
      await put(a, {
        relic: { ...r, stab, at: stab < 0 ? at - week + 3600 : at, rest },
      });
      msg.push("Релик • СТАБ " + stab);
    } else {
      const hours = 1 + Math.floor((now() - r.at) / 3600);
      await put(
        a,
        {
          relic: {
            ...r,
            at: r.at + hours * 3600,
            hours: (r.hours ?? 0) + hours,
          },
        },
        {
          "system.derivedStats.deathSave.penalty":
            a.system.derivedStats.deathSave.penalty + hours,
        },
      );
      msg.push("Релик • смертельный распад • " + hours + " ч");
    }
  }
  if (msg.length) {
    await put(a, { events: [...msg, ...(state(a).events ?? [])].slice(0, 15) });
    ui.notifications.info(a.name + " • " + msg.join(" • "));
  }
  return msg.join(" • ") || "Все таймеры проверены";
}

export function fee(id, clinic) {
  return id === "short" ? (clinic ? 500 : 100) : clinic ? 1000 : 500;
}
export async function recover(a, b, mode) {
  const h = hp(b),
    x = state(b),
    care = b.flags?.[sys]?.npcCare ?? {},
    stable = "flags." + sys + ".npcCare.stable";
  ok(h.value < h.max, "Здоровье уже полное");
  if (mode === "rest") {
    ok(
      h.value > 0 && care.stable && !x.rest,
      "Сначала стабилизируйте раненого или закончите отдых",
    );
    await put(b, {
      rest: {
        end: now() + day,
        hp: h.value,
        antibiotic: active(b, "Antibiotic"),
      },
    });
    return "Начат полный день отдыха";
  }
  if (mode === "cancel") {
    ok(x.rest, "Отдых ещё не начат");
    await put(b, { rest: null }, { [stable]: false });
    return "Отдых нарушен • нужна повторная стабилизация";
  }
  ready(a);
  ok(!care.stable || h.value < 1, "Персонаж уже стабилизирован");
  const dv =
    h.value < 1
      ? 15
      : h.value < b.system.derivedStats.seriouslyWounded
        ? 13
        : 10;
  const total = await check(
    a,
    mode === "para" ? "Paramedic" : "First Aid",
    "tech",
  );
  await put(a, { act: clock() });
  const line = `${total} против СЛ ${dv}`;
  if (total <= dv) return line + " • без успеха";
  const mortal = h.value < 1;
  if (mortal && (await awaken(b)))
    return line + " • Релик • пробуждение через 6 ч";
  await put(b, mortal ? { ko: true, wakeAt: now() + 60 } : {}, {
    [stable]: true,
    ...(mortal ? { [HP]: 1 } : {}),
  });
  if (mortal) await status(b, "unconscious", true);
  return (
    line + " • стабилизация" + (mortal ? " • 1 ПЗ, без сознания на минуту" : "")
  );
}
