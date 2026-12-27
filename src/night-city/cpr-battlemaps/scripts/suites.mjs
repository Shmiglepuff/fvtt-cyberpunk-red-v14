import { blank, CELL, item, prop } from "./plan.mjs";

// A layout only refers to items already present in the world's private catalogue.
// Always construct new objects, including on repeated opens of the same suite.
export function suitePlan(a, entries, furnished = true, useLocal = true) {
  const plan = blank(a.label, a.cols, a.rows);
  const floor = plan.levels[0],
    objects = floor.items;
  floor.art = a.src;
  const { entry, walls, lights, furniture } = a.layout;
  const assets = new Map(entries.filter((v) => v.src).map((v) => [v.src, v]));
  const prefix = "worlds/" + game.world.id + "/volt-maps/";
  if (a.builtin) {
    for (const o of entries)
      if (o.builtin && o.cat !== "suites") assets.set(o.id, o);
    if (useLocal) for (const o of entries) if (o.match) assets.set(o.match, o);
  }
  for (const [kind, x, y, u, v, name] of [...walls].sort(
    (a, b) => Number(b[0] === "glass") - Number(a[0] === "glass"),
  )) {
    const glass = kind === "glass";
    objects.push(
      item(
        kind === "door" ? "door" : "wall",
        x * CELL,
        y * CELL,
        (u - x) * CELL,
        (v - y) * CELL,
        {
          ...(name ? { name } : {}),
          ...(glass
            ? {
                name: "Панорамное окно",
                wall: { sight: 0, light: 0, sound: 20, move: 20 },
              }
            : {}),
        },
      ),
    );
  }
  objects.push(prop("entry", entry[0] * CELL, entry[1] * CELL));
  if (furnished)
    for (const [file, x, y, rotation, w, h] of furniture) {
      const asset = assets.get(a.builtin ? file : prefix + file);
      if (!asset || !asset.w || !asset.h)
        throw Error(
          "Для этой обстановки нужен полный комплект предметов. Можно открыть пустую планировку.",
        );
      const obj = prop({ ...asset, w, h }, x, y);
      obj.rotation = rotation;
      objects.push(obj);
    }
  for (const [x, y, color, radius] of lights)
    objects.push(
      item("light", x, y, 0, 0, {
        color,
        radius,
        light: {
          alpha: 0.25,
          dim: radius,
          bright: 0,
          angle: 360,
          walls: true,
          attenuation: 0.65,
        },
      }),
    );
  return plan;
}

export async function chooseSuite(a, entries) {
  const escape = (s) => foundry.utils.escapeHTML(String(s));
  const count = a.layout.furniture.length;
  const pick = await foundry.applications.api.DialogV2.prompt({
    window: { title: a.label },
    content: `<div class="vb-suite-preview"><img src="${escape(a.thumb)}" alt=""><p><b>${escape(a.grade)}</b> · ${a.cols} × ${a.rows} клеток</p><p>${escape(a.blurb)}</p><label><input type="checkbox" name="furnished" checked> С обстановкой · ${count} предметов</label>${a.count ? '<label><input type="checkbox" name="local" checked> Использовать предметы мира (' + a.count + ")</label>" : ""}<p>Снимите отметку, чтобы оставить только план, двери, свет и вход группы. Текущий черновик будет заменён.</p></div>`,
    ok: {
      label: "Открыть копию",
      callback: (_, b) => ({
        furnished: b.form.elements.furnished.checked,
        local: b.form.elements.local?.checked ?? false,
      }),
    },
    rejectClose: false,
  });
  return pick ? suitePlan(a, entries, pick.furnished, pick.local) : null;
}
