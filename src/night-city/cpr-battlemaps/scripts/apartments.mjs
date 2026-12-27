import { blank, CELL, item, prop } from "./plan.mjs";
function itemsForBathroom(f, dx, dy) {
  for (const x of [5, 6])
    f.items.push(
      item(
        x === 5 ? "door" : "wall",
        (x + dx) * CELL,
        (2 + dy) * CELL,
        0,
        CELL,
        { baked: true, bathroomAt: dy },
      ),
    );
}
export function changeUnit(f, o, next) {
  const dy = o.y / CELL;
  f.items = f.items.filter((t) => t.bathroomAt !== dy);
  if ([1, 5].includes(next.apt)) itemsForBathroom(f, 1, dy);
  Object.assign(o, { src: next.src, unit: next.apt, name: next.label });
}
// The illustrations have a transparent one-cell margin. Coordinates follow their interior seams.
export function apartment(map, library) {
  const plan = blank(map.label, map.cols, map.rows);
  const f = plan.levels[0];
  f.art = map.src;
  const put = (o) => f.items.push(o);
  function line(x, y, r, b, door = false, sight = 20) {
    const w = Math.round(x * CELL),
      h = Math.round(y * CELL);
    put(
      item(
        door ? "door" : "wall",
        w,
        h,
        Math.round(r * CELL) - w,
        Math.round(b * CELL) - h,
        {
          baked: true,
          ...(sight === 0
            ? { wall: { sight: 0, light: 0, move: 20, sound: 20 } }
            : {}),
        },
      ),
    );
  }
  function neon(x, y, color, radius) {
    put(
      item("light", Math.round(x * CELL), Math.round(y * CELL), 0, 0, {
        color,
        radius,
      }),
    );
  }
  function unit(dx, dy, n, house) {
    const wall = (x, y, r, b, d, s) =>
      line(x + dx, y + dy, r + dx, b + dy, d, s);
    wall(1, 1, 7, 1);
    wall(1, 5, 7, 5);
    wall(7, 1, 7, 3);
    wall(7, 3, 7, 4, true);
    wall(7, 4, 7, 5);
    wall(1, 1, 1, 2);
    wall(1, 2, 1, 4, false, 0);
    wall(1, 4, 1, 5);
    wall(4, 2, 4, 3);
    wall(4, 2, 5, 2);
    wall(5, 1, 5, 2);
    if ([1, 5].includes(n)) itemsForBathroom(f, dx, dy);
    wall(4, 3, 5.2, 3);
    wall(5.2, 3, 5.86, 3, true);
    wall(5.86, 3, 7, 3);
    wall(4, 3, 4, 4, true);
    wall(4, 4, 4, 5);
    wall(6, 4, 6, 5);
    if (n) {
      neon(dx + 2.25, dy + 2.45, n % 2 ? "#29ddff" : "#ff4c94", 4.2);
      neon(dx + 5.52, dy + 3.46, "#ffab50", 2.5);
    }
    if (!house) {
      // Start inside the shared living area, with six adjacent squares on the same side of each door.
      put(prop("entry", 2.5 * CELL, 3.5 * CELL));
    }
  }
  if (map.apt === 7) {
    for (let i = 0; i < 3; i++) {
      const num = map.units?.[i] || 0;
      if (num) {
        const img = library.find((a) => a.apt === num);
        put(
          item("prop", CELL, i * 4 * CELL, 8 * CELL, 6 * CELL, {
            key: "custom",
            src: img.src,
            name: img.label,
            rotation: 0,
            hp: 0,
            unit: num,
            choices: library
              .filter((a) => a.apt > 0 && a.apt < 7)
              .map(({ apt, label, src }) => ({ apt, label, src })),
          }),
        );
      }
      unit(1, i * 4, num, true);
    }
    line(1, 1, 2, 1);
    line(1, 1, 1, 13);
    line(1, 13, 2, 13);
    line(1, 5, 2, 5);
    line(8, 1, 9, 1, true);
    line(9, 1, 9, 15);
    line(9, 15, 6, 15);
    line(6, 15, 6, 13);
    neon(8.5, 2.1, "#68cbfe", 5);
    neon(8.5, 8.5, "#ac64ff", 6);
    neon(8.5, 13.3, "#ff7058", 4);
    put(prop("entry", 8.5 * CELL, 13.5 * CELL));
  } else unit(0, 0, map.apt, false);
  return plan;
}
