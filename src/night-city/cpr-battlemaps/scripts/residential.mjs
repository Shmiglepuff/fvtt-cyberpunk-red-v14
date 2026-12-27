import { blank, CELL, item, prop } from "./plan.mjs";
export function residence(map, library) {
  const p = blank(map.label, map.cols, map.rows);
  const multi = map.block === "all";
  const levels = multi
    ? library
        .filter((t) => Number.isInteger(t.block))
        .sort((a, b) => a.block - b.block)
    : [map];
  p.levels = levels.map((a, i) => {
    const items = [];
    function wall(x, y, X, Y, door = false, glass = false) {
      const x1 = Math.round(x * CELL),
        y1 = Math.round(y * CELL);
      items.push(
        item(
          door ? "door" : "wall",
          x1,
          y1,
          Math.round(X * CELL) - x1,
          Math.round(Y * CELL) - y1,
          {
            baked: true,
            ...(glass
              ? { wall: { sight: 0, light: 0, move: 20, sound: 20 } }
              : {}),
          },
        ),
      );
    }
    function line(axis, c, points) {
      for (let j = 0; j < points.length - 1; j++) {
        const u = points[j],
          v = points[j + 1];
        if (axis === "x") wall(u, c, v, c, !!(j % 2));
        else wall(c, u, c, v, !!(j % 2));
      }
    }
    function at(k, x, y, extra = {}) {
      items.push(prop(k, x * CELL, y * CELL, extra));
    }
    function light(x, y, color, radius) {
      items.push(
        item("light", Math.round(x * CELL), Math.round(y * CELL), 0, 0, {
          color,
          radius,
        }),
      );
    }
    const cyan = "#69cdfc",
      gold = "#ffa459",
      purple = "#ad73f7";
    if (a.mega) {
      line("y", 1, [0, 7, 8, 11]);
      line("y", 5, [0, 4, 5, 7, 8, 11]);
      line("y", 9, [3, 5, 6, 8]);
      wall(10, 1, 16, 1);
      if (a.mega === 2) {
        line("x", 3, [9, 10.45, 11.3, 13, 13.95, 16]);
        wall(10, 1, 10, 2);
        wall(10, 2, 11, 2);
        wall(10.25, 2, 10.25, 3);
        wall(12, 2, 13, 2);
        wall(12, 2, 12, 3);
      } else {
        line("x", 3, [9, 10.5, 11.1, 11.8, 13.7, 16]);
        wall(10, 1, 10, 3);
        wall(12, 1, 12, 3);
        wall(10, 2, 10.5, 2);
      }
      wall(13, 1, 13, 3);
      wall(9, 5, 10.15, 5);
      wall(16, 1, 16, 3);
      wall(16, 3, 16, 7, false, true);
      wall(16, 7, 16, 8);
      line("x", 8, [9, 12.1, 12.7, 16]);
      wall(11, 8, 11, 10);
      wall(11, 10, 14, 10);
      wall(14, 10, 14, 8);
      at("entry", 6.5, 6.5);
      if (a.furnished) {
        for (const [file, x, y, rotation = 0] of a.preset.items) {
          const asset = library.find(
            (v) => v.path === file || v.src?.endsWith("/" + file),
          );
          if (!asset) throw Error("Не найден предмет для обстановки квартиры.");
          const obj = prop(asset, x, y);
          obj.rotation = rotation;
          items.push(obj);
        }
        light(15.1, 3.8, "#03d5f7", 4);
        light(15, 7.3, "#ff408d", 3.8);
        light(11.9, 8.7, cyan, 2.4);
      }
      light(12.5, 4.7, a.mega === 1 ? gold : purple, 5);
      light(9.6, 4.1, cyan, 3);
      light(6.6, 5.1, a.mega === 1 ? purple : gold, 5);
      light(14, 1.9, gold, 2.4);
    } else {
      const k = a.block;
      if (!i)
        at(
          "entry",
          ...(k === 1 ? [6.5, 6.5] : k === 2 ? [11.5, 13.5] : [11.5, 8.5]),
        );
      if (k === 1) {
        wall(2, 2, 20, 2);
        wall(2, 2, 2, 12);
        wall(20, 2, 20, 12);
        line("x", 12, [2, 2.1, 3.8, 20]);
        wall(8, 2, 8, 5);
        wall(14, 2, 14, 5);
        wall(8, 5, 9, 5);
        wall(13, 5, 14, 5);
        light(4, 6, cyan, 7);
        light(17, 7, cyan, 7);
      }
      if (k === 2 || k === 3 || k === 4) {
        wall(2, 2, 20, 2);
        wall(2, 2, 2, 12);
        wall(20, 2, 20, 12);
        if (k === 2) {
          line("x", 12, [2, 10, 12, 20]);
          line("y", 8, [2, 6, 7, 9, 10, 12]);
          line("y", 14, [2, 6, 7, 9, 10, 12]);
          wall(2, 8, 5, 8);
          wall(5, 7, 5, 12);
          wall(5, 7, 8, 7);
          wall(8, 9, 10, 9);
          wall(12, 9, 14, 9);
          light(4, 4, gold, 6);
          light(17, 7, gold, 7);
        } else {
          wall(2, 12, 20, 12);
          if (k === 3) {
            for (const x of [8, 14])
              line("y", x, [2, 5.95, 6.95, 7.65, 8.55, 12]);
            for (const [l, h, j] of [
              [2, 8, 4],
              [14, 20, 18],
            ]) {
              wall(l, 7, h, 7);
              line("y", j, [2, 3.4, 4.2, 5.8, 6.5, 7, 7.8, 9, 10, 12]);
              for (const v of [5, 9])
                wall(
                  Math.min(j, j === 4 ? 2 : 20),
                  v,
                  Math.max(j, j === 4 ? 2 : 20),
                  v,
                );
              light((l + h) / 2, 5, gold, 4);
              light((l + h) / 2, 9, cyan, 4);
            }
            line("x", 4, [8, 8.1, 8.9, 13.1, 13.9, 14]);
            wall(8, 9, 10, 9);
            wall(12, 9, 14, 9);
          } else {
            line("x", 4, [8, 10, 12, 16]);
            line("y", 16, [2, 4, 5, 8, 9, 12]);
            wall(16, 6, 20, 6);
            wall(16, 8, 20, 8);
            line("x", 8, [12, 13, 14, 16]);
            wall(12, 8, 12, 12);
            light(5, 7, gold, 7);
            light(18, 9, purple, 4);
          }
        }
      }
      if (k === 5) {
        wall(2, 2, 20, 2);
        wall(20, 2, 20, 12);
        wall(2, 2, 2, 12);
        wall(2, 12, 20, 12);
        light(11, 7, purple, 6);
      } else {
        for (const x of [9, 11]) {
          wall(x, 4, x + 2, 4);
          wall(x, 4, x, 6);
          wall(x + 2, 4, x + 2, 6);
          line("x", 6, [x, x + 0.5, x + 1.5, x + 2]);
        }
        light(11, 7.5, cyan, 4);
      }
      if (multi && i < levels.length - 1)
        at("stairs", 10.5 + (i % 2), 10.5, {
          baked: true,
          w: CELL,
          h: CELL,
          x: (10 + (i % 2)) * CELL,
          y: 10 * CELL,
        });
    }
    return {
      name: multi ? a.label : "Первый этаж",
      art: a.src,
      bg: "",
      base: "carbon",
      items,
    };
  });
  return p;
}
