import { checksum, manager, safePath, unpack } from "./archive.mjs";

const meta = "volt-backup.json",
  format = "volt-maps/1",
  cap = 768 * 1024 ** 2;
const notify = () => {};
function requireValid(
  value,
  msg = "Не удалось проверить резервную копию VOLT.",
) {
  if (!value) throw Error(msg);
}
async function scan({ root, parent, browse }) {
  if (!(await browse(parent)).dirs.some((d) => d.replace(/\/$/, "") === root))
    return [];
  const paths = [];
  async function visit(dir) {
    const { files, dirs } = await browse(dir);
    for (const file of files) {
      requireValid(file.startsWith(root + "/"));
      const path = decodeURIComponent(file.slice(root.length + 1));
      if (safePath(path)) paths.push({ path, file });
      else if (/\.(png|jpe?g|webp)$/i.test(path))
        throw Error("Проверьте имя файла " + path);
    }
    for (const next of dirs) {
      const path = next.replace(/\/$/, "");
      requireValid(
        path.startsWith(dir + "/") &&
          !path.includes("..") &&
          path.split("/").length < 10,
      );
      await visit(path);
    }
  }
  await visit(root);
  return paths;
}
async function readFile(file) {
  const res = await fetch(file, { cache: "no-store" });
  if (!res.ok) throw Error("Не удалось прочитать " + file);
  return new Uint8Array(await res.arrayBuffer());
}
// Store JPEG, PNG and WebP without recompressing. All offsets are relative
// to this ZIP, never copied from another archive.
function writer() {
  const pieces = [],
    central = [];
  let offset = 0,
    bytes = 0;
  function add(path, data) {
    const name = new TextEncoder().encode(path),
      crc = checksum(data);
    const header = new DataView(new ArrayBuffer(30)),
      entry = new DataView(new ArrayBuffer(46));
    header.setUint32(0, 0x04034b50, true);
    header.setUint16(4, 20, true);
    header.setUint16(6, 0x800, true);
    header.setUint16(12, 0x21, true);
    header.setUint32(14, crc, true);
    header.setUint32(18, data.length, true);
    header.setUint32(22, data.length, true);
    header.setUint16(26, name.length, true);
    entry.setUint32(0, 0x02014b50, true);
    entry.setUint16(4, 20, true);
    new Uint8Array(entry.buffer).set(new Uint8Array(header.buffer, 4, 26), 6);
    entry.setUint32(42, offset, true);
    pieces.push(header, name, new Blob([data]));
    central.push(entry, name);
    offset += 30 + name.length + data.length;
    bytes += 46 + name.length;
    requireValid(
      offset + bytes + 22 <= cap && data.length <= 48 * 1024 ** 2,
      "Копия превышает 768 МБ или один файл больше 48 МБ.",
    );
  }
  function finish() {
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, central.length / 2, true);
    end.setUint16(10, central.length / 2, true);
    end.setUint32(12, bytes, true);
    end.setUint32(16, offset, true);
    return new Blob([...pieces, ...central, end], { type: "application/zip" });
  }
  return { add, finish };
}
export async function exportLibrary(progress = notify) {
  const paths = await scan(manager());
  requireValid(
    paths.length,
    "В библиотеке мира пока нет собственных файлов. Встроенные предметы уже входят в модуль.",
  );
  requireValid(paths.length < 9999, "В библиотеке более 9998 файлов.");
  const zip = writer(),
    total = paths.length;
  zip.add(
    meta,
    new TextEncoder().encode(JSON.stringify({ format, count: total })),
  );
  for (let i = 0; i < total; i += 6) {
    await Promise.all(
      paths
        .slice(i, i + 6)
        .map(async ({ path, file }) => zip.add(path, await readFile(file))),
    );
    progress(Math.min(i + 6, total), total);
  }
  return zip.finish();
}
function verifyCatalog(rows, files) {
  requireValid(Array.isArray(rows) && rows.length <= 10000);
  for (const item of rows) {
    requireValid(
      item && typeof item.label === "string" && typeof item.cat === "string",
    );
    for (const key of ["src", "thumb"]) {
      const path = item[key];
      requireValid(
        typeof path === "string" && safePath(path) && files.has(path),
        "В копии нет файла из каталога. Проверьте комплектность библиотеки.",
      );
    }
  }
}
export async function restoreLibrary(zip, progress = notify) {
  const mgr = manager(),
    files = new Map(),
    unique = new Set();
  let info,
    count = 0;
  for await (const row of unpack(zip, true)) {
    const key = row.name.toLowerCase();
    requireValid(!unique.has(key));
    unique.add(key);
    if (row.name === meta) info = JSON.parse(await row.file.text());
    else files.set(row.name, row);
    if (++count % 32 === 0) progress(count, row.count, "Проверка");
  }
  requireValid(
    info?.format === format && info.count === files.size && files.size,
    "Выберите ZIP, созданный кнопкой «Сохранить библиотеку».",
  );
  const catalog = files.get("catalog.json");
  if (catalog) verifyCatalog(JSON.parse(await catalog.file.text()), files);
  const current = new Map(
    (await scan(mgr)).map((a) => [a.path.toLowerCase(), a.file]),
  );
  const queue = [];
  // Never overwrite user content, including a different catalogue with the
  // same filename. A repeated restore safely resumes a partial upload.
  for (const row of files.values()) {
    const old = current.get(row.name.toLowerCase());
    if (!old) queue.push(row);
    else
      requireValid(
        checksum(await readFile(old)) === row.crc,
        "В мире уже есть другой файл " +
          row.name +
          ". Восстановление остановлено до записи.",
      );
  }
  let n = 0;
  const send = async (row) => {
    requireValid(
      await mgr.put(row.name, row.file),
      "Путь уже занят. Обновите библиотеку.",
    );
    progress(++n, queue.length, "Восстановление");
  };
  const content = queue.filter((row) => row !== catalog);
  for (let i = 0; i < content.length; i += 4)
    await Promise.all(content.slice(i, i + 4).map(send));
  if (queue.includes(catalog)) await send(catalog);
  return { saved: n, total: files.size };
}
