import { checkJournalPages } from "./changelog-versions.mjs";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { load } from "js-yaml";
import { ClassicLevel } from "classic-level";
import { mapImages } from "../src/modules/kr45/maps.js";

const read = (file) => fs.readFileSync(file, "utf8");
const inventory = (root) =>
  fs
    .readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path
        .relative(root, path.join(entry.parentPath, entry.name))
        .split(path.sep)
        .join("/"),
    );

export function checkFiles(required, actual, context = "release") {
  const missing = [...new Set(required)].filter((file) => !actual.has(file));
  if (missing.length)
    throw Error(
      context + " missing " + missing.length + " files:\n" + missing.join("\n"),
    );
}

// Only the entry point is distributed. Also detect stylesheet files accidentally
// detached from the import tree, which would otherwise be absent from main.css.
export function cssInputs(source) {
  const visited = new Set();
  function visit(file) {
    if (visited.has(file)) return;
    visited.add(file);
    const css = source(file);
    if (css == null) throw Error("Missing CSS import: " + file);
    for (const [, target] of css
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .matchAll(/@import\s+(?:url\(\s*)?["']([^"']+)["']/g)) {
      if (!/^(?:https?:|\/\/)/.test(target))
        visit(path.posix.join(path.posix.dirname(file), target));
    }
  }
  visit("css/main.css");
  return visited;
}

export function checkPackIds(pack, sourceIds, actualIds) {
  const expected = new Set();
  for (const id of sourceIds) {
    if (!id || expected.has(id))
      throw Error(pack + " invalid or duplicate source ID: " + id);
    expected.add(id);
  }
  const actual = new Set(actualIds);
  checkFiles(expected, actual, pack + " documents");
  checkFiles(actual, expected, pack + " sources");
}

// Opening LevelDB can change LOG and MANIFEST files. Inspect only disposable
// copies of the packaged data, never the originals or an installed world.
function removePackCopy(parent, dir) {
  if (
    path.dirname(dir) !== parent ||
    fs.realpathSync(dir) !== dir ||
    !path.basename(dir).startsWith("cpr-pack-")
  )
    throw Error("Unexpected temporary directory");
  fs.rmSync(dir, { recursive: true });
}
async function inspectPack(zip, pack, files, journals) {
  const parent = fs.realpathSync(os.tmpdir());
  const dir = fs.mkdtempSync(path.join(parent, "cpr-pack-"));
  try {
    for (const file of files) {
      const name = path.posix.basename(file);
      if (
        name === ".." ||
        name === "." ||
        name.includes("\\") ||
        name.includes(":")
      )
        throw Error(file);
      fs.writeFileSync(path.join(dir, name), zip.readFile(file));
    }
    const db = new ClassicLevel(dir, { createIfMissing: false });
    try {
      await db.open();
      const ids = [];
      for await (const key of db.keys()) {
        // Foundry stores embedded documents under dotted keys. Their IDs
        // are scoped to parents, so only root documents and folders belong here.
        const match = /^![^!.]+!([^!]+)$/.exec(key);
        if (match) ids.push(match[1]);
      }
      if (!ids.length) throw Error("Empty pack: " + pack);
      if (journals) {
        for (const id of ids) {
          const raw = await db.get("!journal!" + id);
          if (!raw) continue;
          const journal = JSON.parse(raw);
          const pages = [];
          for (const pageId of journal.pages) {
            const entry = await db.get("!journal.pages!" + id + "." + pageId);
            if (!entry) throw Error(journal.name + " missing page " + pageId);
            pages.push(JSON.parse(entry));
          }
          journals.set(journal.name, pages);
        }
      }
      return ids;
    } finally {
      await db.close();
    }
  } finally {
    removePackCopy(parent, dir);
  }
}

export async function verifyRelease(root, zip) {
  const entries = zip.getEntries().filter((entry) => !entry.isDirectory);
  const names = new Set(entries.map((entry) => entry.entryName));
  if (names.size !== entries.length) throw Error("Duplicate ZIP entries");
  const dist = path.join(root, "dist");
  const output = inventory(dist);
  checkFiles(output, names, "ZIP");
  checkFiles(names, new Set(output), "dist");
  for (const entry of entries) {
    const n = entry.entryName;
    if (!entry.getData().equals(fs.readFileSync(path.join(dist, n))))
      throw Error("ZIP content mismatch: " + n);
  }
  const manifest = JSON.parse(zip.readAsText("system.json"));
  const source = path.join(root, "src");
  const files = inventory(source);
  const styles = files.filter(
    (n) => n.startsWith("css/") && n.endsWith(".css"),
  );
  const css = cssInputs((file) => read(path.join(source, file)));
  checkFiles(styles, css, "CSS import tree");
  const packs = new Map(manifest.packs.map((p) => [p.path, []]));
  const required = new Set([
    "system.json",
    "template.json",
    "css/main.css",
    "modules/system/devMode.js",
    ...Object.values(mapImages),
  ]);
  for (const entry of [
    ...manifest.styles,
    ...manifest.esmodules,
    ...(manifest.scripts ?? []),
    ...manifest.languages,
  ]) {
    required.add(typeof entry === "string" ? entry : (entry.src ?? entry.path));
  }
  for (const file of files) {
    if (css.has(file)) continue;
    if (file.startsWith("packs/") && file.endsWith(".yaml")) {
      const docs = packs.get(path.posix.dirname(file));
      if (!docs) throw Error("Source outside manifest packs: " + file);
      const doc = load(read(path.join(source, file)));
      if (!doc?._id) throw Error("Missing _id: " + file);
      docs.push(doc._id);
      continue;
    }
    required.add(file);
    if (/\.(m?js|hbs|json)$/.test(file)) {
      const text = read(path.join(source, file));
      if (/\.m?js$/.test(file)) {
        for (const [, target] of text.matchAll(
          /\b(?:from\s*|import\s*(?:\(\s*)?)["'](\.{1,2}\/[^"'\s]+\.(?:m?js|json))["']/g,
        ))
          required.add(path.posix.join(path.posix.dirname(file), target));
      }
      // Migrations intentionally refer to retired paths, and VAR is a
      // placeholder for item-specific templates resolved by the sheet.
      if (!file.startsWith("modules/system/migrate/")) {
        for (const [, target] of text.matchAll(
          /systems\/cyberpunk-red-core\/([a-zA-Z0-9_./-]+\.(?:svg|png|jpe?g|webp|webm|hbs|m?js|json|css|ogg|wav|ttf))\b/g,
        ))
          if (!target.includes("VAR")) required.add(target);
      }
    }
  }
  checkFiles(required, names, "System");
  for (const n of required)
    if (!zip.getEntry(n).header.size) throw Error("Empty release file: " + n);
  const changelog = manifest.packs.find((p) => p.name === "other_changelog");
  const journals = new Map();
  let total = 0;
  for (const [pack, ids] of packs) {
    const packFiles = output.filter(
      (file) => path.posix.dirname(file) === pack,
    );
    const compiled = await inspectPack(
      zip,
      pack,
      packFiles,
      pack === changelog?.path ? journals : null,
    );
    checkPackIds(pack, ids, compiled);
    total += ids.length;
  }
  let pageCount = 0;
  for (const { lang, name } of manifest.languages) {
    const file = lang === "en" ? "CHANGELOG.md" : "CHANGELOG." + lang + ".md";
    const sourceFile = path.join(root, file);
    if (!fs.existsSync(sourceFile) && !["en", "ru"].includes(lang)) continue;
    const pages = journals.get("Changelog " + name) ?? [];
    pageCount += checkJournalPages(read(sourceFile), pages, file);
    if (
      ["ru", "en"].includes(lang) &&
      !pages.some((page) => page.name === "v" + manifest.version)
    )
      throw Error(file + " missing current version " + manifest.version);
  }
  console.log(
    "Verified " +
      pageCount +
      " embedded changelog pages in " +
      journals.size +
      " journals.",
  );
  console.log(
    "Verified " +
      names.size +
      " files, " +
      styles.length +
      " stylesheets and " +
      total +
      " documents/folders in " +
      packs.size +
      " packs.",
  );
}
