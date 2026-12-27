import { test, expect } from "../../../tools/playwright/test.mjs";

test("039 migration relinks roll table result images", async ({
  page: game,
}) => {
  const out = await game.evaluate(async () => {
    const M = await import(
      `/systems/${game.system.id}/modules/system/migrate/scripts/039-split-packs.js`
    );
    const migration = new M.default();
    const result = {
      id: foundry.utils.randomID(),
      documentUuid:
        "Compendium.cyberpunk-red-core.core_weapons.Item.unmappedResult01",
      img: "systems/cyberpunk-red-core/icons/compendium/the_12_days_of_gearmas/green_light_go_sniffer.svg",
    };

    await migration._updateTableResult({
      results: [result],
      async updateEmbeddedDocuments(type, updates) {
        if (
          type !== "TableResult" ||
          updates.length !== 1 ||
          updates[0]._id !== result.id
        ) {
          throw new Error("Unexpected table result batch");
        }
        await new Promise((resolve) => setTimeout(resolve, 10));
        Object.assign(result, updates[0]);
      },
    });
    return result.img;
  });

  expect(out).toBe(
    "systems/cyberpunk-red-core/icons/dlc/gear/green_light_go_sniffer.svg",
  );
});
