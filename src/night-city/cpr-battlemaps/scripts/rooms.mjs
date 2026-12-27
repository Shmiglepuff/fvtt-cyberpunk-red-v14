import { BASE } from "./plan.mjs";
const dir = BASE + "rooms/";
let data;
export function libraryData() {
  return (data ??= Promise.all(
    ["rooms", "imports"].map(async (name) => {
      const response = await fetch(dir + name + ".json");
      if (!response.ok)
        throw Error("Проверьте установку VOLT. Нет файла " + name + ".json.");
      return response.json();
    }),
  )
    .then(([kit, packs]) => {
      const builtin = kit.suites.map((a) => ({
        ...a,
        builtin: true,
        src: dir + a.id + ".webp",
        thumb: dir + a.id + "-small.webp",
      }));
      for (const a of kit.items) {
        const src = dir + a.id + ".webp";
        builtin.push({
          ...a,
          src,
          thumb: src,
          author: "VOLT",
          builtin: true,
          search: "мебель интерьер квартира " + a.label,
        });
      }
      const names = new Map(Object.values(packs).map((a) => [a.path, a]));
      return { builtin, names, packs };
    })
    .catch((err) => {
      data = null;
      throw err;
    }));
}
export function importedRow(src, packs) {
  const key = src
    .split("/")
    .pop()
    .match(/^volt-(\d+-[a-f0-9]{8})\.(?:png|webp|jpe?g)$/i)?.[1];
  if (!key || !Object.hasOwn(packs, key)) return;
  const rec = packs[key];
  return {
    ...rec,
    src,
    thumb: src,
    author: "Библиотека мира",
    search: rec.path,
  };
}
export function addBuiltins(entries, builtin) {
  const local = new Map(
    entries.filter((a) => a.match).map((a) => [a.match, a]),
  );
  // The paths in published scenes must continue to refer to the selected kit.
  for (const a of builtin) {
    if (a.cat === "suites") {
      const count = a.layout.furniture.filter(([id]) => local.has(id)).length;
      entries.push({ ...a, count });
    } else entries.push({ ...a });
  }
}
