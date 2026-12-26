import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { localizeIndex } from "../../src/modules/system/russian-packs.js";
import manifest from "../../src/system.json";
import { packs } from "../../src/modules/system/russian-pack-data.js";

function readPack(key) {
  const dir = "src/packs/danger-gal/" + key;
  return readdirSync(dir)
    .filter((name) => name.endsWith(".yaml"))
    .map((name) => JSON.parse(readFileSync(dir + "/" + name, "utf8")));
}

const actors = readPack("actors");
const items = readPack("items");
const journal = readPack("journal");

describe("Досье «Дэнджер Гэл»", () => {
  it("сохраняет псевдоним 24/7 при повторной локализации и в ссылках досье", () => {
    const id = "0b25b82d6dd4ec09";
    const actor = actors.find((doc) => doc._id === id);
    const name = "24/7 · Новости без пауз";
    const rows = packs["danger-gal_actors"];
    expect(actor.name).toBe(name);
    expect(actor.prototypeToken.name).toBe(name);
    const entry = { _id: id, name: "24/7" };
    localizeIndex(entry, rows);
    localizeIndex(entry, rows);
    expect(entry).toMatchObject({
      _id: id,
      name,
      flags: { babele: { originalName: "24/7" } },
    });
    const pages = journal.flatMap((book) => book.pages);
    expect(pages.some((page) => page.name === name)).toBe(true);
    const link = "Compendium." + manifest.id + ".danger-gal_actors.Actor." + id;
    expect(
      pages.filter((page) =>
        page.text.content.includes(link + "]{" + name + "}"),
      ).length,
    ).toBeGreaterThanOrEqual(2);
  });

  it("регистрирует только для ГМа документы с уникальными идентификаторами", () => {
    const expected = { actors: 116, items: 40, journal: 18 };
    for (const [type, docs] of Object.entries({ actors, items, journal })) {
      const key = "danger-gal_" + type;
      const pack = manifest.packs.find((entry) => entry.name === key);
      expect(pack.ownership.PLAYER).toBe("NONE");
      expect(pack.ownership.TRUSTED).toBe("NONE");
      expect(new Set(docs.map((entry) => entry._id)).size).toBe(expected[type]);
      for (const doc of docs) {
        expect(packs[key][doc._id].name).toBe(doc.name);
        expect(doc._key).toBe("!" + type + "!" + doc._id);
      }
    }
  });

  it("связывает все досье и предметы с журналами", () => {
    const content = journal
      .flatMap((book) => book.pages.map((p) => p.text.content))
      .join("");
    const ids = new Set(
      [...actors, ...items, ...journal].map((doc) => doc._id),
    );
    const links = [
      ...content.matchAll(/@UUID\[[^\]]+\.([a-zA-Z0-9]{16})\]/g),
    ].map((m) => m[1]);
    for (const id of links) expect(ids.has(id)).toBe(true);
    for (const doc of [...actors, ...items]) expect(links).toContain(doc._id);
    expect(content).toContain("Шаг шестой");
    expect(content).toContain("Один Лейтенант");
  });

  it("сохраняет навыки, ссылки на броню и установленные предметы при импорте", () => {
    const dossier = (actor) => actor.flags[manifest.id].dossier;
    expect(new Set(actors.map((actor) => dossier(actor).faction)).size).toBe(
      15,
    );
    expect(
      actors.filter((actor) => actor.img.includes("/danger-gal/")),
    ).toHaveLength(112);
    for (const actor of actors) {
      if (actor.img.includes("/danger-gal/")) {
        expect(
          existsSync(actor.img.replace("systems/" + manifest.id, "src")),
        ).toBe(true);
      }
      expect(actor.prototypeToken.depth).toBe(1);
      const byId = new Map(actor.items.map((item) => [item._id, item]));
      expect(byId.size).toBe(actor.items.length);
      const skills = actor.items.filter((item) => item.type === "skill");
      expect(new Set(skills.map((item) => item.name)).size).toBe(skills.length);
      for (const parent of [actor, ...actor.items]) {
        for (const id of parent.system.installedItems?.list ?? [])
          expect(byId.has(id)).toBe(true);
      }
      for (const slot of Object.values(actor.system.externalData)) {
        expect(byId.get(slot.id).system.equipped).toBe("equipped");
      }
    }
    const judge = actors.find((actor) => actor.name === "Судья");
    const rifle = judge.items.find(
      (item) =>
        item.system.weaponType === "sniperRifle" && item.type === "weapon",
    );
    const skill = judge.items.find(
      (item) => item.name === rifle.system.weaponSkill,
    );
    expect(
      skill.system.level + judge.system.stats[skill.system.stat].value,
    ).toBe(16);
    expect(rifle.system.magazine.value).toBe(4);
    expect(judge.system.externalData.currentArmorBody.value).toBe(11);
    expect(judge.system.externalData.currentArmorHead.value).toBe(7);
  });
});
