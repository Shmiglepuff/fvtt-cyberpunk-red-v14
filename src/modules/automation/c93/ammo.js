import { card, requireThat as ok, sys } from "../rules.js";
import { clock, ready, put } from "../actions.js";
import { slot, prefix, bannedBolt, enabled } from "./profiles.js";
export const mixed = (i) => [33, 38, 55].includes(card(i)) && enabled(i);
export const bins = (i) => slot(i).bins ?? [];
export const reserve = (i) => bins(i).reduce((sum, b) => sum + b.count, 0);
export const compatibleAmmo = (i, v) =>
  v?.type === "ammo" &&
  i.system.ammoVariety.includes(v.system.variety) &&
  ![39, 40].includes(card(v)) &&
  !(
    card(i) === 30 &&
    enabled(i) &&
    (slot(v).effects ?? [v.system.type]).some(bannedBolt)
  );
const mag = "system.magazine.value",
  list = "system.installedItems.list";
const rest = (a, i) =>
  i.system.installedItems.list.filter((id) => a.items.get(id)?.type !== "ammo");
export function stock(i) {
  const current = i.getInstalledItems("ammo")[0];
  return [
    ...bins(i).map((b) => ({ ...b })),
    ...(current && i.system.magazine.value
      ? [{ id: current.id, count: i.system.magazine.value }]
      : []),
  ];
}
export async function feed(i, v, load = false, batch = []) {
  const a = i.actor;
  ok(
    i.isOwner && mixed(i) && compatibleAmmo(i, v) && v.actor === a,
    "Выберите подходящий боеприпас",
  );
  const rows = stock(i);
  const picks = batch.length ? batch : [v];
  const consume = [];
  if (load) {
    let left = i.getMagazineCapacity() - rows.reduce((s, b) => s + b.count, 0);
    ok(left > 0, "Магазин полон");
    for (const [idx, item] of picks.entries()) {
      ok(
        compatibleAmmo(i, item) &&
          item.actor === a &&
          picks.indexOf(item) === idx,
        "Несовместимый или повторный боеприпас",
      );
      const q = Math.min(
        Math.ceil(left / (picks.length - idx)),
        item.system.amount,
      );
      if (q <= 0) continue;
      const old = rows.find((b) => b.id === item.id);
      if (old) old.count += q;
      else rows.push({ id: item.id, count: q });
      consume.push({ _id: item.id, "system.amount": item.system.amount - q });
      left -= q;
    }
    ok(consume.length, "Нет запаса патронов");
    ok(
      rows.length <= (card(i) === 55 ? i.getMagazineCapacity() : 5),
      "В магазине уже пять типов",
    );
    if (card(i) !== 55) {
      const { reloadStep } = await import("../equipment.js");
      if (!(await reloadStep(i)))
        return "Перезарядка • " + slot(i).step + " / 3";
    } else ready(a);
  }
  const selected = rows.find((b) => b.id === v.id);
  ok(selected, "Этого боеприпаса нет в магазине");
  const patch = {
    items: [
      ...consume,
      {
        _id: i.id,
        [mag]: selected.count,
        [list]: [v.id, ...rest(a, i)],
        [prefix + "feed"]: v.id,
        [prefix + "bins"]: rows.filter((b) => b.id !== v.id),
      },
    ],
  };
  if (load && card(i) === 55) await put(a, { act: clock() }, patch);
  else await a.update(patch);
  return v.name + " • " + selected.count;
}
export async function unloadMixed(i) {
  const a = i.actor;
  const rows = stock(i);
  ok(
    i.isOwner && rows.every((b) => a.items.get(b.id)?.type === "ammo"),
    "Не найден исходный запас боеприпасов",
  );
  await a.update({
    items: [
      ...rows.map((b) => ({
        _id: b.id,
        "system.amount": a.items.get(b.id).system.amount + b.count,
      })),
      {
        _id: i.id,
        [mag]: 0,
        [list]: rest(a, i),
        [prefix + "bins"]: [],
        [prefix + "feed"]: null,
      },
    ],
  });
  return "Боеприпасы возвращены в рюкзак";
}
export const component = (i) =>
  i?.type === "ammo" &&
  !slot(i).effects &&
  i.system.amount > 0 &&
  !/^(rocket|grenade|custom|battery|fuel)$/i.test(i.system.variety);
export async function combine(i, parts) {
  const a = i.actor,
    n = card(i);
  ready(a);
  ok(
    enabled(i) &&
      [39, 40].includes(n) &&
      parts.length >= 2 &&
      parts.length <= (n === 39 ? 2 : 3) &&
      parts.every(
        (v) =>
          component(v) &&
          v.actor === a &&
          v.system.variety === parts[0].system.variety,
      ),
    "Нужны разные эффекты одного калибра",
  );
  const effects = parts.map((v) => v.system.type);
  ok(new Set(effects).size === parts.length, "Нельзя повторять эффект");
  const available = Math.min(
    i.system.amount,
    ...parts.map((v) => v.system.amount),
  );
  ok(available > 0, "Гильзы закончились");
  const count = available >= 10 ? 10 : 1;
  const base =
    parts.find((v) => [41, 42, 43, 44].includes(card(v))) ?? parts[0];
  const data = base.toObject();
  delete data._id;
  data.folder = null;
  data.name = parts.map((v) => v.name).join(" + ");
  data.system.amount = count;
  data.flags[sys] = {
    ...data.flags[sys],
    sixGear: { effects, hvap: [41, 42, 43, 44].includes(card(base)) },
  };
  const [combined] = await a.createEmbeddedDocuments("Item", [data]);
  ok(combined, "Не удалось собрать патроны");
  try {
    await put(
      a,
      { act: clock() },
      {
        items: [i, ...parts].map((v) => ({
          _id: v.id,
          "system.amount": v.system.amount - count,
        })),
      },
    );
  } catch (e) {
    await combined.delete();
    throw e;
  }
  return data.name + " × " + count;
}
